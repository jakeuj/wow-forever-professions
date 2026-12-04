import datetime
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".agents/skills/wow-forever/scripts"))
from leveling_pricing import (DE_MATERIALS, HELD_WEIGHT, SHORT_PENALTY, Pricer, disenchant_value,  # noqa: E402
                              disenchant_yield, listed_in_scan, listed_on_market_page,
                              price_floor, smelt_producers)
from leveling_report import apply_holdings, route_file  # noqa: E402
from leveling_route import local_slug  # noqa: E402
from leveling_search import cash_cost, chance, prune_route, route_cash, value_route, walk  # noqa: E402


class SmeltTest(unittest.TestCase):
    def test_mining_skill_unlocks_smelting(self):
        names = {r["name"] for r in smelt_producers(201)}
        self.assertIn("熔煉鋼", names)
        self.assertIn("熔煉秘銀", names)
        self.assertNotIn("熔煉真銀", names)  # needs mining 230
        self.assertEqual(smelt_producers(None), [])
        steel = next(r for r in smelt_producers(201) if r["name"] == "熔煉鋼")
        self.assertEqual([i for i, _, _ in steel["mats"]], [3575, 3857])  # iron bar + coal, not ore


class ListedTest(unittest.TestCase):
    DAY = 2519  # days since 2020-01-01: 2026-11-24
    STARTED = datetime.datetime(2026, 11, 24, 10, 29).timestamp()

    def rec(self, price, days, count=1):
        return {"m": price, "h": {str(d): price for d in days}, "a": {str(days[-1]): count}}

    def test_prices_from_before_the_full_scan_are_not_listed(self):
        items = {"12697": self.rec(8300, [2513, self.DAY - 1]),   # sold out since yesterday
                 "12359": self.rec(1800, [self.DAY - 1, self.DAY], 568),
                 "7909": self.rec(1090, [self.DAY + 1], 47)}      # searched after the scan
        self.assertEqual(listed_in_scan(items, self.STARTED),
                         ({12359: (1800, 568), 7909: (1090, 47)}, 1))

    def test_scan_stays_usable_when_single_items_were_searched_later(self):
        items = {"12359": self.rec(1800, [self.DAY], 568), "7909": self.rec(1090, [self.DAY + 3], 47)}
        self.assertEqual(listed_in_scan(items, self.STARTED)[1], 0)

    def test_without_a_recorded_scan_the_newest_day_counts(self):
        items = {"1": self.rec(10, [self.DAY - 1]), "2": self.rec(20, [self.DAY])}
        self.assertEqual(listed_in_scan(items, None), ({2: (20, 1)}, 1))
        self.assertEqual(listed_in_scan({}, None), ({}, 0))

    def test_cheapest_listed_variant_wins_over_a_stale_one(self):
        items = {"5": self.rec(50, [self.DAY - 1]), "gr:5:1": self.rec(90, [self.DAY], 2)}
        self.assertEqual(listed_in_scan(items, self.STARTED)[0], {5: (90, 2)})

    def test_market_page_rows_left_over_from_earlier_days(self):
        data = {"fields": ["id", "price", "count", "day"], "latestDay": "2026-11-24",
                "items": [[1, 10, 3, "2026-11-24"], [2, 20, 3, "2026-11-23"], [3, 30, 0, "2026-11-24"],
                          [4, 40, None, "2026-11-24"]]}
        self.assertEqual(listed_on_market_page(data), {1: (10, 3), 4: (40, None)})


