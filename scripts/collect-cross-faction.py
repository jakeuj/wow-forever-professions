#!/usr/bin/env python3
"""Collect a complete TW PvP cross-faction snapshot for the price comparison page."""

import argparse
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import json
import os
from pathlib import Path
import sys
from urllib.error import URLError

from blizzard_api import Api, auction_depth, commodity_rows, fetch, get_token

HOUSES = {"alliance": 110, "horde": 113, "neutral": 116}
MAX_SKEW = timedelta(minutes=2)
MAX_AGE = timedelta(hours=3)
TAIPEI = timezone(timedelta(hours=8))
MIN_SPREAD = 10_000
PAYOUT_PERCENT = 85
CATALOG = Path(__file__).resolve().parents[1] / "market/data.json"
AMOBI_CATALOG = "https://wowamobi.com/api/market/items"


def read_house(api, house):
    path = f"/data/wow/ruleset/1/auctions/{house}"
    rows, stamps = [], []
    for suffix, price_key in (("", "buyout"), ("/commodities", "unit_price")):
        response = api.get(path + suffix, timeout=30)
        if response["status"] != 200:
            raise ValueError(f"{path}{suffix}: HTTP {response['status']}")
        payload = response["payload"]
        if not isinstance(payload, dict) or (not suffix and payload.get("id") != house):
            raise ValueError(f"{path}{suffix}: unexpected auction payload")
        listings = commodity_rows(payload) if suffix else payload.get("auctions")
        if not isinstance(listings, list) or not any(
            isinstance(row, dict) and isinstance(row.get("item"), dict) and type(row["item"].get("id")) is int
            and type(row.get(price_key)) is int and row[price_key] > 0
            and type(row.get("quantity", 1)) is int and row.get("quantity", 1) > 0 for row in listings
        ):
            raise ValueError(f"{path}{suffix}: missing auction listings")
        try:
            stamp = parsedate_to_datetime(response["last_modified"])
            if stamp.tzinfo is None:
                raise ValueError("timezone missing")
        except (TypeError, ValueError) as error:
            raise ValueError(f"{path}{suffix}: invalid Last-Modified") from error
        rows.append(listings)
        stamps.append(stamp)
    return auction_depth(*rows), stamps


def rank(prices):
    alliance, horde, neutral = (prices[key] for key in HOUSES)
    rows = []
    for item, ladder in horde.items():
        alliance_ladder = alliance.get(item)
        if not ladder or not alliance_ladder:
            continue
        horde_price, horde_units = ladder[0]
        alliance_price = alliance_ladder[0][0]
        spread = alliance_price - horde_price
        if spread < MIN_SPREAD:
            continue
        neutral_ladder = neutral.get(item)
        neutral_price = neutral_ladder[0][0] if neutral_ladder else None
        sell = min(alliance_price, neutral_price) if neutral_price is not None else alliance_price
        rows.append({
            "id": int(item),
            "horde": horde_price,
            "hordeMinUnits": horde_units,
            "hordeTotalUnits": sum(units for _, units in ladder),
            "alliance": alliance_price,
            "neutral": neutral_price,
            "spread": spread,
            "profit": sell * PAYOUT_PERCENT // 100 - horde_price,
        })
    return sorted(rows, key=lambda row: (-row["spread"], row["id"]))


def add_item_names(rows):
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    fields = catalog["fields"]
    item_id, name, cls, sub = (fields.index(key) for key in ("id", "name", "class", "subclass"))
    known = {
        item[item_id]: (item[name], catalog["subclasses"].get(f"{item[cls]}.{item[sub]}",
                                                            catalog["classes"].get(str(item[cls]), "")))
        for item in catalog["items"] if item[name]
    }
    if any(row["id"] not in known for row in rows):
        try:
            status, _, body = fetch(AMOBI_CATALOG, timeout=8)
            if status != 200:
                raise ValueError(f"HTTP {status}")
            meta = json.loads(body)["meta"]
            for row in rows:
                item = row["id"]
                entry = meta.get(str(item))
                if item not in known and isinstance(entry, list) and entry and isinstance(entry[0], str):
                    category = entry[3] if len(entry) > 3 and isinstance(entry[3], str) else ""
                    known[item] = (entry[0], category)
        except (URLError, TimeoutError, ValueError, KeyError, AttributeError) as error:
            print(f"::warning::阿莫比物品目錄暫時無法使用 ({error})", file=sys.stderr)
    for row in rows:
        row["name"], row["category"] = known.get(row["id"], ("", ""))


def collect(api, out, *, now=None):
    prices, house_times, stamps = {}, {}, []
    for name, house in HOUSES.items():
        prices[name], times = read_house(api, house)
        house_times[name] = min(times).astimezone(TAIPEI).isoformat()
        stamps.extend(times)

    now = now or datetime.now(timezone.utc)
    if max(stamps) - min(stamps) > MAX_SKEW:
        raise ValueError("六個端點的 Last-Modified 相差超過兩分鐘")
    if now - min(stamps) > MAX_AGE or max(stamps) > now + MAX_SKEW:
        raise ValueError("官方拍賣快照過期或時間超前")

    # ISO strings all use +08:00 and the same precision.
    if out.is_file():
        previous = json.loads(out.read_text(encoding="utf-8"))
        if previous.get("schema") == 1:
            previous_times = previous["houseTimes"]
            if previous_times == house_times or any(house_times[name] < previous_times[name] for name in HOUSES):
                return previous, False

    rows = rank(prices)
    if rows:
        add_item_names(rows)
    data = {"schema": 1, "houseTimes": house_times, "rows": rows}
    out.parent.mkdir(parents=True, exist_ok=True)
    staged = out.with_suffix(".tmp")
    try:
        staged.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        staged.replace(out)
    finally:
        staged.unlink(missing_ok=True)
    return data, True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    try:
        data, changed = collect(Api("tw", get_token()), args.out)
    except (OSError, TypeError, ValueError, KeyError) as error:
        sys.exit(f"跨陣營拍賣資料收集失敗：{error}")

    times = "、".join(f"{label} {data['houseTimes'][name]}" for name, label in
                     (("alliance", "聯盟"), ("horde", "部落"), ("neutral", "中立")))
    count = len(data["rows"])
    result = "已產出" if changed else "沿用目前版本"
    summary = f"{result}，{count} 項價差至少 1g。{times}"
    print(summary)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as output:
            output.write(summary + "\n")


if __name__ == "__main__":
    main()
