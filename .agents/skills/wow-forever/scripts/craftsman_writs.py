#!/usr/bin/env python3
"""Cheapest Craftsman's Writs (工匠令狀) for supply-faction reputation on the Horde auction house.

Writs and what each wants come from the installed Waylaid Auction Helper
(WaylaidHelper/Data.lua, ns.Writs). A writ is a daily: buy the writ, use it,
hand the wanted item to its customer for 75 / 125 / 200 reputation (journeyman /
expert / artisan; WaylaidHelperDB.rep overrides once a turn-in taught the addon).
Each distinct writ counts once a day, so the ranking is per writ and the daily
totals add one of each.

Prices default to the last Auctionator full scan (lowest unit price per item,
which covers every writ in one go); --api takes one live official snapshot
instead. --owned counts every character's writs and wanted items from
Syndicator as already paid for (cash view), and marks them.

A sealed writ opens into a random writ of its rank; the script assumes every one
is equally likely (not checked in game). It prices opening sealed writs, handing
in only those whose item costs at most the best threshold, and keeps nothing for
the rest. --goal finds the cheapest named writs for that much reputation and the
cheapest mix of named and sealed ones; --done leaves out writs handed in today.

--craft prices making the wanted items with the crafter's known recipes (craft_profit)
next to buying them. Making takes a trip to the bank and an anvil, so the ranking uses
it only when it saves --craft-margin gold or nothing is listed; every row still shows
both prices and the gap. A craft list adds up the reagents, and a last section names
unlearned recipes that would make an item cheaper, with what learning them costs.

    python3 craftsman_writs.py --root '<WoW root>'
    python3 craftsman_writs.py --root ... --owned --api --goal 925 --done 守護者披風
    python3 craftsman_writs.py --root ... --owned --max 1.2 --zone 塔納利斯 菲拉斯
    python3 craftsman_writs.py --root ... --api --json
    python3 craftsman_writs.py --root ... --api --owned --craft --goal 1000
"""

import argparse
import email.utils
import json
import math
from pathlib import Path
import random
import re
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auction_changes as ac  # noqa: E402
import craft_profit as cp  # noqa: E402
from leveling_pricing import GATED_VENDORS  # noqa: E402
from waylaid_crates import (addon_data, auctionator_levels, forever_dir, gold, inventory_time, local_time,
                            lua_table, owned_items, scan_prices, take)  # noqa: E402

REP = {"journeyman": 75, "expert": 125, "artisan": 200}
RANK = {"journeyman": "中級", "expert": "高級", "artisan": "專家級"}
SEALED = {262887: "apprentice", 262888: "journeyman", 262889: "expert", 262890: "artisan"}
MARGIN = 10000  # copper a writ's item must save when made rather than bought before ranking uses making
WRIT = re.compile(r'\{id=(\d+),quest=(\d+),name="Craftsman\'s Writ: ([^"]*)",rank="(\w+)",item=(\d+),count=(\d+)'
                  r'(?:,zone=(\d+))?(,bop=true)?\}')
# Data.lua's ns.Zones are English; the zhTW client names. Riverglades is new in Forever and stays English.
ZONES = {
    "Badlands": "荒蕪之地", "Blasted Lands": "詛咒之地", "Swamp of Sorrows": "悲傷沼澤", "Duskwood": "暮色森林",
    "Wetlands": "濕地", "Dustwallow Marsh": "塵泥沼澤", "Azshara": "艾薩拉", "Western Plaguelands": "西瘟疫之地",
    "Stranglethorn Vale": "荊棘谷", "Alterac Mountains": "奧特蘭克山脈", "Deadwind Pass": "逆風小徑",
    "Arathi Highlands": "阿拉希高地", "Burning Steppes": "燃燒平原", "The Hinterlands": "辛特蘭",
    "Searing Gorge": "灼熱峽谷", "Eastern Plaguelands": "東瘟疫之地", "Hillsbrad Foothills": "希爾斯布萊德丘陵",
    "Ashenvale": "梣谷", "Feralas": "菲拉斯", "Felwood": "費伍德森林", "Thousand Needles": "千針石林",
    "Desolace": "淒涼之地", "Stonetalon Mountains": "石爪山脈", "Tanaris": "塔納利斯", "Un'Goro Crater": "安戈洛環形山",
    "Moonglade": "月光林地", "Silithus": "希利蘇斯",
}


