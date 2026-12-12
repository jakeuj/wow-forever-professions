#!/usr/bin/env python3
"""Build market/data.json for the personal market page from an Auctionator scan.

Prices come from the site owner's own Auctionator save (read-only; run /reload or
log out in game first). Item names, quality and categories come from the Forever
client tables on wago.tools (zhTW) for the installed build; items the client
tables lack, and every icon, come from Wowhead's Forever tooltip data. Lookups are
cached, and names and icons already in market/data.json are reused, so later runs
only fetch items that are new to the scan. Names still left as "[English]" in Forever data
use Wowhead's Classic zhTW name, as the game does.

    python3 scripts/build-market-data.py
"""

import argparse
import concurrent.futures
import csv
import datetime
import json
from pathlib import Path
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / ".agents/skills/wow-forever/scripts"))
import auctionator_prices as ap  # noqa: E402
from forever_api import Api  # noqa: E402
from gear_vendor_prices import tooltip_vendor_sell  # noqa: E402

USER_AGENT = "Mozilla/5.0 (compatible; wow-forever-professions-site-build)"
WAGO = "https://wago.tools/db2/{table}/csv?build={build}&locale=zhTW"
WOWHEAD = "https://nether.wowhead.com/{env}/tw/tooltip/item/{id}"
DAY0 = datetime.date(2020, 1, 1)
TAIPEI = datetime.timezone(datetime.timedelta(hours=8))
GEAR_CLASSES = {2, 4}
VENDOR_FIELD = "vendorSellCopper"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read()


def installed_build(root):
    info = Path(root) / ".build.info"
    lines = info.read_text(encoding="utf-8").splitlines()
    header = [h.split("!")[0] for h in lines[0].split("|")]
    for line in lines[1:]:
        row = dict(zip(header, line.split("|")))
        if row.get("Product") == "wowf" and row.get("Active") == "1":
            return row["Version"]
    sys.exit("no active wowf entry in .build.info; pass --build")


def client_table(cache, build, table):
    path = cache / build / f"{table}.csv"
    if not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(get(WAGO.format(table=table, build=build)))
    csv.field_size_limit(sys.maxsize)
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def wowhead_item(cache, item_id, env="forever"):
    path = cache / ("wowhead" if env == "forever" else f"wowhead-{env}") / f"{item_id}.json"
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    path.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(3):
        try:
            data = json.loads(get(WOWHEAD.format(env=env, id=item_id)))
            break
        except urllib.error.HTTPError as error:
            if error.code == 404:
                data = {}  # Wowhead does not know the item; remember that
                break
            if attempt == 2:
                return None
            time.sleep(2 * (attempt + 1))
        except Exception:
            if attempt == 2:
                return None
            time.sleep(2 * (attempt + 1))
    keep = {"name": data.get("name"), "quality": data.get("quality"), "icon": data.get("icon")}
    if env == "forever":
        keep[VENDOR_FIELD] = tooltip_vendor_sell(data.get("tooltip"))
    level = re.search(r"需要等級\s*(?:<!--rlvl-->)?(\d+)", data.get("tooltip", ""))
    keep["level"] = int(level.group(1)) if level else None
    path.write_text(json.dumps(keep, ensure_ascii=False), encoding="utf-8")
    time.sleep(0.1)
    return keep


def day_iso(day):
    return (DAY0 + datetime.timedelta(days=int(day))).isoformat()


def official_vendor_prices(ids, workers):
    if not ids:
        return {}
    try:
        api = Api("tw")
    except (OSError, ValueError, SystemExit):
        print("商人回收價：官方物品查詢暫缺，使用客戶端表與已核對的永恆提示框", file=sys.stderr)
        return {}

    def check(item_id):
        try:
            response = api.get(f"/data/wow/item/{item_id}")
        except (OSError, ValueError):
            return item_id, None
        item = response["payload"] or {}
        if response["status"] != 200 or item.get("id") != item_id:
            return item_id, None
        price = ((item.get("preview_item") or {}).get("sell_price") or {}).get("value")
        return item_id, price if type(price) is int and price >= 0 else None

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        return {item_id: price for item_id, price in pool.map(check, ids) if price is not None}


def cached_vendor_price(cache, item_id):
    # auction_gear.py already caches the full Forever tooltip for legacy gear missing from ItemSparse.
    for directory in ("wowhead", "wowhead-tooltip"):
        path = cache / directory / f"{item_id}.json"
        if not path.is_file():
            continue
        try:
            item = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        price = item.get(VENDOR_FIELD)
        if type(price) is int and price >= 0:
            return price
        if (price := tooltip_vendor_sell(item.get("tooltip"))) is not None:
            return price
    return None


