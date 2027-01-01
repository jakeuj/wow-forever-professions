#!/usr/bin/env python3
"""Compare TW PvP Horde prices. --need quotes an AH shopping list at actual quantities.

Only --need items enter the purchase total. --ids can include a finished item to
compare with the order. JSON amounts are copper. Item history is per unit.
--basket-history estimates a lower bound for all --need quantities together.
"""

import argparse
import datetime
import json
from pathlib import Path
import re
import statistics
import sys
import tempfile

import auction_changes as ac
import auction_hours
import craft_profit as cp

# These TW item endpoints return 404. Names verified against the Forever recipe API (2027-01-01).
CRAFTED_NAMES = {273919: "正義脛甲", 273911: "正義護脛", 273915: "正義足靴"}


def gold_amount(text):
    match = re.fullmatch(r"(\d+)(?:\.(\d{1,4}))?", text)
    if not match:
        raise argparse.ArgumentTypeError("請輸入非負金額，最多四位小數")
    gold, fraction = match.groups("")
    return int(gold) * 10000 + int(fraction.ljust(4, "0"))


def cap(text):
    """Parse ITEM_ID=GOLD exactly to copper, inclusive."""
    item, _, amount = text.partition("=")
    if not re.fullmatch(r"[1-9]\d*", item):
        raise argparse.ArgumentTypeError("請輸入 物品ID=金額")
    return int(item), gold_amount(amount)


def need(text):
    if not re.fullmatch(r"[1-9]\d*=[1-9]\d*", text):
        raise argparse.ArgumentTypeError("請輸入 物品ID=數量，兩者都要是正整數")
    item, quantity = text.split("=")
    return int(item), int(quantity)


def taipei_time(hour):
    return datetime.datetime.fromtimestamp(hour * 3600, ac.TAIPEI)


def date_of(hour):
    return taipei_time(hour).date().isoformat()


def history(series, hours, threshold):
    """Older daily lows count toward the record low only. Never synthesize missed snapshots."""
    low, when = min(((p, h) for h, p in series if p), default=(None, None))
    prices, daily = [], {}
    for h in hours:
        value = ac.price_at(series, h)
        if not isinstance(value, int) or value <= 0:
            continue
        prices.append(value)
        day = date_of(h)
        daily[day] = min(daily.get(day, value), value)
    return {"recordLow": low, "recordLowDate": date_of(when) if when is not None else None,
            "low7": min(prices, default=None), "median7": statistics.median(prices) if prices else None,
            "listed7": len(prices), "dailyLow7": daily, "threshold": threshold,
            "atOrBelow7": sum(p <= threshold for p in prices) if threshold is not None else None}


def basket_history(quantities, hours, snapshots):
    """Same-hour AH lower bounds. Listed units span all tiers, not just the cheapest."""
    window = set(hours)
    required = {str(item): qty for item, qty in quantities.items()}
    observed, totals = 0, []
    unseen = set(required)
    for hour, items in snapshots:
        if hour not in window:
            continue
        observed += 1
        available = required.keys() & items.keys()
        unseen.difference_update(available)
        if all(key in available and items[key][0] > 0 and items[key][1] >= qty
               for key, qty in required.items()):
            totals.append((sum(items[key][0] * qty for key, qty in required.items()), hour))
    low, when = min(totals, default=(None, None))
    return {"snapshots7": observed, "sufficient7": len(totals), "unseenIds": sorted(map(int, unseen)),
            "low7": low, "low7At": taipei_time(when).isoformat(timespec="minutes") if when is not None else None,
            "median7": statistics.median(value for value, _ in totals) if totals else None}


def quote(recipe, lib, levels, facts, unread):
    """One craft, before tips and patterns. Missing or bound materials have no zero-price substitute."""
    mats, subtotal = [], 0
    for mid, qty in recipe["reagents"]:
        fact = facts.get(str(mid), {})
        if fact.get("bind") == "ON_ACQUIRE":
            cost, source = None, "拾取綁定"
        elif mid in unread:
            cost, source = None, "價階未知"
        else:
            cost, source = cp.reagent_cost(qty, levels.get(mid), lib["supplies"].get(str(mid)))
        subtotal += cost or 0
        mats.append({"id": mid, "name": fact.get("name") or lib["items"].get(str(mid)), "qty": qty,
                     "source": source, "cost": cost})
    complete = all(m["cost"] is not None for m in mats)
    return {"recipe": recipe.get("battle_net_recipe_id"), "pattern": recipe.get("formula") or None,
            "mats": mats, "subtotal": subtotal, "cost": subtotal if complete else None}


def purchase(book, qty, limit):
    """Quote all available units up to qty. A target price never hides higher tiers."""
    if book is None:
        return {"qty": qty, "tiers": None, "short": None, "cost": None, "withinCap": None}
    tiers, left = [], qty
    for price, units in book:
        take = min(left, units)
        tiers.append([price, take])
        left -= take
        if not left:
            break
    return {"qty": qty, "tiers": tiers, "short": left,
            "cost": None if left else sum(p * n for p, n in tiers),
            "withinCap": sum(n for p, n in tiers if p <= limit) if limit is not None else None}


