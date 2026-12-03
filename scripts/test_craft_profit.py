import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
from craft_profit import (craft_offers, ladder, learn_cost, learnable, price_recipe, rank,  # noqa: E402
                          reagent_cost, window)


class ReagentTest(unittest.TestCase):
    def test_ladder_walks_up_and_stops_at_the_cap(self):
        self.assertEqual(ladder([(100, 2), (300, 5)], 4), (800, 4))
        self.assertEqual(ladder([(100, 2), (300, 5)], 4, cap=300), (200, 2))
        self.assertEqual(ladder(None, 3), (0, 0))

    def test_npc_takes_over_once_cheaper_and_covers_a_dry_house(self):
        # Two listings under the NPC's 1.5c a unit, the rest from the NPC (pack of 2 for 3c).
        self.assertEqual(reagent_cost(4, [(1, 2), (5, 10)], (3, 2, "商人")), (2 + 2 * 1.5, "AH+NPC"))
        self.assertEqual(reagent_cost(2, None, (90, 1, "商人")), (180, "NPC"))
        self.assertEqual(reagent_cost(2, [(10, 1)]), (None, "無貨"))


class WindowTest(unittest.TestCase):
    def test_each_hour_keeps_the_price_in_force_and_skips_sold_out(self):
        series = [[5, 100], [8, None], [10, 200]]
        # Hours 7..11: 100, None, None, 200, 200.
        self.assertEqual(window(series, 6, 11), [100, 200, 200])
        self.assertEqual(window(series, 1, 3), [])


class PriceTest(unittest.TestCase):
    RECIPE = {"name": "盔", "product": 9, "output": 1, "learn": 255, "reagents": [[1, 2], [2, 1]]}
    LEVELS = {1: [(1000, 10)], 2: [(500, 3)], 9: [(5000, 1)]}

    def test_profit_takes_the_cut_and_flags_thin_and_cheap_history(self):
        row = price_recipe(self.RECIPE, self.LEVELS, {}, {"sell": 300, "bind": "ON_EQUIP"},
                           [1000, 1000, 6000, 6000])
        self.assertEqual(row["cost"], 2500)
        self.assertEqual(row["profit"], round(5000 * 0.95 - 2500))
        self.assertEqual(row["vendorProfit"], 300 - 2500)
        self.assertEqual((row["low7"], row["high7"]), (1000, 6000))
        self.assertEqual(row["belowCost"], 0.5)
        self.assertEqual(row["warnings"], ["只有 1 件掛單", "期間 50% 的時間低於成本"])

    def test_bind_on_pickup_and_missing_reagents_have_no_ah_profit(self):
        bop = price_recipe(self.RECIPE, self.LEVELS, {}, {"sell": 4000, "bind": "ON_ACQUIRE"})
        self.assertIsNone(bop["profit"])
        self.assertEqual(bop["vendorProfit"], 1500)
        short = price_recipe(self.RECIPE, {1: [(1000, 10)], 9: [(5000, 3)]}, {}, None)
        self.assertEqual((short["cost"], short["profit"], short["missing"]), (None, None, [2]))
        self.assertIn("缺料", short["warnings"])

    def test_rank_puts_listed_rows_first_by_profit(self):
        rows = [{"profit": 5, "vendorProfit": 0}, {"profit": None, "vendorProfit": 3},
                {"profit": 9, "vendorProfit": -1}, {"profit": None, "vendorProfit": None}]
        listed, rest = rank(rows)
        self.assertEqual([r["profit"] for r in listed], [9, 5])
        self.assertEqual([r["vendorProfit"] for r in rest], [3, None])



class CraftOfferTest(unittest.TestCase):
    def test_cheapest_recipe_wins_and_made_reagents_feed_the_next_pass(self):
        recipes = [{"name": "A", "product": 100, "reagents": [[1, 2]]},
                   {"name": "B", "product": 100, "reagents": [[2, 1]]},
                   {"name": "C", "product": 200, "output": 2, "reagents": [[100, 1], [3, 1]]},
                   {"name": "D", "product": 300, "reagents": [[4, 1]]}]  # 4 is sold nowhere
        levels = {1: [(50, 10)], 2: [(70, 10)], 100: [(500, 5)], 3: [(10, 5)]}
        offers = craft_offers(recipes, levels, {})
        self.assertEqual((offers[100]["recipe"], offers[100]["unit"]), ("B", 70))
        self.assertEqual((offers[200]["unit"], offers[200]["mats"][0]["source"]), (40, "自製"))
        self.assertNotIn(300, offers)

    def test_learnable_skips_known_too_hard_other_faction_and_unobtainable(self):
        recipes = [{"name": n, "battle_net_recipe_id": i, "learn": s}
                   for n, i, s in (("會", 1, 10), ("難", 2, 250), ("聯", 3, 10), ("無", 4, 10), ("可", 5, 100))]
        learn = {"聯": {"faction": "聯盟"}, "無": {"unobtainable": "掉落已移除"}}
        self.assertEqual([r["name"] for r in learnable(recipes, {1}, 200, learn)], ["可"])
        self.assertEqual(learnable(recipes, set(), None), [])

    def test_learn_cost_from_trainer_listing_or_vendor(self):
        self.assertEqual(learn_cost({"formula": 0, "fee": None, "offers": [{"item": 0, "fee": 100}]}, {}, {}),
                         (100, "訓練師"))
        plan = {"formula": 9}
        self.assertEqual(learn_cost(plan, {9: [(5000, 1)]}, {"9": [3000, 1, "商人"]}), (3000.0, "NPC 商人"))
        self.assertEqual(learn_cost(plan, {9: [(2000, 1)]}, {"9": [3000, 1, "商人"]}), (2000, "拍賣場"))
        self.assertIsNone(learn_cost(plan, {}, {})[0])

if __name__ == "__main__":
    unittest.main()
