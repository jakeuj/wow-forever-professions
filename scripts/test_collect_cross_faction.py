import importlib.util
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

spec = importlib.util.spec_from_file_location("collect_cross_faction", Path(__file__).with_name("collect-cross-faction.py"))
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)

NOW = datetime(2026, 12, 2, 7, 17, tzinfo=timezone.utc)
STAMP = NOW - timedelta(minutes=36)


def response(house, listings, stamp=STAMP):
    return {"status": 200, "last_modified": format_datetime(stamp, usegmt=True),
            "payload": {"id": house, "auctions": listings}}


def listing(item, price, quantity=1, *, stackable=False):
    return {"item": {"id": item}, "unit_price" if stackable else "buyout": price, "quantity": quantity}


class CollectionTest(unittest.TestCase):
    def setUp(self):
        self.out = Path(self.enterContext(tempfile.TemporaryDirectory())) / "cross-faction.json"
        self.responses = [
            response(110, [listing(2, 270_000), listing(3, 19_999)]),
            response(110, [listing(1, 20_000, 8, stackable=True), listing(4, 20_000, stackable=True)]),
            response(113, [listing(2, 260_000), listing(3, 10_000)]),
            response(113, [listing(1, 10_000, 3, stackable=True), listing(1, 10_000, 2, stackable=True),
                           listing(1, 11_000, 10, stackable=True), listing(4, 10_000, stackable=True)]),
            response(116, [listing(2, 240_000)]),
            response(116, [listing(4, 17_000, 9, stackable=True)], STAMP + timedelta(seconds=2)),
        ]

    def collect(self, responses=None, now=NOW):
        api = Mock()
        api.get.side_effect = self.responses if responses is None else responses
        with patch.object(collector, "add_item_names"):
            data, changed = collector.collect(api, self.out, now=now)
        self.assertEqual([call.args[0] for call in api.get.call_args_list],
                         [f"/data/wow/ruleset/1/auctions/{house}{suffix}"
                          for house in (110, 113, 116) for suffix in ("", "/commodities")])
        return data, changed

    def test_matches_both_listing_types_and_uses_neutral_price_only_when_lower(self):
        data, changed = self.collect()
        self.assertTrue(changed)
        self.assertEqual(data["houseTimes"], dict.fromkeys(collector.HOUSES, "2026-12-02T14:41:00+08:00"))
        self.assertEqual([row["id"] for row in data["rows"]], [1, 2, 4])
        rows = {row["id"]: row for row in data["rows"]}
        self.assertEqual(rows[1]["hordeMinUnits"], 5)
        self.assertEqual(rows[1]["hordeTotalUnits"], 15)
        self.assertIsNone(rows[1]["neutral"])
        self.assertEqual(rows[1]["profit"], 7_000)
        self.assertEqual(rows[2]["profit"], -56_000)
        self.assertEqual(rows[4]["profit"], 4_450)
        self.assertEqual(json.loads(self.out.read_text()), data)

    def test_failed_endpoint_or_partial_batch_keeps_previous_file(self):
        self.collect()
        before = self.out.read_bytes()
        bad_batches = {
            "HTTP": [*self.responses[:-1], {"status": 503}],
            "missing listings": [*self.responses[:-1], response(116, [])],
            "missing timestamp": [*self.responses[:-1], {**self.responses[-1], "last_modified": None}],
            "misaligned snapshot": [
                *self.responses[:-1],
                response(116, [listing(4, 17_000, stackable=True)], STAMP + timedelta(hours=1)),
            ],
        }
        for label, responses in bad_batches.items():
            with self.subTest(label=label), self.assertRaises(ValueError):
                self.collect(responses)
            self.assertEqual(self.out.read_bytes(), before)

    def test_old_snapshot_and_duplicate_never_replace_the_published_file(self):
        self.collect()
        before = self.out.read_bytes()
        self.assertFalse(self.collect()[1])
        with self.assertRaisesRegex(ValueError, "快照過期"):
            self.collect(now=NOW + timedelta(hours=4))
        self.assertEqual(self.out.read_bytes(), before)

    def test_complete_snapshot_can_have_no_matching_spreads(self):
        responses = self.responses.copy()
        responses[0] = response(110, [listing(10, 20_000)])
        responses[1] = response(110, [listing(11, 20_000, stackable=True)])
        data, changed = self.collect(responses)
        self.assertTrue(changed)
        self.assertEqual(data["rows"], [])


class CatalogTest(unittest.TestCase):
    def test_names_use_local_catalog_then_amobi_and_allow_unknown_ids(self):
        rows = [{"id": 35}, {"id": 2010020001}, {"id": 2010020002}]
        meta = {"2010020001": ["測試物品", 2, 0, "消耗品"]}
        with patch.object(collector, "fetch", return_value=(200, {}, json.dumps({"meta": meta}))) as fetch:
            collector.add_item_names(rows)
        fetch.assert_called_once()
        self.assertEqual(rows[0]["name"], "彎曲的法杖")
        self.assertEqual(rows[1]["category"], "消耗品")
        self.assertEqual(rows[2]["name"], "")


if __name__ == "__main__":
    unittest.main()
