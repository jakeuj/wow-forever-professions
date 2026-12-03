import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
from craftsman_writs import (craft_list, daily, learn_hints, mix, named_plans, parse_writs, price,  # noqa: E402
                             sealed_deal, spread, walk)

DATA = '''ns.Writs = {
{id=1,quest=91,name="Craftsman's Writ: Steel Plate Helm",rank="expert",item=11,count=1,zone=3},
{id=2,quest=92,name="Craftsman's Writ: Crafted Solid Shot",rank="journeyman",item=12,count=200,zone=16591},
{id=3,quest=93,name="Craftsman's Writ: Ebon Shiv",rank="artisan",item=13,count=1},
{id=4,quest=94,name="Craftsman's Writ: Bound Thing",rank="journeyman",item=14,count=1,bop=true},
}
ns.Zones = {
[3]="Badlands",
[16591]="Riverglades",
}'''


class ParseTest(unittest.TestCase):
    def test_rank_rep_zone_and_learned_override(self):
        writs = parse_writs(DATA, {"expert": 130})
        self.assertEqual([w["id"] for w in writs], [1, 2, 3, 4])
        self.assertEqual([w["rep"] for w in writs], [130, 75, 200, 75])
        self.assertEqual([w["zone"] for w in writs], ["荒蕪之地", "Riverglades", None, None])
        self.assertEqual(writs[1]["count"], 200)
        self.assertEqual([w["bop"] for w in writs], [False, False, False, True])


class PriceTest(unittest.TestCase):
    def setUp(self):
        self.writs = parse_writs(DATA)
        self.levels = {1: [(5000, 10)], 11: [(8000, 3)], 2: [(1000, 2)], 12: [(10, 900)], 3: [(10000, 1)]}

    def test_cost_counts_and_unlisted_item(self):
        rows = {r["id"]: r for r in price(self.writs, self.levels)}
        self.assertEqual(rows[1]["cost"], 13000)
        self.assertEqual(rows[1]["per100"], 13000 * 100 / 125)
        self.assertEqual(rows[2]["cost"], 1000 + 200 * 10)
        self.assertIsNone(rows[3]["cost"])  # the item has no listing
        self.assertIsNone(rows[4]["per100"])  # neither the writ nor the item is listed

    def test_owned_writ_and_item_cost_nothing(self):
        rows = {r["id"]: r for r in price(self.writs, self.levels, {11: 1, 3: 1, 13: 1})}
        self.assertEqual(rows[1]["cost"], 5000)
        self.assertTrue(rows[1]["own_item"])
        self.assertEqual(rows[3]["cost"], 0)
        self.assertTrue(rows[3]["own_writ"] and rows[3]["own_item"])

    def test_only_prices_the_missing_items(self):
        rows = {r["id"]: r for r in price(self.writs, self.levels, {12: 199})}
        self.assertFalse(rows[2]["own_item"])
        self.assertEqual((rows[2]["buy_count"], rows[2]["max_unit_price"], rows[2]["cost"]), (1, 10, 1010))

    def test_buying_the_shortfall_walks_the_ladder_and_respects_available_units(self):
        self.levels[12] = [(10, 1), (30, 2)]
        def quote(stock):
            return next(r for r in price(self.writs, self.levels, {12: stock}) if r["id"] == 2)
        self.assertEqual((quote(197)["item_price"], quote(197)["max_unit_price"]), (70, 30))
        self.assertIsNone(quote(196)["cost"])

    def test_sorted_cheapest_per_rep_first_unpriced_last(self):
        rows = price(self.writs, self.levels)
        self.assertEqual([r["id"] for r in rows][:2], [2, 1])
        self.assertIsNone(rows[-1]["per100"])

    def test_daily_adds_one_of_each_under_the_limit(self):
        rows = price(self.writs, self.levels)
        # per 100 rep: writ 2 costs 0.4g, writ 1 costs 1.04g
        self.assertEqual(daily(rows, (0.5, 1.1)), [(0.5, 1, 75, 3000), (1.1, 2, 200, 16000)])



