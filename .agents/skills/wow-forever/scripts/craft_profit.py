#!/usr/bin/env python3
"""Rank a character's known recipes by craft profit on the Horde auction house.

Known recipes come from the character's professions in the Battle.net API (needs Lv10+
and a logout since the last change), reagents and outputs from the site's recipe library
(crafting-leveling/auto-recipes.json), prices from the newer of the official auction API
snapshot and the complete in-game scan (auction_changes.current_levels).

    profit = product's lowest buyout × output × 0.95 (AH cut) − reagents

Reagents are bought up the listing ladder until an unlimited NPC offer is cheaper; the
rest comes from the NPC at its unit price. The site's hourly record adds the product's
low and high over the last --days and warns when its lowest buyout sat under cost for a
quarter of those hours or more: a fresh listing may be holding today's price up. Two
units or fewer on sale get a warning too.
Products the API marks bind-on-pickup cannot be listed; they and products nobody lists
are ranked after, by what a vendor pays. Listing deposits are not counted.

    python3 craft_profit.py                        # main character in local.md, blacksmithing
    python3 craft_profit.py --character <name-surname> --profession alchemy --top 0
    python3 craft_profit.py --all --top 30         # every library recipe, unlearned ones marked
    python3 craft_profit.py --json
"""

import argparse
import email.utils
import json
from pathlib import Path
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auction_changes as ac  # noqa: E402

REPO = Path(__file__).resolve().parents[4]
LIBRARY = REPO / "crafting-leveling" / "auto-recipes.json"
PROFESSION_IDS = {"alchemy": 171, "blacksmithing": 164, "enchanting": 333, "engineering": 202,
                  "leatherworking": 165, "tailoring": 197, "cooking": 185, "first-aid": 129}
NAMES = {"alchemy": "煉金", "blacksmithing": "鍛造", "enchanting": "附魔", "engineering": "工程",
         "leatherworking": "製皮", "tailoring": "裁縫", "cooking": "烹飪", "first-aid": "急救"}
CUT = 0.95
THIN = 2  # this many units or fewer: one seller can hold the price up
BELOW_COST = 0.25  # warn when the lowest buyout sat under cost this share of the window's hours


def ladder(levels, qty, cap=None):
    """(copper, units) for up to qty units from [(unit price, units)], stopping at prices >= cap."""
    cost, got = 0, 0
    for price, units in levels or ():
        if cap is not None and price >= cap:
            break
        take = min(qty - got, units)
        cost, got = cost + take * price, got + take
        if got == qty:
            break
    return cost, got


def reagent_cost(qty, levels, offer=None):
    """(copper, source) for qty units: listings first, an NPC offer (copper, pack, vendor) once
    cheaper; (None, '無貨') when neither covers them."""
    unit = offer[0] / offer[1] if offer else None
    cost, got = ladder(levels, qty, unit)
    if got == qty:
        return cost, "AH"
    if offer:
        return cost + (qty - got) * unit, "NPC" if not got else "AH+NPC"
    return None, "無貨"


def window(series, since, now):
    """Lowest buyout in force each hour after since up to now, sold-out and unseen hours left out."""
    prices, current, points = [], ac.price_at(series, since), iter([(h, p) for h, p in series if since < h <= now])
    point = next(points, None)
    for hour in range(since + 1, now + 1):
        while point and point[0] <= hour:
            current, point = point[1], next(points, None)
        if isinstance(current, int):
            prices.append(current)
    return prices


def price_recipe(recipe, levels, supplies, item, history=None):
    """One row: reagent cost, product price, AH profit, vendor profit and warnings.

    item is the product's {sell, bind}; history is its hourly lowest buyouts over the window."""
    out = recipe.get("output") or 1
    mats, missing, cost = [], [], 0
    for item_id, qty in recipe["reagents"]:
        copper, source = reagent_cost(qty, levels.get(item_id), supplies.get(str(item_id)))
        mats.append({"id": item_id, "qty": qty, "cost": copper, "source": source})
        if copper is None:
            missing.append(item_id)
        else:
            cost += copper
    product = recipe.get("product")
    listing = levels.get(product) or []
    low = listing[0][0] if listing else None
    units = sum(n for _, n in listing)
    bop = (item or {}).get("bind") == "ON_ACQUIRE"
    sell = (item or {}).get("sell") or 0
    complete = not missing
    row = {"name": recipe["name"], "product": product, "output": out, "learn": recipe.get("learn"),
           "mats": mats, "missing": missing, "cost": cost if complete else None,
           "low": low, "units": units, "bop": bop, "sell": sell * out,
           "profit": round(low * out * CUT - cost) if complete and low and not bop else None,
           "vendorProfit": round(sell * out - cost) if complete and item else None,
           "low7": min(history) if history else None, "high7": max(history) if history else None,
           "belowCost": None, "warnings": []}
    if missing:
        row["warnings"].append("缺料")
    if not product:
        row["warnings"].append("成品不是物品")
    if bop:
        row["warnings"].append("拾取綁定，只能賣商店")
    if row["profit"] is not None and units <= THIN:
        row["warnings"].append(f"只有 {units} 件掛單")
    if row["profit"] is not None and history:
        row["belowCost"] = sum(1 for p in history if p * out * CUT < cost) / len(history)
        if row["belowCost"] >= BELOW_COST:
            row["warnings"].append(f"期間 {row['belowCost']:.0%} 的時間低於成本")
    return row


