import datetime
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
from auctionator_prices import (DAY0, SAME_VISIT, horde_full_scan, last_full_scan, load_price_db,  # noqa: E402
                                scan_day, scan_levels)

# One-entry CBOR maps: {"x": 1} and {"y": 2}.
CHUNKED = (
    'AUCTIONATOR_PRICE_DATABASE = {\n'
    '["__dbversion"] = 8,\n'
    '["PvP Horde"] = {\n'
    '"\xa1\x61x\x01",\n'
    '"\xa1\x61y\x02",\n'
    '["serialized"] = true,\n'
    '},\n'
    '["Old Realm"] = "\xa1\x61z\x03",\n'
    '}\n'
)


class LoadPriceDbTest(unittest.TestCase):
    def test_chunked_and_single_string_realms(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "Auctionator.lua")
            path.write_bytes(CHUNKED.encode("latin-1"))
            realms = load_price_db(path)
        self.assertEqual(realms["PvP Horde"], {"x": 1, "y": 2})
        self.assertEqual(realms["Old Realm"], {"z": 3})

    def test_null_part_zero_is_skipped(self):
        # /reload right after closing the auction house makes Auctionator save nil as part 0.
        save = ('AUCTIONATOR_PRICE_DATABASE = {\n["PvP Horde"] = {\n"\xa1C123\xa1Am\x05",\n'
                '[0] = "\xf6",\n["serialized"] = true,\n},\n}\n')
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "Auctionator.lua"
            path.write_bytes(save.encode("latin-1"))
            self.assertEqual(load_price_db(path), {"PvP Horde": {"123": {"m": 5}}})


def saved_vars(**times):
    fields = "".join(f'["{key}"] = {value},\n' for key, value in times.items())
    return "AUCTIONATOR_SAVEDVARS = {\n" + fields + "}\n"


def handbook(stamp):
    return (
        'DungeonsForeverProfDB = {\n["prof"] = {\n["auctionFullScans"] = {\n'
        '["rules:1:forever:2:100:Horde"] = {\n'
        '["mk"] = "rules:1:forever:2:100:Horde",\n["c"] = true,\n["dv"] = 1,\n'
        f'["t"] = {stamp},\n["completedAt"] = {stamp + 5},\n["received"] = 1,\n["expected"] = 1,\n'
        '["items"] = {\n[2840] = {\n["q"] = 2,\n["d"] = {\n{\n100,\n2,\n},\n},\n},\n},\n'
        # 2.2.1 keeps items outside its profession list in `ref`, without price levels.
        '["ref"] = {\n[864] = {\n["q"] = 3,\n["p"] = 10000,\n},\n},\n'
        '},\n},\n},\n}\n'
    )


class ScanTimeTest(unittest.TestCase):
    def test_scan_after_midnight_is_filed_under_the_day_the_game_loaded(self):
        started = datetime.datetime(2026, 12, 30, 0, 4).timestamp()
        today = (datetime.date(2026, 12, 30) - DAY0).days
        scan = {str(i): {"m": 5, "a": {str(today - 1): 1}} for i in range(100)}
        self.assertEqual(scan_day(scan, started), today - 1)
        searched = {**scan, "0": {"m": 4, "a": {str(today - 1): 1, str(today): 1}}}
        self.assertEqual(scan_day(searched, started), today - 1)
        rescanned = {i: {"m": 5, "a": {str(today): 1}} for i in scan}
        self.assertEqual(scan_day(rescanned, started), today)
        self.assertEqual(scan_day({}, started), today)

    def saves(self, tmp, auctionator, prof=None):
        path = Path(tmp, "Auctionator.lua")
        path.write_text(auctionator, encoding="latin-1")
        if prof is not None:
            Path(tmp, "DungeonsForeverProf.lua").write_text(prof, encoding="latin-1")
        return path

    def test_summary_scan_counts_as_the_newest_full_scan(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = self.saves(tmp, saved_vars(TimeOfLastReplicateScan=1000, TimeOfLastBrowseScan=2000))
            self.assertEqual(last_full_scan(path), (2000, "摘要模式"))
            path = self.saves(tmp, saved_vars(TimeOfLastReplicateScan=3000, TimeOfLastBrowseScan=2000))
            self.assertEqual(last_full_scan(path), (3000, "複製模式"))
            path = self.saves(tmp, saved_vars())
            self.assertIsNone(last_full_scan(path))

    def test_handbook_scan_without_an_auctionator_replicate_scan(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = self.saves(tmp, saved_vars(TimeOfLastBrowseScan=5000), handbook(5000))
            stamp, items = horde_full_scan(path)
            self.assertEqual(stamp, 5000)
            self.assertIn(2840, items)

    def test_handbook_scan_older_than_the_last_replicate_scan_is_ignored(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = self.saves(tmp, saved_vars(TimeOfLastReplicateScan=6000), handbook(5000))
            self.assertIsNone(horde_full_scan(path))

    def test_pairing_with_auctionator_prices_needs_the_same_visit(self):
        with tempfile.TemporaryDirectory() as tmp:
            later = 5000 + SAME_VISIT + 1
            path = self.saves(tmp, saved_vars(TimeOfLastBrowseScan=later), handbook(5000))
            self.assertIsNotNone(horde_full_scan(path))
            self.assertIsNone(horde_full_scan(path, same_visit=True))
            path = self.saves(tmp, saved_vars(TimeOfLastBrowseScan=5120), handbook(5000))
            self.assertIsNotNone(horde_full_scan(path, same_visit=True))
            path = self.saves(tmp, saved_vars(TimeOfLastReplicateScan=5000 - SAME_VISIT - 1), handbook(5000))
            self.assertIsNone(horde_full_scan(path, same_visit=True))

    def test_reference_only_items_are_listed_but_unread(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = self.saves(tmp, saved_vars(TimeOfLastBrowseScan=5000), handbook(5000))
            self.assertNotIn(864, horde_full_scan(path)[1])
            _, items = horde_full_scan(path, with_ref=True)
            self.assertEqual(items[864], {"q": 3, "p": 10000, "ref": True})
            levels, unread = scan_levels(items)
            self.assertEqual(levels, {2840: [(100, 2)]})
            self.assertEqual(unread, {864})


if __name__ == "__main__":
    unittest.main()