def parse_writs(text, rep=None):
    """Data.lua -> writs: {id, quest, name, rank, rep, item, count, zone, bop}."""
    rep = {**REP, **(rep or {})}
    start = text.find("ns.Zones")
    zones = dict((int(a), b) for a, b in re.findall(r'\[(\d+)\]="([^"]+)"', text[start:text.find("}", start)])) if start >= 0 else {}
    writs = []
    for m in WRIT.finditer(text):
        zone = zones.get(int(m.group(7))) if m.group(7) else None
        writs.append({"id": int(m.group(1)), "quest": int(m.group(2)), "name": m.group(3), "rank": m.group(4),
                      "rep": rep.get(m.group(4)), "item": int(m.group(5)), "count": int(m.group(6)),
                      "zone": ZONES.get(zone, zone), "bop": bool(m.group(8))})
    return writs


def price(writs, levels, owned=None, crafted=None, margin=MARGIN):
    """Adds writ_price, item_price (None when unlisted and not owned), cost, per100 and owned flags to each writ.

    crafted is craft_profit.craft_offers for the crafter. The missing items then get two prices: buy_price
    (the listings) and craft_price (listings cheaper than making one, the rest made). Making takes a trip
    to the bank and an anvil, so item_price uses craft_price only when it saves at least margin copper
    (method "craft") or nothing is listed ("craft_only"); otherwise method stays "buy" and gap shows the
    saving left on the table."""
    owned, crafted = owned or {}, crafted or {}
    rows = []
    for w in writs:
        lw, li = levels.get(w["id"]), levels.get(w["item"])
        own_writ = owned.get(w["id"], 0) > 0
        owned_count = min(owned.get(w["item"], 0), w["count"])
        missing = w["count"] - owned_count
        own_item = missing == 0
        writ_price = 0 if own_writ else (lw[0][0] if lw else None)
        quote = (0, 0) if own_item else take(li or [], 0, missing)
        buy_price = quote[0] if quote else None
        offer = None if own_item else crafted.get(w["item"])
        craft_price = craft_count = gap = None
        method = "buy"
        if offer:
            bought, got = cp.ladder(li, missing, offer["unit"])
            craft_count = missing - got
            # Every listing is cheaper than making one: show what making them all would cost instead.
            craft_price = round(bought + craft_count * offer["unit"]) if craft_count else round(missing * offer["unit"])
            if buy_price is None:
                method = "craft_only"
            else:
                gap = buy_price - craft_price
                method = "craft" if gap >= margin else "buy"
        item_price = buy_price if method == "buy" else craft_price
        cost = None if writ_price is None or item_price is None else writ_price + item_price
        rows.append({**w, "writ_price": writ_price, "writ_units": sum(q for _, q in lw) if lw else 0,
                     "item_price": item_price, "owned_count": owned_count, "buy_count": missing,
                     "max_unit_price": quote[1] if quote else None, "own_writ": own_writ, "own_item": own_item, "cost": cost,
                     "per100": None if cost is None or not w["rep"] else cost * 100 / w["rep"],
                     "buy_price": buy_price, "craft_price": craft_price, "craft_count": craft_count, "gap": gap,
                     "method": method, "craft": offer})
    rows.sort(key=lambda r: (r["per100"] is None, r["per100"] or 0))
    return rows


def craft_list(rows):
    """What the rows that make their item need: (made [(row, units)], reagents {item: {qty, made}}, gap total).

    made marks a reagent the crafter makes too (a sharpening stone) rather than buys. Each writ's
    missing units are made in whole crafts of the recipe's output."""
    made, reagents, gap = [], {}, 0
    for r in rows:
        if r["method"] == "buy" or not r["craft_count"]:
            continue
        made.append((r, r["craft_count"]))
        crafts = math.ceil(r["craft_count"] / r["craft"]["output"])
        for m in r["craft"]["mats"]:
            entry = reagents.setdefault(m["id"], {"qty": 0, "made": False})
            entry["qty"] += m["qty"] * crafts
            entry["made"] = entry["made"] or "自製" in m["source"]
        gap += r["gap"] or 0
    return made, reagents, gap