def rank(rows):
    """AH-priced rows by profit, then the rest by vendor profit."""
    listed = sorted((r for r in rows if r["profit"] is not None), key=lambda r: -r["profit"])
    rest = sorted((r for r in rows if r["profit"] is None),
                  key=lambda r: -(r["vendorProfit"] if r["vendorProfit"] is not None else -10**12))
    return listed, rest


def known_recipes(slug, profession_id):
    """(Battle.net recipe ids, skill, cap, Last-Modified) for one profession of one character."""
    import forever_api
    res = forever_api.Api("tw").get(f"/profile/wow/character/{slug.strip().lower()}/professions")
    if res["status"] != 200:
        sys.exit(f"character {slug}: HTTP {res['status']} (Lv10+ and logged out once since)")
    for p in (res["payload"].get("primaries") or []) + (res["payload"].get("secondaries") or []):
        if p["profession"]["id"] == profession_id:
            tier = (p.get("tiers") or [{}])[-1]
            ids = {r["id"] for t in p.get("tiers") or [] for r in t.get("known_recipes") or []}
            return ids, tier.get("skill_points"), tier.get("max_skill_points"), res["last_modified"]
    return set(), None, None, res["last_modified"]


def item_facts(ids, cache):
    """{item id: {name, sell, bind}} from the API's item endpoint, cached (static data)."""
    path = cache / "wowf-item-facts.json"
    facts = json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    todo = [i for i in ids if i and str(i) not in facts]
    if todo:
        try:
            import forever_api
            api = forever_api.Api("tw")
        except (SystemExit, OSError, ValueError) as error:
            print(f"（物品資料查不到：{error}；略過商店價與綁定）", file=sys.stderr)
            return facts
        for item_id in todo:
            res = api.get(f"/data/wow/item/{item_id}")
            if res["status"] != 200:
                continue
            payload = res["payload"] or {}
            preview = payload.get("preview_item") or {}
            facts[str(item_id)] = {"name": payload.get("name"), "sell": payload.get("sell_price") or 0,
                                   "bind": (preview.get("binding") or {}).get("type")}
            time.sleep(0.02)
        cache.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(facts, ensure_ascii=False), encoding="utf-8")
    return facts


def gold(copper):
    return "—" if copper is None else f"{copper / 10000:.2f}"