class DisenchantTest(unittest.TestCase):
    def test_armor_gives_mostly_dust_and_weapons_mostly_essence(self):
        armor = dict(disenchant_yield(2, 4, 46))   # green mail helm, ilvl 46
        weapon = dict(disenchant_yield(2, 2, 48))  # green sword, ilvl 48
        self.assertAlmostEqual(armor[11176], 0.75 * 1.5)   # dream dust 1-2 at 75%
        self.assertAlmostEqual(armor[11175], 0.20 * 1.5)   # greater nether essence
        self.assertAlmostEqual(weapon[11175], 0.75 * 1.5)
        self.assertAlmostEqual(weapon[11178], 0.05)        # large radiant shard

    def test_what_cannot_be_disenchanted(self):
        self.assertIsNone(disenchant_yield(2, 0, 43))   # spurs: not armor or weapon
        self.assertIsNone(disenchant_yield(1, 4, 40))   # white item
        self.assertEqual(disenchant_yield(3, 2, 42), [(11177, 1)])  # blue: one shard

    def test_spikes_fall_back_to_the_typical_price(self):
        today = {11175: 27700, 11176: 2300}
        self.assertEqual(price_floor(today, {11175: 8800, 11176: 2500}), {11175: 8800})  # only the spike moves
        self.assertEqual(price_floor(today, {}), {})
        self.assertIn(11175, DE_MATERIALS)

    def test_value_at_prices(self):
        meta = ["秘銀罩帽", 2, 4, "鎖甲・頭部", 41, 46]
        prices = {11176: 2300, 11175: 27700, 11178: 18000}
        self.assertEqual(round(disenchant_value(meta, prices)), round(1.125 * 2300 + 0.3 * 27700 + 0.05 * 18000))
        self.assertIsNone(disenchant_value(["秘銀馬刺", 2, 0, "永久", 0, 43], prices))