def learn_hints(rows, offers, levels, formulas):
    """Writs whose item an unlearned recipe (offers: craft_offers of the learnable ones, with "source"
    {recipe} attached) makes for less than the writ's item costs now: [{row, offer, price, saving,
    learn, where, days}], unpriced items first, then by saving. days is the learning cost over one
    turn-in's saving a day (each writ counts once a day)."""
    hints = []
    for r in rows:
        offer = offers.get(r["item"])
        if r["own_item"] or not offer:
            continue
        units = r["buy_count"]
        new = round(units * offer["unit"])
        saving = None if r["item_price"] is None else r["item_price"] - new
        if saving is not None and saving <= 0:
            continue
        fee, where = cp.learn_cost(offer["source"], levels, formulas)
        days = math.ceil(fee / saving) if saving and fee is not None else None
        hints.append({"row": r, "offer": offer, "price": new, "saving": saving, "learn": fee, "where": where,
                      "days": days})
    hints.sort(key=lambda h: (h["saving"] is not None, -(h["saving"] or 0)))
    return hints


def daily(rows, limits=(1.0, 1.2, 1.5, 2.0)):
    """One of each priced writ up to each gold-per-100-rep limit: [(limit, writs, rep, copper)]."""
    out = []
    for limit in limits:
        picked = [r for r in rows if r["per100"] is not None and r["per100"] <= limit * 10000]
        out.append((limit, len(picked), sum(r["rep"] for r in picked), sum(r["cost"] for r in picked)))
    return out


def acceptable(rows, rank, skip=()):
    """Writs of a rank worth handing in when a sealed one opens into them, cheapest item first."""
    return sorted((r for r in rows if r["rank"] == rank and r["item_price"] is not None and r["id"] not in skip),
                  key=lambda r: r["item_price"])


def walk(ladder, units):
    """Copper for `units` (may be fractional) off a price ladder, or None when it runs dry."""
    cost = 0
    for unit_price, quantity in ladder:
        n = min(units, quantity)
        cost += n * unit_price
        units -= n
        if units <= 1e-9:
            return cost
    return None


def sealed_deal(rows, rank, kinds, ladder, count=1, skip=()):
    """Cheapest expected way to hand in `count` different writs out of sealed ones, or None.

    kinds is how many writs the rank has, each assumed equally likely. Each drawn writ whose item costs at
    most `limit` is handed in once, the rest earn nothing. With m such writs and j already handed in, the next
    one takes kinds / (m - j) openings on average, and the items handed in average the mean of the m.
    """
    usable, best, total = acceptable(rows, rank, skip), None, 0
    for m, row in enumerate(usable, 1):
        total += row["item_price"]
        if m < count or (m < len(usable) and usable[m]["item_price"] == row["item_price"]):
            continue
        opens = sum(kinds / (m - j) for j in range(count))
        copper = walk(ladder, opens)
        if copper is not None and (best is None or copper + count * total / m < best["cost"]):
            best = {"rank": rank, "kinds": kinds, "count": count, "opens": opens, "limit": row["item_price"],
                    "cost": copper + count * total / m, "rep": count * row["rep"], "accept": usable[:m]}
    return best