def main():
    if hasattr(sys.stdout, "reconfigure"):  # zhTW output; Windows consoles default to cp950
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--character", help="API slug name-surname (default: the main character in --local)")
    parser.add_argument("--local", default="~/.config/wow-forever/local.md", help="local notes holding the main character's slug")
    parser.add_argument("--profession", default="blacksmithing", choices=sorted(PROFESSION_IDS))
    parser.add_argument("--all", action="store_true", help="every library recipe, not only known ones")
    parser.add_argument("--days", type=float, default=7, help="product price window from the hourly record (default 7)")
    parser.add_argument("--top", type=int, default=20, help="AH-priced rows to print (0: all, and every unlisted row)")
    ac.add_source_options(parser)
    parser.add_argument("--library", type=Path, default=LIBRARY, help="auto-recipes.json")
    parser.add_argument("--auctions", help="auctions.json path or URL (default: the auction-data branch)")
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "wowamobi-cache")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    lib = json.loads(args.library.read_text(encoding="utf-8"))
    recipes = list(lib["professions"].get(args.profession, {}).get("recipes", {}).values())
    if not recipes:
        sys.exit(f"{args.library} has no {args.profession} recipes")
    slug = args.character
    if not slug:
        from leveling_route import local_slug
        slug = local_slug(args.local)
    known, skill, cap, modified = (set(), None, None, None)
    if slug:
        known, skill, cap, modified = known_recipes(slug, PROFESSION_IDS[args.profession])
    elif not args.all:
        sys.exit("no --character and no main character slug in --local; pass one or use --all")
    if slug and not known and not args.all:
        sys.exit(f"{slug} knows no {args.profession} recipes in the API; use --all to price every recipe")
    chosen = recipes if args.all else [r for r in recipes if r.get("battle_net_recipe_id") in known]

    levels, source = ac.current_levels(ac.ap.resolve_wow_root(args.root), args.source)
    try:
        data = ac.load_record(args.auctions)
        record, now = data["items"], data["hours"][-1]
    except (OSError, ValueError) as error:
        print(f"（每小時紀錄讀不到：{error}；略過期間高低價）", file=sys.stderr)
        record, now = {}, 0
    since = now - round(args.days * 24)
    facts = item_facts({r.get("product") for r in chosen}, args.cache)
    try:
        meta = ac.load_market(args.cache, 24).get("meta", {})
    except (OSError, ValueError):
        meta = {}

    def name_of(item_id, fallback=None):
        row = meta.get(str(item_id))
        if row:
            return row[0]
        library = lib["items"].get(str(item_id))
        if library and not library.startswith("物品 "):
            return library
        return (facts.get(str(item_id)) or {}).get("name") or fallback or f"物品 {item_id}"

    rows = []
    for r in chosen:
        product = r.get("product")
        series = record.get(str(product), [0, []])[1] if product else []
        row = price_recipe(r, levels, lib["supplies"], facts.get(str(product)),
                           window(series, since, now) if series else [])
        row["name"] = name_of(product, r["name"]) if product else r["name"]
        row["known"] = r.get("battle_net_recipe_id") in known
        for m in row["mats"]:
            m["name"] = name_of(m["id"])
        rows.append(row)
    listed, rest = rank(rows)

    head = {"profession": args.profession, "character": slug, "skill": skill, "cap": cap,
            "characterAt": modified, "known": len(known), "priced": len(chosen),
            "priceSource": source, "days": args.days}
    if args.json:
        json.dump({**head, "listed": listed, "unlisted": rest}, sys.stdout, ensure_ascii=False, indent=1)
        print()
        return

    when = (email.utils.parsedate_to_datetime(modified).astimezone(ac.TAIPEI).strftime("%m/%d %H:%M")
            if modified else "時間不明")
    if not slug:
        who = NAMES[args.profession]
    elif skill is None:
        who = f"{slug} 沒有{NAMES[args.profession]}（API {when}）"
    else:
        who = f"{slug} {NAMES[args.profession]} {skill}/{cap}，已學 {len(known)} 個（API {when}）"
    scope = f"全部 {len(chosen)} 個配方" if args.all else f"{len(chosen)} 個已學配方"
    print(f"{who}｜算 {scope}｜價格：{source['text']}")
    print("每次淨利 = 成品最低一口價 × 產量 × 0.95 − 材料（掛單由低到高買足一次的量，NPC 較便宜時改用 NPC）；未計保證金\n")
    shown = listed if args.top <= 0 else listed[:args.top]
    print(f"## 部落 AH 有成品掛單（{len(listed)} 項，列 {len(shown)} 項，依淨利排序）\n")
    print(f"| # | 成品 | 學習技能 | 成品最低價（件） | 材料 | 每次淨利 | {args.days:g} 天低～高 | 備註 |")
    print("|---:|---|---:|---:|---:|---:|---|---|")
    for i, r in enumerate(shown, 1):
        hist = f"{gold(r['low7'])}～{gold(r['high7'])}" if r["low7"] is not None else "—"
        notes = "；".join((["未學"] if args.all and not r["known"] else []) + r["warnings"])
        out = f"×{r['output']}" if r["output"] > 1 else ""
        print(f"| {i} | {r['name']}{out} | {r['learn']} | {gold(r['low'])}（{r['units']}） | {gold(r['cost'])} "
              f"| {gold(r['profit'])} | {hist} | {notes} |")
    positive = sum(1 for r in listed if r["profit"] > 0)
    short = sum(1 for r in rest if r["missing"])
    print(f"\n正淨利 {positive} 項；沒有成品掛單、不能上拍賣或缺料 {len(rest)} 項（缺料 {short}）", end="")
    if args.top > 0:
        vendor = [r for r in rest if (r["vendorProfit"] or 0) > 0]
        tail = (f"，其中賣商店會賺的：" + "、".join(f"{r['name']} {gold(r['vendorProfit'])}g" for r in vendor[:5])
                if vendor else "，賣商店全部不賺")
        print(f"{tail}。--top 0 列出全部。")
        return
    print("，依賣商店淨利排序：\n")
    print("| # | 成品 | 學習技能 | 材料 | 商店價 | 賣商店淨利 | 備註 |")
    print("|---:|---|---:|---:|---:|---:|---|")
    for i, r in enumerate(rest, 1):
        mats = gold(r["cost"]) if not r["missing"] else "缺料：" + "、".join(m["name"] for m in r["mats"] if m["cost"] is None)
        notes = "；".join((["未學"] if args.all and not r["known"] else []) + r["warnings"])
        print(f"| {i} | {r['name']} | {r['learn']} | {mats} | {gold(r['sell'])} | {gold(r['vendorProfit'])} | {notes} |")


if __name__ == "__main__":
    main()