class LocalSlugTest(unittest.TestCase):
    def test_reads_the_main_character_slug(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "local.md"
            path.write_text("## 角色\n\n- API 角色 slug：`名字-姓氏`（說明）\n", encoding="utf-8")
            self.assertEqual(local_slug(path), "名字-姓氏")
            self.assertIsNone(local_slug(Path(tmp) / "missing.md"))


class HoldingsTest(unittest.TestCase):
    def phase(self):
        # steel bars from iron bars + coal, iron bars from ore; grinding stones from 4 solid stones
        return {"materials": [
            {"id": 2772, "qty": 100, "subtotal": 100 * 230},   # iron ore
            {"id": 3857, "qty": 100, "subtotal": 100 * 500},   # coal
            {"id": 7912, "qty": 40, "subtotal": 40 * 200},     # solid stone
        ], "made": [
            {"id": 3575, "qty": 100, "how": "自製（熔煉鐵）"},
            {"id": 3859, "qty": 100, "how": "自製（熔煉鋼）"},
            {"id": 7966, "qty": 10, "how": "自製（堅固的砂輪）"},
        ]}

    MADE = {3575: [(2772, 1)], 3859: [(3575, 1), (3857, 1)], 7966: [(7912, 4)]}

    def test_held_intermediates_cover_their_inputs(self):
        ph = self.phase()
        holdings = {3859: {"count": 5, "where": []}, 7966: {"count": 2, "where": []},
                    2772: {"count": 60, "where": []}, 7912: {"count": 10, "where": []}}
        apply_holdings([ph], holdings, self.MADE)
        ore, coal, stone = ph["materials"]
        self.assertEqual((ore["covered"], ore["have"], ore["buy"]), (5, 60, 35))  # 5 steel bars cover 5 ore
        self.assertEqual((coal["covered"], coal["have"], coal["buy"]), (5, 0, 95))
        self.assertEqual((stone["covered"], stone["have"], stone["buy"]), (8, 10, 22))  # 2 stones cover 8
        self.assertEqual(ph["cash"], 35 * 230 + 95 * 500 + 22 * 200)

    def test_holdings_carry_over_to_the_next_phase(self):
        first, second = self.phase(), self.phase()
        apply_holdings([first, second], {2772: {"count": 150, "where": []}}, self.MADE)
        self.assertEqual(first["materials"][0]["have"], 100)
        self.assertEqual(second["materials"][0]["have"], 50)


class HeldReagentTest(unittest.TestCase):
    @staticmethod
    def smelt_pricer(listed):
        pricer = Pricer.__new__(Pricer)
        pricer.held_weight = HELD_WEIGHT
        pricer.producers = {3860: [{"name": "熔煉秘銀", "item_id": 3860, "qty": 1, "orange": 0,
                                    "mats": [(3858, "秘銀礦石", 1)]}]}
        pricer.sources = lambda item_id, plan=False: listed.get(item_id, [])
        return pricer

    @staticmethod
    def taken(parts, item_id, kind):
        return sum(q for i, _, k, q, _, _ in parts if i == item_id and k == kind)

    def test_smelts_what_held_ore_allows_and_buys_the_rest(self):
        # 2026-11-28: mithril ore sold out, 209 held; 239 bars needed used to crash in --goal cash.
        pricer = self.smelt_pricer({3860: [(1400, 1362, "部落拍賣場", "ah")]})
        cost, parts = pricer.quote(3860, 239, 255, {("held", 3858): 209})
        self.assertEqual((self.taken(parts, 3860, "made"), self.taken(parts, 3860, "ah")), (209, 30))
        self.assertEqual(cost, 30 * 1400)

    def test_uses_held_bars_before_smelting(self):
        # 2026-11-29: 11 thorium bars and 313 ore held for 324 bars; the route smelted 324 and bought
        # 11 ore, because smelting held ore (cheaper per unit) came before the held bars.
        pricer = self.smelt_pricer({3860: [(1400, 1362, "部落拍賣場", "ah")], 3858: [(1000, 500, "部落拍賣場", "ah")]})
        _, parts = pricer.quote(3860, 15, 255, {("held", 3860): 5, ("held", 3858): 10})
        self.assertEqual(self.taken(parts, 3860, "held"), 5)
        self.assertEqual((self.taken(parts, 3860, "made"), self.taken(parts, 3858, "held")), (10, 10))
        self.assertEqual(self.taken(parts, 3858, "ah") + self.taken(parts, 3860, "ah"), 0)


class MinChanceTest(unittest.TestCase):
    def test_skips_recipes_below_the_minimum_chance(self):
        # cheap is green from skill 10 (yellow 0, grey 20: 50% at 10); dear stays orange (100%).
        cheap = {"name": "cheap", "orange": 0, "yellow": 0, "grey": 20, "sell": 0}
        dear = {"name": "dear", "orange": 0, "yellow": 30, "grey": 40, "sell": 0}

        class FlatPricer:
            def quote_recipe(self, r, crafts, skill, stock):
                return (crafts * (1 if r is cheap else 3), [])

        pricer = FlatPricer()
        names = lambda steps: [st["recipe"]["name"] for st in steps]
        self.assertEqual(names(walk(pricer, 10, 12, {}, [cheap, dear])), ["cheap", "cheap"])  # 2 / 0.5 < 3
        self.assertEqual(names(walk(pricer, 10, 12, {}, [cheap, dear], min_chance=0.6)), ["dear", "dear"])
        self.assertIsNone(walk(pricer, 10, 12, {}, [cheap], min_chance=0.6))


class CashRouteTest(unittest.TestCase):
    def test_tally_counts_gold_held_materials_and_fees_once(self):
        x = {"name": "X", "acquire": 5000, "sell": 600, "recover": "分解"}
        y = {"name": "Y", "acquire": 0, "sell": 300, "recover": "賣店"}
        x_parts = [(1, "已有", "held", 3, 0, 0), (2, "部落拍賣場", "ah", 4, 100, 1), (3, "自製", "made", 2, 0, 0)]
        steps = [{"recipe": x, "chance": 0.5, "parts": x_parts}, {"recipe": x, "chance": 0.5, "parts": x_parts},
                 {"recipe": y, "chance": 1, "parts": [(4, "NPC", "npc", 2, 50, 0)]}]
        t = route_cash(steps, {1: 200}.get)
        self.assertEqual(t["held"], 2 * 3 * 200)
        self.assertEqual(t["spent"], 2 * 4 * 100 + 2 * 50)
        self.assertEqual(t["short_extra"], 2 * 1 * 100 * (SHORT_PENALTY - 1))
        self.assertEqual(t["fees"], 5000)  # the plan is bought once, however many steps use it
        self.assertEqual(t["back"], 2 * 600 / 0.5 + 300)
        self.assertEqual(t["gold_back"], 300)  # disenchanted products are not gold
        self.assertAlmostEqual(cash_cost(t), 900 + 5000 + 400 - 300 + HELD_WEIGHT * 1200)

    def test_dropping_a_recipe_that_burns_held_bars_early(self):
        # 2 held bars (weighing 1 each; buying one costs 10). A works at every point with a bar,
        # B only at points 2-3 with a bar, C at points 0-1 for 3 gold and no bar. Walking point by
        # point spends both bars on A, then buys bars for 2-3.
        a = {"name": "A", "points": range(4), "bars": 1, "gold": 0}
        b = {"name": "B", "points": (2, 3), "bars": 1, "gold": 0}
        c = {"name": "C", "points": (0, 1), "bars": 0, "gold": 3}

        def walk(candidates):
            held, steps = 2, []
            for s in range(4):
                best = None
                for r in candidates:
                    if s in r["points"]:
                        use = min(held, r["bars"])
                        score = r["gold"] + use + (r["bars"] - use) * 10
                        if best is None or score < best[0]:
                            best = (score, r, use)
                if best is None:
                    return None
                held -= best[2]
                steps.append({"recipe": best[1], "spent": best[1]["gold"] + (best[1]["bars"] - best[2]) * 10,
                              "held": best[2]})
            return steps

        cost = lambda steps: sum(st["spent"] + st["held"] for st in steps)
        self.assertEqual(cost(walk([a, b, c])), 22)
        best, steps, dropped = prune_route([a, b, c], walk, cost)
        self.assertEqual((best, dropped), (8, ["A"]))
        self.assertEqual([st["recipe"]["name"] for st in steps], ["C", "C", "B", "B"])
        self.assertIsNone(prune_route([b], walk, cost))  # nothing covers points 0-1


class ValueRouteTest(unittest.TestCase):
    def test_chance_falls_from_yellow_to_grey(self):
        r = {"orange": 200, "yellow": 210, "grey": 230}
        self.assertEqual(chance(r, 199), 0)  # not learnable yet
        self.assertEqual(chance(r, 205), 1)
        self.assertEqual(chance(r, 220), 0.5)
        self.assertEqual(chance(r, 230), 0)
        self.assertEqual(chance(dict(r, orange=None), 205), 0)  # learn skill unknown

    def test_plans_that_do_not_pay_for_themselves_are_dropped(self):
        # Two skill points. Trainer recipe T scores 10 a point; plan P scores 1 at both but costs 50
        # and saves only 13; plan Q only covers point 1, scores 5 and costs 2, saving 5.
        t = {"name": "T", "acquire": 0, "scores": (10, 10)}
        p = {"name": "P", "acquire": 50, "scores": (1, 1)}
        q = {"name": "Q", "acquire": 2, "scores": (None, 5)}

        def run(candidates):
            steps = []
            for s in range(2):
                options = [(r["scores"][s], r) for r in candidates if r["scores"][s] is not None]
                if not options:
                    return None
                score, r = min(options, key=lambda o: o[0])
                steps.append({"skill": s, "score": score, "recipe": r})
            return steps

        steps = value_route([t, p, q], run)
        self.assertEqual([st["recipe"]["name"] for st in steps], ["T", "Q"])
        self.assertIsNone(value_route([q], run))  # nothing covers point 0

    @staticmethod
    def walk_scores(points):
        """run(candidates) over recipes with per-point "scores" (None where it cannot craft)."""
        def run(candidates):
            steps = []
            for s in range(points):
                options = [(r["scores"][s], r) for r in candidates if r["scores"][s] is not None]
                if not options:
                    return None
                score, r = min(options, key=lambda o: o[0])
                steps.append({"skill": s, "score": score, "recipe": r})
            return steps
        return run

    def test_dropping_a_plan_counts_the_plan_bought_instead(self):
        # 2026-12-04 cooking 225→300: plan Y (fish only) scores 1 a point and costs 10; plan G
        # (fish + spice) scores 3 and costs 9. Y saves 8 of materials, less than its price, but
        # dropping it buys G: 4 + 10 = 14 against 12 + 9 = 21, so Y stays.
        y = {"name": "Y", "acquire": 10, "scores": (1, 1, 1, 1)}
        g = {"name": "G", "acquire": 9, "scores": (3, 3, 3, 3)}
        steps = value_route([y, g], self.walk_scores(4))
        self.assertEqual({st["recipe"]["name"] for st in steps}, {"Y"})

    def test_a_plan_is_dropped_when_paid_plans_cover_its_points(self):
        # W (1) covers points 0-3 at 2; C (3) covers 1-2 at 1; X (5) covers 2 at 1.5.
        # The walk takes W C C W: 6 + 4 = 10. Without C it picks up X for point 2,
        # 7.5 + 6 = 13.5, so C looks worth keeping; with W alone it is 8 + 1 = 9.
        w = {"name": "W", "acquire": 1, "scores": (2, 2, 2, 2)}
        c = {"name": "C", "acquire": 3, "scores": (None, 1, 1, None)}
        x = {"name": "X", "acquire": 5, "scores": (None, None, 1.5, None)}
        steps = value_route([w, c, x], self.walk_scores(4))
        self.assertEqual({st["recipe"]["name"] for st in steps}, {"W"})


class RouteFileTest(unittest.TestCase):
    def result(self):
        mat = lambda name, qty, unit, frm, **kw: {"name": name, "qty": qty, "ah_unit": unit if frm[0] == "部落拍賣場" else None,
                                                  "unit": unit, "from": frm, **kw}
        return {"profession": "blacksmithing", "from": 225, "to": 300, "products": "disenchant",
                "prices": "部落官方即時快照（11/23 16:26）", "notes": ["過 225 要先學下一階，需要角色 35 級（目前 34 級）"],
                "segments": [
                    {"recipe": "巨型黑色錘", "plan": None, "plan_price": 0, "learn": "訓練師（未學）"},
                    {"recipe": "秘銀符文戰錘", "plan": "設計圖：秘銀符文戰錘", "plan_price": 23800, "learn": "部落拍賣場"},
                    {"recipe": "巨型黑色錘", "plan": None, "plan_price": 0, "learn": "訓練師（未學）"}],
                "phases": [{"materials": [
                    mat("秘銀礦石", 618, 1025, ["部落拍賣場"], covered=83, have=0),
                    mat("暗影石", 40, 255, ["部落拍賣場"], covered=0, have=13),
                    mat("煤塊", 20, 500, ["NPC 蘇瑞（奧格瑪）"])],
                    "made": [
                        {"name": "秘銀錠", "qty": 619, "have": 83, "inputs": [[3858, "秘銀礦石", 1.0]]},
                        {"name": "緻密砂輪", "qty": 45, "have": 0, "inputs": [[12365, "厚重的石頭", 4.0]]}]}]}

    def test_route_file_for_the_brief(self):
        route = route_file(self.result(), "2026-11-23", "11/23 16:55")
        self.assertEqual(route["name"], "鍛造路線（225→300：巨型黑色錘→秘銀符文戰錘）")
        self.assertEqual(route["list"], "我的路線-鍛造300")
        buy = {r["item"]: r for r in route["buy"]}
        self.assertEqual(buy["秘銀礦石"], {"item": "秘銀礦石", "qty": 535, "planned": 1025})  # held bars cover 83 ore
        self.assertEqual(buy["暗影石"]["qty"], 40)  # the brief takes off the 13 in the bags itself
        self.assertEqual(buy["煤塊"], {"item": "煤塊", "qty": 20, "vendor": 500})
        self.assertEqual(buy["設計圖：秘銀符文戰錘"], {"item": "設計圖：秘銀符文戰錘", "qty": 1, "planned": 23800})
        self.assertEqual(route["make"], [{"product": "秘銀錠", "qty": 536, "inputs": {"秘銀礦石": 1.0}},
                                         {"product": "緻密砂輪", "qty": 45, "inputs": {"厚重的石頭": 4.0}}])
        self.assertEqual(route["hold"], [{"item": "秘銀錠", "count": 83, "use": 83}])
        self.assertEqual(route["ore"], [["秘銀礦石", "秘銀錠"]])
        self.assertIn("背包 11/23 16:55", route["source"])
        self.assertIn("35 級", route["source"])


class OptionsTest(unittest.TestCase):
    def test_cash_goal_needs_the_bags(self):
        import leveling_route
        from contextlib import redirect_stderr
        from io import StringIO
        from unittest import mock
        argv = ["leveling_route.py", "--from", "200", "--to", "225", "--goal", "cash"]
        with mock.patch.object(sys, "argv", argv), redirect_stderr(StringIO()) as err, self.assertRaises(SystemExit):
            leveling_route.main()
        self.assertIn("--goal cash needs --bags", err.getvalue())

    def test_me_plans_to_300_and_a_character_to_its_cap(self):
        import leveling_route
        from unittest import mock
        state = {"level": 34, "skills": {164: (200, 225), 186: (201, 300)}, "learned": set(), "fees": {},
                 "modified": None}
        with mock.patch.object(leveling_route, "character_state", return_value=state):
            with tempfile.TemporaryDirectory() as tmp:
                local = Path(tmp) / "local.md"
                local.write_text("- API 角色 slug：`名字-姓氏`\n", encoding="utf-8")
                me = ["--me", "--local", str(local), "--route", str(Path(tmp) / "route.json")]
                args, _ = leveling_route.resolve_options(me)
                self.assertEqual((args.start, args.end, args.mining), (200, 300, 201))
                self.assertEqual(leveling_route.resolve_options(me + ["--to", "225"])[0].end, 225)
                args, _ = leveling_route.resolve_options(["--character", "名字-姓氏"])
                self.assertEqual((args.start, args.end), (200, 225))


class LearnableTest(unittest.TestCase):
    """Amobi marks every trainer recipe 「訓練師 待確認」; the recipe library decides which are taught."""

    PAGE = "".join(
        f'<li class="pf-r" data-learn="trainer"><p class="hd"><a class="nm q2" href="/items/{item}">{name}</a>'
        f'<span class="pf-sk" title="技能點數：變黃 {y}、變綠 {y + 10}、變灰 {y + 20}"></span></p>'
        '<p class="ln"><span class="k">學習</span><span class="v"><span class="lm trainer">訓練師</span>'
        '<small>待確認</small></span></p></li>'
        for item, name, y in ((12644, "緻密砂輪", 230), (7945, "巨型黑色錘", 230), (7936, "華麗秘銀戰靴", 240),
                              (12764, "瑟銀巨劍", 260)))
    LIBRARY = {
        "16639": {"name": "緻密砂輪", "product": 12644, "offers": [{"item": 0, "fee": 10000, "skill": 225, "level": 0}]},
        "10001": {"name": "物品 7945", "product": 7945, "offers": [{"item": 0, "fee": 15000, "skill": 205, "level": 0}]},
        "9979": {"name": "華麗秘銀戰靴", "product": 7936, "offers": []},
        "16960": {"name": "瑟銀巨劍", "product": 12764, "offers": []},
        "16969": {"name": "華麗瑟銀手斧", "product": 12775,
                  "offers": [{"item": 12819, "fee": 0, "skill": 255, "level": 0}]},
    }

    def load(self, unconfirmed=False, learned=(), library=LIBRARY):
        import argparse
        import json
        import leveling_route
        with tempfile.TemporaryDirectory() as tmp:
            learn = Path(tmp) / "learn.json"
            learn.write_text(json.dumps({"recipes": [
                {"name": "緻密砂輪", "skill": 225}, {"name": "華麗秘銀戰靴", "skill": 225},
                {"name": "瑟銀巨劍", "skill": 245, "unobtainable": "2026-11-27 實測學不到"}]}), encoding="utf-8")
            args = argparse.Namespace(profession="blacksmithing", learn_skills=learn, faction="部落",
                                      exclude_formula=[], unconfirmed=unconfirmed)
            taught = leveling_route.trainer_taught(library)
            recipes = leveling_route.load_recipes(args, lambda url, name: self.PAGE, learned, taught)
        return {r["name"]: r for r in recipes}

    def test_only_recipes_the_library_has_a_trainer_for_are_learnable(self):
        import leveling_route
        # A plan is not a trainer; placeholder names still match by product.
        self.assertEqual(leveling_route.trainer_taught(self.LIBRARY), {12644, "緻密砂輪", 7945, "物品 7945"})
        self.assertIsNone(leveling_route.trainer_taught(None))
        r = self.load()
        self.assertFalse(r["緻密砂輪"]["blocked"] or r["巨型黑色錘"]["blocked"])
        self.assertTrue(r["華麗秘銀戰靴"]["blocked"] and r["華麗秘銀戰靴"]["unconfirmed"])
        self.assertTrue(r["瑟銀巨劍"]["blocked"])

    def test_unconfirmed_adds_them_back_but_not_the_unobtainable(self):
        r = self.load(unconfirmed=True)
        self.assertFalse(r["華麗秘銀戰靴"]["blocked"])
        self.assertTrue(r["華麗秘銀戰靴"]["unconfirmed"])  # labelled 訓練師（待確認）
        self.assertTrue(r["瑟銀巨劍"]["blocked"])

    def test_learned_recipes_and_a_missing_library_block_nothing_unsure(self):
        for learned in ({"華麗秘銀戰靴"}, {7936}):  # by name, or by product for a placeholder name
            r = self.load(learned=learned)
            self.assertFalse(r["華麗秘銀戰靴"]["blocked"] or r["華麗秘銀戰靴"]["unconfirmed"])
        r = self.load(library=None)
        self.assertFalse(r["華麗秘銀戰靴"]["blocked"])
        self.assertTrue(r["瑟銀巨劍"]["blocked"])  # the learn-skill flag still holds

    def test_notes_name_what_was_left_out(self):
        import leveling_route
        notes = leveling_route.skipped_notes(list(self.load().values()), 225, 300, False)
        self.assertIn("瑟銀巨劍學不到：2026-11-27 實測學不到", notes[0])
        self.assertIn("華麗秘銀戰靴", notes[1])
        self.assertEqual(leveling_route.skipped_notes(list(self.load().values()), 280, 300, False), [])  # all grey

    def test_plan_vendors_keep_their_name(self):
        from leveling_pricing import Pricer
        pricer = Pricer(lambda url, name: "", {}, [])
        pricer.pages[6044] = {"vendors": [{"zone": "荊棘谷", "npc": "賈琪爾·鐵蹄", "limited": False,
                                           "unit_price": 3000}], "faction_seen": {}, "faction_min": {}}
        self.assertEqual(pricer.sources(6044, plan=True)[0][2], "NPC 賈琪爾·鐵蹄（荊棘谷）")
        self.assertIn("主城商人多半也有", pricer.sources(6044)[0][2])  # reagents keep the hint

    def test_plan_vendors_of_the_other_faction_are_skipped(self):
        from leveling_pricing import Pricer
        factions = {"肯多爾·卡邦卡": "A", "林迪·拉波尼": "A", "凱爾希·楊斯": "N", "維克塔": "H"}
        pricer = Pricer(lambda url, name: "", {}, [], vendor_factions=factions)
        vendor = lambda npc, zone: {"zone": zone, "npc": npc, "limited": False, "unit_price": 2200}
        pricer.pages[3683] = {"vendors": [vendor("肯多爾·卡邦卡", "暴風城")], "faction_seen": {}, "faction_min": {}}
        pricer.pages[17062] = {"vendors": [vendor("林迪·拉波尼", "希爾斯布萊德丘陵"), vendor("凱爾希·楊斯", "荊棘谷"),
                                           vendor("維克塔", "梣谷")], "faction_seen": {}, "faction_min": {}}
        self.assertEqual(pricer.sources(3683, plan=True), [])  # 食譜：蜘蛛蛋糕 is Stormwind only
        self.assertEqual(pricer.foreign_plans[3683], ["肯多爾·卡邦卡"])
        labels = [o[2] for o in pricer.sources(17062, plan=True)]
        self.assertEqual(labels, ["NPC 維克塔（梣谷）", "NPC 凱爾希·楊斯（荊棘谷）"])  # own faction, then neutral
        self.assertEqual(len(pricer.sources(3683)), 1)  # reagent vendors are not filtered
        alliance = Pricer(lambda url, name: "", {}, [], faction="聯盟", vendor_factions=factions)
        alliance.pages[3683] = pricer.pages[3683]
        self.assertEqual(len(alliance.sources(3683, plan=True)), 1)

    def test_vendor_factions_read_the_addon_tables(self):
        from vendor_factions import vendor_factions
        entities = """
    npcs = {
      [340] = {
        faction = "A",
        roles = { vendor = true },
      },
      [3333] = {
        classification = 1,
        faction = "H",
        roles = { vendor = true },
      },
      [3334] = {
        faction = "N",
        roles = { vendor = true },
      },
      [3335] = {
        faction = "H",
        roles = { drop = true },
      },
    },
    objects = {
"""
        locale = """
  npc = {
    [340] = "肯多爾·卡邦卡",
    [3333] = "旅店老闆",
    [3334] = "旅店老闆",
    [3335] = "怪物",
  },
  npc_classification = { [0] = "普通" },
  npc_tag = {
    [340] = "烹飪供應商",
  },
"""
        self.assertEqual(vendor_factions(entities, locale), {"旅店老闆": "HN", "肯多爾·卡邦卡": "A"})

    def test_gated_ghost_vendor_skips_low_level_and_annotates_high_level(self):
        import leveling_route
        from leveling_pricing import Pricer
        from leveling_search import candidate_pool

        magnus = {"vendors": [{"zone": "西瘟疫之地", "npc": "瑪格努斯·霜鳴", "limited": False,
                               "unit_price": 10000}], "faction_seen": {}, "faction_min": {}}
        recipe = {"name": "黑檀剃刃", "item_id": 7947, "qty": 1, "learn": "recipe", "recipe_id": 8030,
                  "recipe": "設計圖：黑檀剃刃", "orange": 230, "yellow": 255, "green": 267, "grey": 280,
                  "mats": [(3860, "秘銀錠", 1)], "blocked": False}

        # Unknown level or 55+: keep vendor option, but annotate Spectral Essence / BoP gate.
        for lv in (None, 55):
            pricer = Pricer(lambda url, name: "", {3860: (1000, 100)}, [recipe], level=lv)
            pricer.pages[8030] = magnus
            pricer.pages[7947] = {"vendors": [], "faction_seen": {}, "faction_min": {}, "sell": 0}
            label = pricer.sources(8030, plan=True)[0][2]
            self.assertIn("瑪格努斯·霜鳴", label)
            self.assertIn("鬼魂精華", label)
            self.assertIn("拾取綁定", label)

        # Level 37 (< 55): skip Magnus Frostwake and do not put the BoP plan in missing_plans.
        low = Pricer(lambda url, name: "", {3860: (1000, 100)}, [recipe], level=37)
        low.pages[8030] = magnus
        low.pages[7947] = {"vendors": [], "faction_seen": {}, "faction_min": {}, "sell": 0}
        pool, missing = candidate_pool([dict(recipe)], low, 225, 300, {3860: 100})
        self.assertEqual(pool, [])
        self.assertEqual(missing, [])
        notes = leveling_route.gated_vendor_notes([recipe], pool, low, 37)
        self.assertEqual(len(notes), 1)
        self.assertIn("瑪格努斯·霜鳴", notes[0])
        self.assertIn("黑檀剃刃", notes[0])
        self.assertIn("鬼魂精華", notes[0])
        self.assertIn("目前 37 級", notes[0])

        # Already learned on a sub-55 character: still usable.
        learned_pool, _ = candidate_pool([dict(recipe)], low, 225, 300, {3860: 100},
                                         state={"learned": {"黑檀剃刃"}, "fees": {}})
        self.assertEqual([r["name"] for r in learned_pool], ["黑檀剃刃"])


if __name__ == "__main__":
    unittest.main()