def spread(deal, ladder, trials=4000, seed=0):
    """(10th, 90th percentile) copper of simulating a sealed_deal; None where the sealed writs ran out."""
    rng, results = random.Random(seed), []
    units = [p for p, q in ladder for _ in range(q)]
    prices = [r["item_price"] for r in deal["accept"]]
    for _ in range(trials):
        cost, done = 0, set()
        for unit_price in units:
            if len(done) == deal["count"]:
                break
            cost += unit_price
            drawn = rng.randrange(deal["kinds"])
            if drawn < len(prices) and drawn not in done:
                done.add(drawn)
                cost += prices[drawn]
        results.append(cost if len(done) == deal["count"] else math.inf)
    results.sort()
    return tuple(None if c == math.inf else c for c in (results[trials // 10], results[trials * 9 // 10]))


def named_plans(rows, goal, skip=()):
    """best[n] = (copper, rows) for the cheapest named writs, one of each, paying at least n reputation, or None."""
    best = [(0, ())] + [None] * goal
    for row in rows:
        if row["cost"] is None or row["id"] in skip or not row["rep"]:
            continue
        for n in range(goal, 0, -1):
            before = best[max(0, n - row["rep"])]
            if before and (best[n] is None or before[0] + row["cost"] < best[n][0]):
                best[n] = (before[0] + row["cost"], before[1] + (row,))
    return best


def mix(rows, goal, kinds, sealed, skip=()):
    """(named only, cheapest with sealed writs of one rank) for a reputation goal, each None when out of reach.

    Each is {cost, rep, named: rows, deal: sealed_deal or None}. Writs bought by name are left out of what a
    sealed one may still be handed in as: each counts once a day.
    """
    named = named_plans(rows, goal, skip)

    def result(plan, deal=None):
        ready_rep = sum(r["rep"] for r in plan[1] if r["cost"] == 0)
        return {"cost": plan[0] + (deal["cost"] if deal else 0), "named": list(plan[1]), "deal": deal,
                "ready_rep": ready_rep, "remaining_after_ready": max(0, goal - ready_rep),
                "rep": sum(r["rep"] for r in plan[1]) + (deal["rep"] if deal else 0)}

    best = None
    for rank, ladder in sealed.items():
        rep = next((r["rep"] for r in rows if r["rank"] == rank and r["rep"]), None)
        if not rep:
            continue
        for count in range(1, math.ceil(goal / rep) + 1):
            plan = named[max(0, goal - count * rep)]
            deal = plan and sealed_deal(rows, rank, kinds[rank], ladder, count, set(skip) | {r["id"] for r in plan[1]})
            if deal and (best is None or plan[0] + deal["cost"] < best["cost"]):
                best = result(plan, deal)
    return (result(named[goal]) if named[goal] else None), best


def saved_rep(root):
    """Reputation per rank the addon learned from turn-ins (WaylaidHelperDB.rep), or {}."""
    for path in forever_dir(root).glob("WTF/Account/*/SavedVariables/WaylaidHelper.lua"):
        table = lua_table(path, "WaylaidHelperDB") or {}
        if isinstance(table.get("rep"), dict):
            return {k: int(v) for k, v in table["rep"].items()}
    return {}


def crafting(args, levels):
    """The crafter's known recipes priced as craft offers, plus offers from learnable unknown ones.

    {slug, at (Last-Modified), skills [(zhTW profession, skill, known)], offers, learnable}; learnable
    offers carry their recipe as "source" and leave out products a known recipe already makes."""
    slug = args.craft
    if not slug:
        from leveling_route import local_slug
        slug = local_slug(args.local)
    if not slug:
        sys.exit("--craft: no name-surname given and no main character slug in --local")
    professions, modified = cp.known_all(slug)
    lib = json.loads(cp.LIBRARY.read_text(encoding="utf-8"))
    known, candidates, skills = [], [], []
    for prof, pid in cp.PROFESSION_IDS.items():
        recipes = list(lib["professions"].get(prof, {}).get("recipes", {}).values())
        if pid not in professions or not recipes:
            continue
        ids, skill, _ = professions[pid]
        known += [r for r in recipes if r.get("battle_net_recipe_id") in ids]
        candidates += cp.learnable(recipes, ids, skill, cp.load_learn(prof))
        skills.append((cp.NAMES[prof], skill, sum(r.get("battle_net_recipe_id") in ids for r in recipes)))
    offers = cp.craft_offers(known, levels, lib["supplies"])
    by_name = {r["name"]: r for r in candidates}
    learnable = {}
    for product, offer in cp.craft_offers(candidates, levels, lib["supplies"], base=offers).items():
        if product not in offers:
            learnable[product] = {**offer, "source": by_name[offer["recipe"]]}
    return {"slug": slug, "at": modified, "skills": skills, "offers": offers, "learnable": learnable,
            "formulas": lib.get("formulas", {}), "items": lib.get("items", {})}


def main():
    if hasattr(sys.stdout, "reconfigure"):  # zhTW output; Windows consoles default to cp950
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", help="WoW install root holding _forever_ (default: 安裝根目錄 in ~/.config/wow-forever/local.md, else the platform default)")
    parser.add_argument("--api", action="store_true", help="price from one live official snapshot instead of Auctionator")
    parser.add_argument("--scan", action="store_true", help="combine available Horde scan ladders, including the helper reputation tab")
    parser.add_argument("--character", help="scan character directory (name-surname) in the PvP realm")
    parser.add_argument("--owned", action="store_true", help="count every character's writs and wanted items (Syndicator)")
    parser.add_argument("--max", type=float, help="only writs at or under this many gold per 100 reputation")
    parser.add_argument("--zone", nargs="+", default=[], help="only writs handed in at zones containing these words")
    parser.add_argument("--rank", choices=sorted(REP), help="only this rank")
    parser.add_argument("--goal", type=int, default=0, help="reputation still needed: cheapest named writs, and with sealed ones")
    parser.add_argument("--done", nargs="+", default=[], help="writs handed in today (id, or words of the writ's name)")
    parser.add_argument("--craft", nargs="?", const="", metavar="NAME-SURNAME",
                        help="compare making the items with this crafter's known recipes (default: main character in --local)")
    parser.add_argument("--craft-margin", type=float, default=MARGIN / 10000,
                        help="gold making must save over buying before the ranking uses it (default 1: the trip costs time)")
    parser.add_argument("--local", default="~/.config/wow-forever/local.md", help="local notes holding the main character's slug")
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "wowamobi-cache")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    args.root = ac.ap.resolve_wow_root(args.root)

    writs = parse_writs(addon_data(args.root).read_text(encoding="utf-8"), saved_rep(args.root))
    levels, stamp, source = {}, 0, ""
    if args.api:
        try:
            levels, modified = ac.live_levels()
            stamp = email.utils.parsedate_to_datetime(modified).timestamp() if modified else 0
            source = f"部落 API {local_time(stamp)}"
        except (SystemExit, OSError, ValueError) as error:
            if not args.scan:
                raise
            source = f"部落 API 未取得（{error}）"
    if args.scan:
        levels, _, reports, _ = scan_prices(args.root, "rep", levels, stamp, character=args.character)
        if not levels:
            sys.exit("沒有可估價的部落掛單；請確認掃描已存檔，或加 --api")
        source = "、".join(filter(None, [source, *reports]))
    elif not args.api:
        scan = auctionator_levels(args.root)
        if not scan:
            sys.exit("Auctionator.lua not found; run a full scan and /reload, or use --api")
        when, levels = scan
        source = f"Auctionator 完整掃描 {local_time(when)}（只有最低價）"
    bound_items = {w["item"] for w in writs if w["bop"]}
    owned = owned_items(args.root, args.character, bound_items) if args.owned else {}
    if args.owned:
        source += f"，Syndicator 庫存 {local_time(inventory_time(args.root))}"
    crafter = crafting(args, levels) if args.craft is not None else None
    margin = round(args.craft_margin * 10000)
    rows = price(writs, levels, owned, crafter and crafter["offers"], margin)
    meta = ac.load_market(args.cache, 6).get("meta", {})
    name = lambda i: (meta.get(str(i)) or [None])[0]
    title = lambda r: (name(r["id"]) or r["name"]).replace("工匠令狀：", "")
    for word in args.done:
        if not any(word == str(r["id"]) or word in title(r) for r in rows):
            sys.exit(f"--done: no writ matches {word}")
    rows = [r for r in rows if not any(word == str(r["id"]) or word in title(r) for word in args.done)]
    totals = daily(rows)
    if args.rank:
        rows = [r for r in rows if r["rank"] == args.rank]
    if args.zone:
        rows = [r for r in rows if r["zone"] and any(z in r["zone"] for z in args.zone)]
    kinds = {rank: sum(w["rank"] == rank for w in writs) for rank in REP}
    ladders = {rank: levels[i] for i, rank in SEALED.items() if kinds.get(rank) and levels.get(i)}
    deals = {rank: sealed_deal(rows, rank, kinds[rank], ladder) for rank, ladder in ladders.items()}
    plain, mixed = mix(rows, args.goal, kinds, ladders) if args.goal > 0 else (None, None)
    mixed_spread = spread(mixed["deal"], ladders[mixed["deal"]["rank"]]) if mixed else None
    if args.max is not None:
        rows = [r for r in rows if r["per100"] is not None and r["per100"] <= args.max * 10000]

    sealed = {rank: (levels[i][0][0], sum(q for _, q in levels[i])) for i, rank in SEALED.items() if levels.get(i)}
    # The plan worth making the items for: the goal's (sealed draws are left out), else every writ shown.
    chosen = mixed if mixed and (not plain or mixed["cost"] < plain["cost"]) else plain
    to_make = craft_list(chosen["named"] if args.goal > 0 and chosen else rows) if crafter else None
    hints = learn_hints(rows, crafter["learnable"], levels, crafter["formulas"]) if crafter else []
    item_name = lambda i: name(i) or (crafter and crafter["items"].get(str(i))) or f"物品 {i}"

    if args.json:
        for r in rows:
            r["writ_name"], r["item_name"] = name(r["id"]), name(r["item"])
        extra = {}
        if crafter:
            extra = {"crafter": {k: crafter[k] for k in ("slug", "at", "skills")}, "craftMargin": margin,
                     "craftList": {"writs": [r["id"] for r, _ in to_make[0]], "gap": to_make[2],
                                   "reagents": {str(i): {**e, "owned": owned.get(i, 0)} for i, e in to_make[1].items()}},
                     "learnHints": [{"writ": h["row"]["id"], "recipe": h["offer"]["recipe"], "price": h["price"],
                                     "saving": h["saving"], "learn": h["learn"], "where": h["where"], "days": h["days"]}
                                    for h in hints]}
        print(json.dumps({"source": source, "sealed": sealed, "sealed_deals": deals, "daily": totals, "writs": rows,
                          "goal": {"named": plain, "mixed": mixed, "sealed_p10_p90": mixed_spread} if args.goal > 0 else None,
                          **extra}, ensure_ascii=False, indent=1))
        return

    print(f"價格：{source}")
    if crafter:
        when = (local_time(email.utils.parsedate_to_datetime(crafter["at"]).timestamp()) if crafter["at"] else "時間不明")
        counts = {m: sum(r["method"] == m for r in rows) for m in ("craft", "craft_only")}
        close = sum(r["method"] == "buy" and (r["gap"] or 0) > 0 for r in rows)
        print(f"自製：{crafter['slug']} " + "、".join(f"{p} {s}（已學 {k}）" for p, s, k in crafter["skills"])
              + f"（API {when}）；令狀物品自己做省 {args.craft_margin:g}g 以上 {counts['craft']} 種、只能自製 "
              f"{counts['craft_only']} 種、省不到 {args.craft_margin:g}g 照買 {close} 種。材料照市價，錠用買的")
    if sealed:
        print("密封的令狀（打開隨機變成同階級一種）：" + "、".join(
            f"{RANK.get(rank, rank)} {gold(p)} 起（共 {u} 張，{REP.get(rank, '?')} 聲望）" for rank, (p, u) in sealed.items()))
    print("每天每種各交一份：" + "；".join(
        f"每 100 聲望 ≤{limit:g}g 有 {n} 份、{rep} 聲望、{gold(c)}" for limit, n, rep, c in totals))
    for rank, deal in deals.items():
        if deal:
            print(f"開密封{RANK[rank]}令狀（假設每種機率均等）：物品 ≤{gold(deal['limit'])} 才交（{deal['kinds']} 種收 "
                  f"{len(deal['accept'])} 種），平均開 {deal['opens']:.1f} 張、每份約 {gold(deal['cost'])}、"
                  f"每 100 聲望約 {gold(deal['cost'] * 100 / deal['rep'])}")

    def show(plan):
        ready = plan["ready_rep"]
        if ready:
            print(f"    已備齊 {ready} 聲望，交完按實際進度再補 {max(0, args.goal - ready)} 聲望（估計）")
        for r in sorted(plan["named"], key=lambda row: row["cost"]):
            how = "（自製）" if r["method"] != "buy" else ""
            print(f"    {title(r)} {r['rep']}  {gold(r['cost'])}{how}  @ {r['zone'] or '地點未知'}")

    if args.goal > 0:
        print(f"\n目標 {args.goal} 聲望（每種一天一份）")
        if plain:
            print(f"  只買具名令狀：{len(plain['named'])} 份、{plain['rep']} 聲望、{gold(plain['cost'])}")
            show(plain)
        else:
            print("  只買具名令狀：有價的不夠")
        if mixed and plain and mixed["cost"] >= plain["cost"]:
            print(f"  加開密封令狀：沒有比較便宜（平均約 {gold(mixed['cost'])}）")
        elif mixed:
            deal = mixed["deal"]
            base = mixed["cost"] - deal["cost"]
            low, high = (gold(base + c) if c is not None else "密封令狀賣完" for c in mixed_spread)
            print(f"  加開密封{RANK[deal['rank']]}令狀：{mixed['rep']} 聲望、平均約 {gold(mixed['cost'])}（八成在 {low}～{high}，沒算用不到的令狀賣回）")
            show(mixed)
            print(f"    密封令狀平均開 {deal['opens']:.1f} 張，交 {deal['count']} 份，物品 ≤{gold(deal['limit'])} 才交，抽到這些就留：")
            for r in deal["accept"]:
                print(f"      {title(r)}：{name(r['item']) or r['item']}{' ×%d' % r['count'] if r['count'] > 1 else ''} "
                      f"{'自有' if r['own_item'] else gold(r['item_price'])}  @ {r['zone'] or '地點未知'}")
    if to_make and to_make[0]:
        made, reagents, gap = to_make
        scope = "目標方案" if args.goal > 0 else "下列令狀"
        print(f"\n自製清單（{scope}裡採自製與只能自製的 {len(made)} 份，一次去鐵砧做完；比照買省 {gold(gap)}）：")
        for r, units in made:
            mats = "、".join(f"{item_name(m['id'])}×{m['qty']}" for m in r["craft"]["mats"])
            recipe = r["craft"]["recipe"]
            via = f"（配方：{recipe}）" if recipe != item_name(r["item"]) and not recipe.startswith("物品 ") else ""
            print(f"    {item_name(r['item'])} ×{units} ← {mats}{via}")
        parts = []
        for i, e in sorted(reagents.items(), key=lambda kv: -kv[1]["qty"]):
            notes = (["自製"] if e["made"] else []) + ([f"已有 {owned.get(i, 0)}"] if args.owned else [])
            parts.append(f"{item_name(i)}×{e['qty']}" + (f"（{'，'.join(notes)}）" if notes else ""))
        print("    材料合計：" + "、".join(parts))

    def item_text(r):
        if r["own_item"]:
            return "自有"
        if r["craft_price"] is None:
            text = "無掛單" if r["item_price"] is None else gold(r["item_price"])
            if r["buy_count"] and r["item_price"] is not None:
                text += f"（自有 {r['owned_count']}、買 {r['buy_count']}，最高單價 {gold(r['max_unit_price'])}）"
            return text
        made = f"做 {gold(r['craft_price'])}"
        part = r["buy_count"] - r["craft_count"]
        split_text = f"，其中 {part} 件買" if part and r["method"] != "buy" else ""
        if r["method"] == "craft_only":
            return f"沒貨／{made}（只能自製{split_text}）"
        verdict = "採自製" if r["method"] == "craft" else "照買"
        diff = f"省 {gold(r['gap'])}" if r["gap"] > 0 else f"做比買貴 {gold(-r['gap'])}"
        return f"買 {gold(r['buy_price'])}／{made}（{diff}，{verdict}{split_text}）"

    print()
    for r in rows:
        per = "缺價" if r["per100"] is None else f"{gold(r['per100'])}/100"
        writ = "自有" if r["own_writ"] else ("—" if r["writ_price"] is None else f"{gold(r['writ_price'])}（{r['writ_units']} 張）")
        count = f" ×{r['count']}" if r["count"] > 1 else ""
        print(f"{per:>12}  {RANK[r['rank']]} {r['rep']}  {name(r['id']) or r['name']}  令狀 {writ} ＋ "
              f"{name(r['item']) or r['item']}{count} {item_text(r)}  @ {r['zone'] or '地點未知'}")

    if hints:
        print("\n還沒學、學了會更便宜（不算進上面的排序）：")
        for h in hints:
            r, recipe = h["row"], h["offer"]["source"]
            label = recipe["name"] if not recipe["name"].startswith("物品 ") else item_name(r["item"])
            if h["learn"] is None:
                learn = h["where"]
            elif h["where"] == "訓練師":
                learn = "訓練師" + (f" {gold(h['learn'])}" if h["learn"] else "")
            else:
                learn = f"{h['where']} {gold(h['learn'])}"
            gate = GATED_VENDORS.get(h["where"].removeprefix("NPC "))
            if gate:
                learn += f"，{gate['note']}"
            now = "現在買不到" if h["saving"] is None else f"現在 {gold(r['item_price'])}，每份省 {gold(h['saving'])}"
            days = f"，約 {h['days']} 天回本" if h["days"] else ""
            writ = "令狀沒貨" if r["writ_price"] is None else f"令狀 {gold(r['writ_price'])}"
            print(f"    {label}（需 {recipe.get('learn')}，{learn}）：做 {gold(h['price'])}，"
                  f"{now}{days}｜{title(r)} {RANK[r['rank']]} {r['rep']}、{writ} @ {r['zone'] or '地點未知'}")


if __name__ == "__main__":
    main()