def offer(unit, mats, recipe="r", output=1, **extra):
    return {"unit": unit, "recipe": recipe, "output": output, "mats": mats, **extra}


class CraftTest(unittest.TestCase):
    def setUp(self):
        self.writs = parse_writs(DATA)
        self.levels = {1: [(5000, 10)], 11: [(8000, 3)], 2: [(1000, 2)], 12: [(10, 900)], 3: [(10000, 1)]}
        self.crafted = {11: offer(3000, [{"id": 50, "qty": 2, "source": "AH"}]),
                        13: offer(4000, [{"id": 50, "qty": 3, "source": "AH"}, {"id": 51, "qty": 1, "source": "自製"}]),
                        12: offer(20, [])}

    def rows(self, owned=None, margin=10000):
        return {r["id"]: r for r in price(self.writs, self.levels, owned, self.crafted, margin)}

    def test_small_saving_keeps_buying_but_shows_the_gap(self):
        r = self.rows()[1]
        self.assertEqual((r["method"], r["item_price"], r["buy_price"], r["craft_price"], r["gap"]),
                         ("buy", 8000, 8000, 3000, 5000))

    def test_saving_past_the_margin_makes_it(self):
        r = self.rows(margin=5000)[1]
        self.assertEqual((r["method"], r["item_price"], r["cost"], r["craft_count"]), ("craft", 3000, 8000, 1))

    def test_unlisted_item_can_only_be_made_and_gets_ranked(self):
        r = self.rows()[3]
        self.assertEqual((r["method"], r["item_price"], r["cost"], r["gap"]), ("craft_only", 4000, 14000, None))

    def test_listings_cheaper_than_making_show_the_full_making_cost(self):
        r = self.rows()[2]
        self.assertEqual((r["method"], r["craft_count"], r["craft_price"], r["gap"]), ("buy", 0, 4000, -2000))

    def test_owned_item_is_not_compared_and_no_offers_keep_the_old_prices(self):
        r = self.rows({11: 1})[1]
        self.assertEqual((r["own_item"], r["craft_price"], r["method"], r["cost"]), (True, None, "buy", 5000))
        plain = {r["id"]: r for r in price(self.writs, self.levels)}
        self.assertEqual((plain[1]["cost"], plain[1]["method"], plain[3]["cost"]), (13000, "buy", None))

    def test_craft_list_adds_up_reagents_of_the_made_items(self):
        made, reagents, gap = craft_list(list(self.rows(margin=5000).values()))
        self.assertEqual(sorted(r["id"] for r, _ in made), [1, 3])
        self.assertEqual(reagents, {50: {"qty": 5, "made": False}, 51: {"qty": 1, "made": True}})
        self.assertEqual(gap, 5000)

    def test_learn_hints_only_where_an_unlearned_recipe_is_cheaper(self):
        rows = list(self.rows().values())
        trainer = {"name": "x", "formula": 0, "fee": 500}
        plan = {"name": "y", "formula": 99}
        offers = {13: offer(1000, [], source=trainer), 11: offer(9000, [], source=trainer),
                  14: offer(700, [], source=plan)}
        hints = learn_hints(rows, offers, {99: [(2500, 1)]}, {})
        self.assertEqual([h["row"]["id"] for h in hints], [4, 3])  # unpriced first
        self.assertEqual((hints[0]["saving"], hints[0]["learn"], hints[0]["where"]), (None, 2500, "拍賣場"))
        self.assertEqual((hints[1]["saving"], hints[1]["learn"], hints[1]["days"]), (3000, 500, 1))

def row(i, item_price, cost=None, rank="expert", rep=125):
    return {"id": i, "rank": rank, "rep": rep, "item_price": item_price, "cost": cost}


