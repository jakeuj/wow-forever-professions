import argparse
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / ".agents/skills/wow-forever/scripts"))
import auction_buy_list as buy  # noqa: E402


class BuyListTest(unittest.TestCase):
    archive = {"hours": [32, 33, 34, 35, 38, 39, 40, 200],
               "items": {"9": [2, [[1, 50], [32, 200], [36, 70], [37, None], [40, 500]]]}}
    lib = {"items": {"9": "裝備", "1": "材料", "2": "線"}, "supplies": {"2": [35, 1, "商人"]}}
    recipes = {9: [{"product": 9, "reagents": [[1, 3], [2, 2]], "battle_net_recipe_id": 41, "formula": 42}]}
    book = {1: [(50, 2), (70, 10)], 2: [(20, 1), (60, 1)], 9: [(450, 1), (500, 3)]}

    def make_report(self, facts=None, unread=(), caps=None, book=None):
        return buy.report([9, 9, 8], self.archive, self.book if book is None else book,
                          {"unread": unread}, caps or {}, self.lib, self.recipes, facts or {})

    def test_carry_in_and_actual_snapshots_only(self):
        result = self.make_report(caps={9: 200})
        self.assertEqual(result["snapshots7"], 7)
        row, missing = result["items"]
        # Prices in observed hours: 200, 200, 200, sold out, sold out, 500, 500.
        self.assertEqual((row["recordLow"], row["low7"], row["median7"]), (50, 200, 200))
        self.assertEqual((row["listed7"], row["atOrBelow7"]), (5, 3))
        self.assertEqual((row["price"], row["atPrice"], row["units"]), (450, 1, 4))
        self.assertEqual(missing["units"], 0)
        self.assertIsNone(missing["recordLow"])
        self.assertIsNone(missing["median7"])

    def test_taipei_midnight_and_one_copper_precision(self):
        row = buy.history([[15, 501], [16, 500]], [15, 16], 500)
        self.assertEqual(row["dailyLow7"], {"1970-01-01": 501, "1970-01-02": 500})
        self.assertEqual((row["recordLowDate"], row["median7"]), ("1970-01-02", 500.5))
        self.assertEqual(buy.cap("9=499.9999"), (9, 4999999))
        self.assertEqual(buy.cap("9=500"), (9, 5000000))
        with self.assertRaises(argparse.ArgumentTypeError):
            buy.cap("9=1.00001")

    def test_individual_ladders_with_vendor_and_no_auction_cut(self):
        craft = self.make_report(caps={9: 210})["items"][0]["crafts"][0]
        self.assertEqual(craft["cost"], 50 * 2 + 70 + 20 + 35)
        self.assertEqual((craft["vsBuyout"], craft["vsCap"]), (225, -15))
        self.assertEqual(craft["mats"][1]["source"], "AH+NPC")

    def test_missing_or_bound_reagent_does_not_create_false_savings(self):
        for result in [self.make_report(facts={"1": {"bind": "ON_ACQUIRE"}}),
                       self.make_report(unread=[1]), self.make_report(book={**self.book, 1: [(1, 2)]})]:
            craft = result["items"][0]["crafts"][0]
            self.assertEqual(craft["subtotal"], 55)
            self.assertIsNone(craft["cost"])
            self.assertNotIn("vsBuyout", craft)

    def test_unknown_scan_and_bound_product(self):
        row = self.make_report(unread=[9])["items"][0]
        self.assertIsNone(row["units"])
        self.assertIsNone(row["price"])
        self.assertEqual(row["crafts"][0]["cost"], 225)
        self.assertNotIn("vsBuyout", row["crafts"][0])
        bound = self.make_report(facts={"9": {"bind": "ON_ACQUIRE"}})["items"][0]
        self.assertNotIn("vsBuyout", bound["crafts"][0])

    def test_strict_scan_excludes_older_levels_and_keeps_existing_default(self):
        scan = (2000, {1: [(12, 1)]}, {9}, "dungeons-forever", None)
        api = ({9: [(400, 2)]}, "Thu, 01 Jan 1970 00:10:00 GMT")
        with patch.object(buy.ac.ap, "latest_scan_with_source", return_value=scan), \
                patch.object(buy.ac, "live_levels", return_value=api):
            levels, info = buy.ac.current_levels(None, strict_scan=True)
            self.assertEqual(levels, scan[1])
            self.assertEqual(info["unread"], [9])
            previous, original = buy.ac.current_levels(None)
            self.assertEqual(previous[9], api[0][9])
            self.assertNotIn("unread", original)

    def test_material_order_combines_tiers_and_excludes_finished_item(self):
        needs = [buy.need(term) for term in ("12360=10", "20725=2", "13512=2", "12810=4",
                                              "279955=1", "279981=1", "12360=2")]
        book = {22383: [(5605050, 1)], 12360: [(278000, 10), (280001, 10)],
                20725: [(499995, 2)], 13512: [(121999, 43)], 12810: [(24800, 261)],
                279955: [(14500, 1)], 279981: [(149, 3146)]}
        result = buy.report([22383], self.archive, book, {}, {12360: 280000}, self.lib, {}, {},
                            needs=needs, fee=buy.gold_amount("20"))
        self.assertEqual(result["order"], {"cost": 4697839, "fee": 200000, "total": 4897839})
        self.assertNotIn("purchase", result["items"][0])
        self.assertEqual(result["items"][1]["purchase"],
                         {"qty": 12, "tiers": [[278000, 10], [280001, 2]], "short": 0,
                          "cost": 3340002, "withinCap": 10})
        self.assertEqual(len(result["items"]), 7)

    def test_order_distinguishes_shortage_unread_and_unknown_fee(self):
        def order(qty, unread=(), fee=None):
            return buy.report([], self.archive, self.book, {"unread": unread}, {}, self.lib, {}, {},
                              needs=[(9, qty)], fee=fee)

        short = order(5, fee=0)
        self.assertEqual(short["items"][0]["purchase"]["short"], 1)
        self.assertIsNone(short["order"]["total"])
        unknown = order(2, unread=[9], fee=0)
        self.assertIsNone(unknown["items"][0]["purchase"]["short"])
        self.assertIsNone(unknown["order"]["cost"])
        self.assertEqual(order(2)["order"], {"cost": 950, "fee": None, "total": None})
        self.assertEqual(order(2, fee=0)["order"]["total"], 950)
        self.assertNotIn("order", self.make_report())
        for bad in ("1=0", "1=-3", "0=1", "1=2.5"):
            with self.assertRaises(argparse.ArgumentTypeError):
                buy.need(bad)

    def test_recommendation_prices_keep_distinct_boot_ids_and_unlisted_crafts(self):
        ids = [273911, 273915, 273919, 15066]
        lib = {**self.lib, "items": {**self.lib["items"], **{str(i): f"物品 {i}" for i in ids[:3]}}}
        rows = buy.report(ids, self.archive, {**self.book, 273911: [(500, 1)]}, {}, {}, lib,
                          {273915: self.recipes[9]}, {"15066": {"name": "鐵羽胸甲"}})["items"]
        self.assertEqual([(r["id"], r["name"]) for r in rows],
                         list(zip(ids, ["正義護脛", "正義足靴", "正義脛甲", "鐵羽胸甲"])))
        self.assertEqual(rows[0]["price"], 500)
        self.assertIsNone(rows[1]["price"])
        self.assertEqual(rows[1]["crafts"][0]["cost"], 225)
        self.assertNotIn("vsBuyout", rows[1]["crafts"][0])

    def test_basket_cli_reads_eighth_taiwan_date_and_quotes_only_requested_units(self):
        with tempfile.TemporaryDirectory() as folder:
            # Hour 33 is in the earliest Taiwan date of the 168-hour window ending at 200.
            sample = {"hour": 33, "items": {"1": [20, 3, 25]}}
            (Path(folder) / "1970-01-02.jsonl").write_text(json.dumps(sample), encoding="utf-8")
            archive = dict(self.archive, region="tw", ruleset=1, house=113)
            argv = ["auction_buy_list.py", "--ids", "9", "--need", "1=2", "--basket-history", folder]
            with (patch.object(sys, "argv", argv), patch.object(sys, "stdout", new_callable=io.StringIO) as out,
                  patch.object(buy.ac, "load_record", return_value=archive),
                  patch.object(buy.ac.ap, "resolve_wow_root", return_value=None),
                  patch.object(buy.ac, "current_levels", return_value=(self.book, {})),
                  patch.object(buy.cp, "item_facts", return_value={}),
                  patch.object(buy.auction_hours, "market_names", return_value={})):
                buy.main()
            order = json.loads(out.getvalue())["order"]
            self.assertEqual(order["cost"], 100)
            self.assertEqual(order["basketHistory"]["low7"], 40)
            self.assertEqual(order["basketHistory"]["low7At"], "1970-01-02T17:00+08:00")

    def test_basket_uses_common_hours_combined_needs_and_no_fee_or_finished_item(self):
        cheap = {"1": [1, 10, 1], "2": [1, 10, 1]}
        hourly = [(32, cheap),  # just outside the 168-hour window
                  (33, {"1": [5, 3, 20], "2": [100, 2, 110]}),
                  (34, {"1": [30, 4, 60], "2": [15, 2, 25]}),
                  (35, {"1": [1, 2, 1], "2": [1, 10, 1]}),  # needs three
                  (36, cheap),  # missing in auctions.json
                  (38, {"1": [1, 5, 1]}), (201, cheap)]
        result = buy.report([9], self.archive, self.book, {}, {}, self.lib, {}, {},
                            needs=[(1, 2), (2, 2), (1, 1)], fee=100, hourly=hourly)
        self.assertEqual(result["order"]["basketHistory"], {
            "snapshots7": 4, "sufficient7": 2, "unseenIds": [],
            "low7": 120, "low7At": "1970-01-02T18:00+08:00", "median7": 167.5})
        self.assertEqual(result["order"]["total"], 350)

    def test_basket_without_coverage_or_sufficient_supply_has_no_price(self):
        missing = buy.basket_history({1: 2, 9: 1}, [1], [(1, {"1": [10, 2, 12]})])
        self.assertEqual(missing["unseenIds"], [9])
        self.assertEqual(missing["sufficient7"], 0)
        for result in [missing, buy.basket_history({1: 2}, [1], []),
                       buy.basket_history({1: 2}, [1], [(1, {"1": [1, 1, 1]})])]:
            self.assertIsNone(result["low7"])
            self.assertIsNone(result["low7At"])
            self.assertIsNone(result["median7"])


if __name__ == "__main__":
    unittest.main()