def add_vendor_prices(data, sparse, build, cache, workers, previous=None):
    fields = data["fields"]
    id_field, class_field, count_field = (fields.index(k) for k in ("id", "class", "count"))
    previous = previous or {}
    prices, verify = {}, []
    for row in data["items"]:
        if row[class_field] not in GEAR_CLASSES:
            continue
        item_id = row[id_field]
        client = sparse.get(item_id, {}).get("SellPrice") or ""
        if client.isdecimal() and int(client) > 0:
            prices[item_id] = int(client)
        elif item_id in previous:
            prices[item_id] = previous[item_id]
        else:
            cached = cached_vendor_price(cache, item_id)
            if cached is not None:
                prices[item_id] = cached
            if row[count_field] and (item_id in sparse or cached is None):
                verify.append(item_id)
    prices.update(official_vendor_prices(verify, workers))
    if VENDOR_FIELD not in fields:
        fields.append(VENDOR_FIELD)
    value_field = fields.index(VENDOR_FIELD)
    for row in data["items"]:
        value = prices.get(row[id_field])
        if len(row) > value_field:
            row[value_field] = value
        else:
            row.append(value)
    data["vendorSellBuild"] = build


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", default="/Applications/World of Warcraft", help="WoW install root")
    parser.add_argument("--file", type=Path, help="a specific Auctionator.lua")
    parser.add_argument("--build", help="client build for name tables; default: the installed wowf build")
    parser.add_argument("--faction", default="部落", help="auction house the scan was taken at (shown on the page)")
    parser.add_argument("--realm", help="Auctionator database key (defaults to PvP Horde when present for 部落)")
    parser.add_argument("--out", type=Path, default=REPO / "market/data.json")
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "wow-forever-site-cache")
    parser.add_argument("--workers", type=int, default=4, help="parallel Wowhead lookups")
    args = parser.parse_args()

    save = args.file or next(iter(ap.find_saved_files(args.root)), None)
    if save is None or not save.is_file():
        sys.exit("Auctionator.lua not found; type /reload in game (or log out) first")
    realms = ap.load_price_db(save)
    realm = args.realm
    if realm is None:
        realm = "PvP Horde" if args.faction == "部落" and "PvP Horde" in realms else max(
            realms, key=lambda k: len(realms[k]) if isinstance(realms[k], dict) else 0, default=None)
    if realm not in realms or not isinstance(realms[realm], dict) or not realms[realm]:
        sys.exit(f"No Auctionator prices for database {realm!r}. Available: {', '.join(realms)}")
    scan = {int(k): v for k, v in realms[realm].items() if re.fullmatch(r"\d+", str(k)) and isinstance(v, dict)}

    try:
        snapshot = ap.horde_full_scan(save, same_visit=True, with_ref=True) if realm == "PvP Horde" else None
    except (OSError, ValueError, IndexError) as error:
        print(f"Could not read the companion scan: {error}", file=sys.stderr)
        snapshot = None
    if snapshot:
        stamp, listings = snapshot
        stamp = datetime.datetime.fromtimestamp(stamp, TAIPEI)
        scan_day = (stamp.date() - DAY0).days
        # Items outside the handbook's profession list (`ref`) have no price levels, only units;
        # their lowest price comes from Auctionator's scan of the same visit.
        scan = {item_id: scan.get(item_id, {}) for item_id, row in listings.items()
                if row.get("q") and not row.get("failure")
                and (row.get("d") or (row.get("ref") and scan.get(item_id, {}).get("m")))}
    started = ap.full_scan_started(save)
    scan_started = datetime.datetime.fromtimestamp(started, TAIPEI).isoformat(timespec="minutes") if started else None
    build = args.build or installed_build(args.root)
    sparse = {int(r["ID"]): r for r in client_table(args.cache, build, "ItemSparse")}
    classes_of = {int(r["ID"]): (int(r["ClassID"]), int(r["SubclassID"])) for r in client_table(args.cache, build, "Item")}
    class_names = {int(r["ClassID"]): r["ClassName_lang"] for r in client_table(args.cache, build, "ItemClass")}
    subclass_names = {f'{r["ClassID"]}.{r["SubClassID"]}': r["DisplayName_lang"]
                      for r in client_table(args.cache, build, "ItemSubClass")}

    previous, previous_vendor_prices = {}, {}
    if args.out.is_file():
        old = json.loads(args.out.read_text(encoding="utf-8"))
        fields = old["fields"]
        if old.get("faction") == args.faction:
            previous = {row[0]: dict(zip(fields, row)) for row in old["items"]}
            if old.get("vendorSellBuild") == build:
                previous_vendor_prices = {item_id: row[VENDOR_FIELD] for item_id, row in previous.items()
                                          if type(row.get(VENDOR_FIELD)) is int and row[VENDOR_FIELD] >= 0}

    need_wowhead = [i for i in scan if not (previous.get(i, {}).get("icon") and (i in sparse or previous.get(i, {}).get("name")))]
    print(f"{len(scan)} items; Wowhead lookups needed: {len(need_wowhead)}", file=sys.stderr)
    wowhead = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for item_id, data in zip(need_wowhead, pool.map(lambda i: wowhead_item(args.cache, i), need_wowhead)):
            wowhead[item_id] = data or {}

    fields = ["id", "name", "quality", "class", "subclass", "icon", "level", "price", "count", "day", "prev", "prevDay"]
    rows, unnamed = [], 0
    latest_day = 0
    for item_id, rec in scan.items():
        old = previous.get(item_id, {})
        web = wowhead.get(item_id, {})
        sp = sparse.get(item_id)
        name = (sp and sp["Display_lang"]) or web.get("name") or old.get("name")
        if name and name.startswith("["):
            # Forever data still has some untranslated "[English]" names; the game
            # shows the Classic zhTW name, which Wowhead's Classic data carries.
            name = (wowhead_item(args.cache, item_id, "classic") or {}).get("name") or name
        if not name:
            unnamed += 1
            continue
        quality = int(sp["OverallQualityID"]) if sp else web.get("quality", old.get("quality"))
        cls, sub = classes_of.get(item_id, (old.get("class"), old.get("subclass")))
        level = int(sp["RequiredLevel"]) if sp and sp["RequiredLevel"].isdigit() else None
        if level is None and cls in GEAR_CLASSES:
            level = web.get("level", old.get("level"))
        lows, highs, avail = rec.get("l") or {}, rec.get("h") or {}, rec.get("a") or {}
        days = {int(d) for d in list(lows) + list(highs)}
        if snapshot:
            days = {d for d in days if d < scan_day} | {scan_day}
            listing = listings[item_id]
            price = round(min(tier[1] for tier in listing["d"].values())) if listing.get("d") else rec.get("m")
            count = listing["q"]
        else:
            price = rec.get("m")
            count = avail.get(str(max(days)), avail.get(max(days))) if days else None
        if not days:
            continue
        pick = lambda table, d: table.get(str(d), table.get(d))
        last = max(days)
        latest_day = max(latest_day, last)
        prev_day = max(days - {last}, default=None)
        old_day = old.get("day")
        previous_day = day_iso(prev_day) if prev_day is not None else None
        previous_price = (pick(lows, prev_day) or pick(highs, prev_day)) if prev_day is not None else None
        if old_day and old_day < day_iso(last) and (not previous_day or old_day > previous_day):
            previous_day, previous_price = old_day, old.get("price")
        elif old_day == day_iso(last) and not previous_day:
            previous_day, previous_price = old.get("prevDay"), old.get("prev")
        rows.append([
            item_id, name, quality, cls, sub, web.get("icon") or old.get("icon"), level or None,
            price, count, day_iso(last),
            previous_price, previous_day,
        ])

    if realm == "PvP Horde":
        # Auctionator 349 split the Horde database. Keep older entries addressable
        # from favorites and shared links, with zero stock until seen again.
        current_ids = {row[0] for row in rows}
        for item_id, old in previous.items():
            if item_id not in current_ids:
                rows.append([0 if field == "count" else old.get(field) for field in fields])

    used_classes = {r[3] for r in rows}
    used_subclasses = {f"{r[3]}.{r[4]}" for r in rows}
    data = {
        "generatedAt": datetime.datetime.now(TAIPEI).isoformat(timespec="minutes"),
        "scanStartedAt": scan_started,
        "savedAt": datetime.datetime.fromtimestamp(save.stat().st_mtime, TAIPEI).isoformat(timespec="minutes"),
        **({"snapshotAt": stamp.isoformat(timespec="seconds")} if snapshot else {}),
        "latestDay": day_iso(latest_day),
        "faction": args.faction,
        "build": build,
        "classes": {str(c): class_names.get(c, str(c)) for c in sorted(c for c in used_classes if c is not None)},
        "subclasses": {k: subclass_names.get(k, k) for k in sorted(used_subclasses)},
        "fields": fields,
        "items": sorted(rows, key=lambda r: r[0]),
    }
    add_vendor_prices(data, sparse, build, args.cache, args.workers, previous_vendor_prices)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {args.out.relative_to(REPO)}: {len(rows)} items, latest day {data['latestDay']}, "
          f"{unnamed} without a name skipped", file=sys.stderr)


if __name__ == "__main__":
    main()