def report(ids, archive, levels, source, caps, lib, recipes, facts, *, needs=(), fee=None, hourly=None):
    end = archive["hours"][-1]
    hours = [h for h in archive["hours"] if end - 168 < h <= end]
    unread = set(source.get("unread", []))
    quantities = {}
    for item, qty in needs:
        quantities[item] = quantities.get(item, 0) + qty
    rows = []
    for item in dict.fromkeys([*ids, *quantities]):
        key = str(item)
        book = levels.get(item, []) if item not in unread else []
        price = book[0][0] if book else None
        fact = facts.get(key, {})
        name = fact.get("name") or lib["items"].get(key)
        if not name or name == f"物品 {key}":
            name = CRAFTED_NAMES.get(item, name)
        row = {"id": item, "name": name, "bind": fact.get("bind"),
               "price": price, "atPrice": book[0][1] if book else None,
               "units": None if item in unread else sum(n for _, n in book),
               **history(archive["items"].get(key, [0, []])[1], hours, caps.get(item, price))}
        if item in quantities:
            row["purchase"] = purchase(None if item in unread else book, quantities[item], caps.get(item))
        row["crafts"] = []
        for recipe in recipes.get(item, []):
            craft = quote(recipe, lib, levels, facts, unread)
            if craft["cost"] is not None and row["bind"] != "ON_ACQUIRE":
                if price is not None:
                    craft["vsBuyout"] = price - craft["cost"]
                if item in caps:
                    craft["vsCap"] = caps[item] - craft["cost"]
            row["crafts"].append(craft)
        rows.append(row)
    start = min((s[0][0] for _, s in archive["items"].values() if s), default=hours[0])
    result = {"priceSource": {k: v for k, v in source.items() if k != "unread"},
              "archiveFrom": date_of(start), "archiveAt": archive.get("updatedAt"),
              "snapshots7": len(hours), "items": rows}
    if quantities:
        costs = [r["purchase"]["cost"] for r in rows if "purchase" in r]
        cost = sum(costs) if None not in costs else None
        result["order"] = {"cost": cost, "fee": fee,
                           "total": cost + fee if cost is not None and fee is not None else None}
        if hourly is not None:
            result["order"]["basketHistory"] = basket_history(quantities, hours, hourly)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ids", type=int, nargs="+", default=[], help="另查單價的物品，不列入採購合計")
    parser.add_argument("--need", type=need, nargs="+", action="extend", default=[], metavar="ID=QTY",
                        help="實際要從 AH 買的物品與數量，重複 ID 合併計價")
    parser.add_argument("--fee", type=gold_amount, help="整筆代工費（金），明確免工錢才填 0")
    parser.add_argument("--basket-history", nargs="?", const="", metavar="DIR",
                        help="估算 --need 整批材料近七天同輪低價，可指定本機 hourly 目錄")
    parser.add_argument("--cap", action="append", type=cap, default=[], help="含上限的金額，可重複指定 ID=金額")
    parser.add_argument("--auctions", help="auctions.json 路徑或網址")
    ac.add_source_options(parser)
    args = parser.parse_args()
    requested = set(args.ids) | {i for i, _ in args.need}
    if not requested or any(i <= 0 for i in requested) or any(i not in requested for i, _ in args.cap):
        parser.error("請列出有效的物品 ID，含指定上限的物品")
    if args.fee is not None and not args.need:
        parser.error("--fee 需搭配 --need")
    if args.basket_history is not None and not args.need:
        parser.error("--basket-history 需搭配 --need")
    data = ac.load_record(args.auctions)
    if not data.get("hours") or data.get("house") != 113 or data.get("region") != "tw" or data.get("ruleset") != 1:
        parser.error("請使用含逐時快照的台服 PvP 部落 113 號拍賣紀錄")
    levels, source = ac.current_levels(ac.ap.resolve_wow_root(args.root), args.source, strict_scan=True)
    lib = json.loads(cp.LIBRARY.read_text(encoding="utf-8"))
    recipes, lookup = {}, requested.copy()
    for profession in lib["professions"].values():
        for r in profession["recipes"].values():
            product = r.get("product")
            if product in args.ids and r.get("output") == 1 and r["reagents"]:
                recipes.setdefault(product, []).append(r)
                lookup.update(mid for mid, _ in r["reagents"])
    try:
        facts = cp.item_facts(lookup, Path(tempfile.gettempdir()) / "wowamobi-cache")
    except (OSError, ValueError) as error:
        print(f"無法取得物品明細，請另查綁定與繁中名稱（{error}）", file=sys.stderr)
        facts = {}
    catalog = auction_hours.market_names(cp.REPO)
    for item in lookup:
        key = str(item)
        if key in catalog and not facts.get(key, {}).get("name"):
            facts.setdefault(key, {})["name"] = catalog[key][0]
    hourly = None
    if args.basket_history is not None:
        # A rolling 168 hours can span eight Taiwan calendar dates.
        last_day = taipei_time(data["hours"][-1]).date()
        try:
            hourly = auction_hours.load(args.basket_history, 8, today=last_day)
        except (OSError, ValueError) as error:
            print(f"無法取得整批材料歷史，仍列出現價與單件紀錄（{error}）", file=sys.stderr)
    result = report(args.ids, data, levels, source, dict(args.cap), lib, recipes, facts,
                    needs=args.need, fee=args.fee, hourly=hourly)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