class SealedTest(unittest.TestCase):
    def test_walk_climbs_the_ladder_and_runs_dry(self):
        self.assertEqual(walk([(10, 2), (20, 2)], 2.5), 30)
        self.assertIsNone(walk([(10, 2)], 2.5))

    def test_accepts_dearer_items_only_while_that_is_cheaper_than_opening_more(self):
        rows = [row(1, 100), row(2, 300), row(3, 5000), row(4, None)]
        deal = sealed_deal(rows, "expert", 4, [(200, 100)])
        # one of four: 800 + 100; two of four: 400 + 200; three: 267 + 1800
        self.assertEqual((deal["limit"], deal["opens"], deal["cost"]), (300, 2, 600))
        self.assertEqual([r["id"] for r in deal["accept"]], [1, 2])

    def test_a_writ_counts_once_so_each_further_one_takes_more_openings(self):
        rows = [row(1, 100), row(2, 300)]
        deal = sealed_deal(rows, "expert", 4, [(200, 100)], count=2)
        self.assertEqual((deal["opens"], deal["cost"], deal["rep"]), (2 + 4, 6 * 200 + 400, 250))
        self.assertIsNone(sealed_deal(rows, "expert", 4, [(200, 100)], count=3))
        self.assertIsNone(sealed_deal(rows, "expert", 4, [(200, 5)], count=2))  # not enough on sale

    def test_skip_and_rank(self):
        rows = [row(1, 100), row(2, 300), row(5, 1, rank="artisan", rep=200)]
        deal = sealed_deal(rows, "expert", 4, [(200, 100)], skip={1})
        self.assertEqual((deal["opens"], deal["cost"]), (4, 1100))

    def test_equally_priced_items_are_accepted_together(self):
        deal = sealed_deal([row(1, 100), row(2, 100)], "expert", 2, [(200, 100)])
        self.assertEqual((deal["opens"], len(deal["accept"])), (1, 2))

    def test_spread_is_exact_when_every_writ_is_wanted(self):
        ladder = [(200, 100)]
        deal = sealed_deal([row(1, 100)], "expert", 1, ladder)
        self.assertEqual(spread(deal, ladder), (300, 300))

    def test_spread_agrees_with_the_expected_cost(self):
        ladder = [(200, 1000)]
        deal = sealed_deal([row(i, 100) for i in range(1, 6)], "expert", 10, ladder, count=3)
        low, high = spread(deal, ladder)
        self.assertTrue(low < deal["cost"] < high)
        self.assertEqual(spread(deal, [(200, 3)])[1], None)  # ran out


class GoalTest(unittest.TestCase):
    def test_named_plan_is_the_cheapest_that_reaches_the_goal(self):
        rows = [row(1, 0, 100), row(2, 0, 400), row(3, 0, 450, "artisan", 200), row(4, None)]
        best = named_plans(rows, 250)
        self.assertEqual((best[125][0], [r["id"] for r in best[125][1]]), (100, [1]))
        self.assertEqual((best[250][0], [r["id"] for r in best[250][1]]), (500, [1, 2]))
        self.assertIsNone(named_plans(rows[:1], 250)[250])

    def test_mix_keeps_the_cheap_named_writ_and_opens_sealed_ones_for_the_rest(self):
        rows = [row(1, 10, 50), row(2, 20, 5000), row(3, 30, 5000)]
        plain, mixed = mix(rows, 250, {"expert": 3}, {"expert": [(100, 50)]})
        self.assertEqual((plain["cost"], plain["rep"]), (5050, 250))
        self.assertEqual([r["id"] for r in mixed["named"]], [1])
        self.assertEqual([r["id"] for r in mixed["deal"]["accept"]], [2, 3])  # writ 1 is already used today
        self.assertEqual((mixed["cost"], mixed["rep"]), (50 + 150 + 25, 250))

    def test_mix_without_reachable_plans(self):
        self.assertEqual(mix([row(1, 10, 50)], 500, {"expert": 3}, {"expert": [(100, 50)]}), (None, None))


if __name__ == "__main__":
    unittest.main()
