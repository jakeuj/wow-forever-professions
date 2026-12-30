"""Build compact price evidence from real Horde snapshots, independently of the rolling archive."""
import datetime as dt
import json
import math
import os
from pathlib import Path
import statistics
import sys

ROOT = Path(__file__).resolve().parents[1]
TW = dt.timezone(dt.timedelta(hours=8))


def variants(auctions):
    """Keep the exact item + bonus vector. Do not infer a suffix from the base price."""
    result = {}
    for row in auctions:
        item = row.get("item") or {}
        bonuses = item.get("bonus_lists") or []
        if not bonuses or not item.get("id") or not row.get("buyout"):
            continue
        key = "/".join(map(str, [item["id"], *sorted(set(bonuses))]))
        n = row.get("quantity") or 1
        price = row["buyout"] // n
        low, count = result.get(key, (price, 0))
        result[key] = [min(price, low), count + n]
    return result


def samples(series, hours):
    cursor, price = 0, None
    for hour in hours:
        while cursor < len(series) and series[cursor][0] <= hour:
            price = series[cursor][1]
            cursor += 1
        if price and price > 0:
            yield hour, price


def evidence(pairs, record):
    prices = sorted(p for _, p in pairs)
    days = len({(h + 8) // 24 for h, _ in pairs})
    n = len(prices)
    p25 = None
    if n >= 12 and days >= 3:
        pos = (n - 1) / 4
        a = prices[int(pos)]
        p25 = math.floor(a + (prices[math.ceil(pos)] - a) * (pos % 1) + .5)
    price, hour = record
    return [prices[0] if n else None, statistics.median(prices) if n else None, p25, n, days, price,
            dt.datetime.fromtimestamp(hour * 3600, TW).date().isoformat()]


def update(archive, ladder, state):
    end = archive["hours"][-1]
    if int(dt.datetime.fromisoformat(ladder["updatedAt"]).timestamp() // 3600) != end:
        raise ValueError("行情與歷史批次不符")
    hours = [h for h in archive["hours"] if h > end - 168 and h >= archive.get("hourlyFrom", 0)]
    records = state.setdefault("records", {})
    recent = state.setdefault("variants", {})
    exact = ladder["variants"]
    state.setdefault("variantsFrom", end)
    for key in set(recent) | set(exact):
        rows = [pair for pair in recent.get(key, []) if end - 168 < pair[0] < end]
        if key in exact:
            rows.append([end, exact[key][0]])
        if rows:
            recent[key] = rows
        else:
            recent.pop(key, None)
    stats = {}
    start = state.get("start", end)
    for key, (_, series) in archive["items"].items():
        if series:
            start = min(start, series[0][0])
        low = min(([p, h] for h, p in series if p and p > 0), default=None)
        if low:
            records[key] = min(low, records.get(key, low))
            stats[key] = evidence(list(samples(series, hours)), records[key])
    for key, rows in recent.items():
        low = min([p, h] for h, p in rows)
        records[key] = min(low, records.get(key, low))
        stats[key] = evidence(rows, records[key])
    for key in records.keys() - stats.keys():
        stats[key] = evidence([], records[key])
    state["start"] = start
    return dict(schema=1, region="tw", ruleset=1, house=113, updatedAt=ladder["updatedAt"],
                archiveFrom=start, variantsFrom=state["variantsFrom"], snapshots=len(hours),
                stats=stats, variants=exact)


def recipes():
    lib = json.loads((ROOT / "crafting-leveling/auto-recipes.json").read_text(encoding="utf-8"))
    products = {}
    for profession, book in lib["professions"].items():
        for r in book["recipes"].values():
            if not r.get("product") or not r.get("reagents") or not (r.get("output") or 0) > 0:
                continue
            products.setdefault(str(r["product"]), []).append([
                r.get("battle_net_recipe_id"), profession, r["output"], r["reagents"]])
    return dict(products=products, npc=lib["supplies"])


def publish(directory, path):
    from collect_guild import Publisher
    source = directory / "shopping-history.json"
    archive = json.loads((directory / "auctions.json").read_text(encoding="utf-8"))
    if (archive["region"], archive["ruleset"], archive["house"]) != ("tw", 1, 113):
        raise ValueError("預期台服 PvP 部落行情")
    ladder = json.loads(path.read_text(encoding="utf-8"))
    state = json.loads(source.read_text(encoding="utf-8")) if source.is_file() else {}
    data = update(archive, ladder, state)
    data.update(recipes())
    source.write_text(json.dumps(state, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")
    Publisher(os.environ["DAWNBLADE_PUBLISH_URL"], os.environ["DAWNBLADE_PUBLISH_TOKEN"]).send("market-shopping", data)
    print("AH 採購統計", data["updatedAt"], len(data["stats"]), "筆")


if __name__ == "__main__":
    publish(Path(sys.argv[1]), Path(sys.argv[2]))
