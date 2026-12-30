import datetime
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
import auctionator_prices as ap  # noqa: E402
import owner_sync as sync  # noqa: E402

SCAN = datetime.datetime(2026, 11, 30, 15, 15)
DAY = (SCAN.date() - ap.DAY0).days

AUCTIONATOR = f"""
AUCTIONATOR_SAVEDVARS = {{
["TimeOfLastBrowseScan"] = {int(SCAN.timestamp())},
}}
AUCTIONATOR_PRICE_DATABASE = {{
["__dbversion"] = 9,
["PvP Horde"] = {{
["2589"] = {{ ["m"] = 120, ["a"] = {{ [{DAY}] = 40 }} }},
["2592"] = {{ ["m"] = 300, ["a"] = {{ [{DAY - 1}] = 5 }} }},
["9966"] = {{ ["m"] = 50000, ["a"] = {{ [{DAY}] = 2 }} }},
["gr:9966:11"] = {{ ["m"] = 70000, ["a"] = {{ [{DAY}] = 1 }} }},
["gr:9966:99"] = {{ ["m"] = 1, ["a"] = {{ [{DAY}] = 1 }} }},
}},
}}
"""

LINEN = "|cnIQ1:|Hitem:2589::::::::40:1486:::::::::|h[亞麻布]|h|r"
SYNDICATOR = f"""
SYNDICATOR_DATA = {{
["Characters"] = {{
["測試 角色-PvP"] = {{
["details"] = {{ ["class"] = 2, ["className"] = "PALADIN", ["character"] = "測試 角色", ["faction"] = "Horde" }},
["money"] = 12345,
["equipped"] = {{ {{}}, {{ ["itemID"] = 7719, ["itemCount"] = 1,
  ["itemLink"] = "|cnIQ3:|Hitem:7719::::::::40:1486::1::1:28:5247:::::|h[狂暴者頭盔]|h|r" }} }},
["bags"] = {{ {{ {{ ["itemID"] = 2589, ["itemCount"] = 20, ["itemLink"] = "{LINEN}" }},
  {{ ["itemID"] = 2589, ["itemCount"] = 5, ["itemLink"] = "{LINEN}" }}, {{}} }} }},
["bankTabs"] = {{ {{ ["slots"] = {{ {{ ["itemID"] = 9966, ["itemCount"] = 1,
  ["itemLink"] = "|cnIQ2:|Hitem:9966::::::::40:1486:::1:12733::::::|h[能量之雕花鎧甲]|h|r" }} }} }} }},
["bank"] = {{ {{ {{ ["itemID"] = 2589, ["itemCount"] = 3, ["itemLink"] = "{LINEN}" }} }} }},
["mail"] = {{ {{ ["itemID"] = 2592, ["itemCount"] = 2, ["itemLink"] = "|cnIQ1:|Hitem:2592::::::::40:1486:::::::::|h[毛料]|h|r" }} }},
}},
}},
}}
"""


def make_root(tmp):
    forever = Path(tmp) / "_forever_"
    saved = forever / "WTF" / "Account" / "TEST" / "SavedVariables"
    saved.mkdir(parents=True)
    suffixes = forever / "Interface" / "AddOns" / "Auctionator" / "Data_Forever"
    suffixes.mkdir(parents=True)
    (suffixes / "Suffixes.lua").write_text("Auctionator.Suffixes = {\n  [12733] = 11,\n}\n", encoding="utf-8")
    (saved / "Auctionator.lua").write_text(AUCTIONATOR, encoding="utf-8")
    (saved / "Syndicator.lua").write_text(SYNDICATOR, encoding="utf-8")
    return Path(tmp), saved


class SectionTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root, self.saved = make_root(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_favorites_use_unambiguous_character_and_preserve_variant(self):
        account = self.saved.parent
        (account / "94" / "測試-角色" / "SavedVariables").mkdir(parents=True)
        path = self.saved / "AuctionStar.lua"
        path.write_text('AuctionStarDB = { ["data"] = { ["|Horde|測試"] = { ["lastScan"] = 100,'
                        ' ["favorites"] = { ["99:2:3:0"] = { ["itemID"] = 99, ["name"] = "星號",'
                        ' ["itemLevel"] = 2, ["itemSuffix"] = 3 } } } } }', encoding="utf-8")
        read = lambda: sync.favorites_section(self.root / "_forever_", "測試-角色")
        item = read()["items"][0]
        self.assertEqual([item[k] for k in ("id", "name", "itemLevel", "suffix")], [99, "星號", 2, 3])
        (account / "94" / "測試-分身" / "SavedVariables").mkdir(parents=True)
        self.assertIsNone(read())
        path.write_text('AuctionStarDB = { ["data"] = { ["PvP|Horde|測試 角色"] = '
                        '{ ["lastScan"] = 101, ["favorites"] = {} } } }', encoding="utf-8")
        self.assertEqual(read()["items"], [])
        path.unlink()
        self.assertIsNone(read())

    def test_auctionator_keeps_the_scan_day_and_maps_suffixes(self):
        part = sync.auctionator_section(self.saved / "Auctionator.lua", {11: 12733})
        self.assertEqual(part["mode"], "摘要模式，件數是當天看過最多，可能含已賣掉的")  # no DungeonsForever save
        self.assertEqual(part["at"], sync.iso(SCAN.timestamp()))
        self.assertEqual(part["items"], {"2589": [120, 40], "9966": [50000, 2]})  # 2592 was not listed that day
        self.assertEqual(part["random"], {"9966": [[12733, 70000, 1]]})  # an unknown suffix is dropped

    def test_auctionator_drops_what_the_same_visit_snapshot_no_longer_lists(self):
        listed = (SCAN.timestamp() + 5, {2589: {"q": 30}})
        with mock.patch.object(ap, "horde_full_scan", return_value=listed) as snapshot:
            part = sync.auctionator_section(self.saved / "Auctionator.lua", {11: 12733})
        self.assertEqual(snapshot.call_args.kwargs, {"same_visit": True, "with_ref": True})
        self.assertEqual(part["mode"], "摘要模式＋無限副本手冊快照")
        self.assertEqual((part["items"], part["random"]), ({"2589": [120, 30]}, {}))  # 9966 sold since an earlier scan

    def test_syndicator_level_from_links_and_merged_bank(self):
        part = sync.syndicator_section(self.saved / "Syndicator.lua")
        [person] = part["characters"]
        self.assertEqual((person["name"], person["slug"], person["classId"], person["level"], person["money"]),
                         ("測試 角色", "測試-角色", 2, 40, 12345))
        self.assertEqual(person["equipped"], [[7719, 1, "狂暴者頭盔"]])
        self.assertEqual(person["bags"], [[2589, 25, "亞麻布"]])
        self.assertEqual(person["bank"], [[9966, 1, "能量之雕花鎧甲", [12733]], [2589, 3, "亞麻布"]])
        self.assertEqual(person["mail"], [[2592, 2, "毛料"]])

    def test_places_split_bank_body_bags_mail_expiry_and_auctions(self):
        raw = LINEN.encode("utf-8").decode("latin-1")  # as LuaReader returns save text
        linen = {"itemID": 2589, "itemCount": 5, "itemLink": raw, "isBound": False}
        character = {
            "bags": {1: {1: dict(linen), 2: {"itemID": 2589, "itemCount": 1, "itemLink": raw, "isBound": True}}},
            "bankTabs": {1: {"slots": {1: dict(linen, itemCount=7)}},
                         2: {"slots": {1: {}}}, 3: {"slots": {1: dict(linen, itemCount=2)}}},
            "mail": {1: dict(linen, itemCount=3, expirationTime=1_800_000_000.5),
                     2: dict(linen, itemCount=4, expirationTime=1_800_000_000),
                     3: dict(linen, itemCount=1, expirationTime=1_700_000_000)},
            "auctions": {1: {"itemID": 2589, "itemCount": 20, "itemLink": raw}},
        }
        self.assertEqual(sync.item_places(character), {"2589": [
            ["bags", 5], ["bank", 7], ["bankBag2", 2],
            ["mail", 7, 1_800_000_000], ["mail", 1, 1_700_000_000], ["auctions", 20]]})
        self.assertEqual(sync.si.place_name("bankBag2"), "第 2 個銀行背包")

    def test_snapshot_without_dungeonsforever_or_gear(self):
        snapshot, notes = sync.build_snapshot(self.root, gear=False, now=SCAN.timestamp() + 600)
        self.assertEqual(notes, [])
        self.assertEqual((snapshot["schema"], snapshot["scan"], snapshot["gear"]), (1, None, None))
        self.assertEqual(snapshot["pushedAt"], "2026-11-30T07:25:00Z")
        self.assertEqual(len(snapshot["syndicator"]["characters"]), 1)
        json.dumps(snapshot)
        self.assertEqual(sync.describe(snapshot)[0], "拍賣小幫手完整掃描（摘要模式，件數是當天看過最多，可能含已賣掉的）11/30 15:15：2 項，隨機屬性 1 種")

    def test_scan_section_from_the_dungeonsforever_snapshot(self):
        with mock.patch.object(ap, "latest_scan_with_source", return_value=(SCAN.timestamp(), {2589: [(100, 3), (120, 9)]}, {4}, "dungeons-forever", None)):
            part = sync.scan_section(self.root)
        self.assertEqual(part, {"at": sync.iso(SCAN.timestamp()), "levels": {"2589": [[100, 3], [120, 9]]}, "unread": [4]})

    def test_forever_ah_scan_exports_summary_and_rejects_other_markets(self):
        path = self.saved / "ForeverAH.lua"
        saved = '''
ForeverAHDB = {
  scan = {
    schema = 1, at = 1796060100, market = { region = "tw", ruleset = 1, house = 113 },
    depths = { [2589] = { [2] = {120, 10}, [1] = {80.5, 3} } },
    summary = { historyAt = 1796059200, deals = {{ id = 2589, price = 80.5, count = 3, median = 101 }} },
    names = { [2589] = "亞麻布" }
  }
}
'''
        path.write_text(saved, encoding="utf-8")
        part = sync.scan_section(self.root)
        self.assertEqual(part["origin"], "forever-ah")
        self.assertEqual(part["levels"]["2589"], [[80.5, 3], [120, 10]])
        self.assertEqual(part["summary"]["deals"][0], {"id": 2589, "price": 80.5, "count": 3, "median": 101})
        path.write_text(saved.replace("house = 113", "house = 116"), encoding="utf-8")
        self.assertIsNone(sync.scan_section(self.root))

    def test_forever_variant_prices_exclude_unknown_copies(self):
        group = {"link": "|Hitem:101::::::::60:1486::1:1:12754:|h[裝備]|h", "tiers": {1: {1: 125, 2: 1}}}
        book = {"variations": {101: {1: group}}}
        part = ap._exact_variants(book, {101: [(125, 2)]})
        self.assertEqual(part, {"variants": {"101/12754": [125, 1]}, "covered": []})
        self.assertEqual(ap._exact_variants(book, {101: [(125, 1)]})["covered"], [101])

    def test_a_broken_save_becomes_a_note(self):
        (self.saved / "Syndicator.lua").write_text("SYNDICATOR_DATA = {", encoding="utf-8")
        snapshot, notes = sync.build_snapshot(self.root, gear=False)
        self.assertIsNone(snapshot["syndicator"])
        self.assertTrue(notes[0].startswith("syndicator："))
        self.assertIsNotNone(snapshot["auctionator"])


class GearTest(unittest.TestCase):
    RESULT = {
        "label": "懲戒", "unit": "攻強當量", "level": 40,
        "listing_source": {"kind": "scan", "at": SCAN.timestamp(), "mode": "摘要模式"},
        "character_source": {"kind": "local", "at": SCAN.timestamp() + 60},
        "slots": [{"slot": "胸部", "key": "Chest", "baseline": 20,
                   "owned": [{"id": 1, "name": "舊鎧甲", "score": 20, "where": "bankTabs", "stats": {"STR": 5}, "effects": []}],
                   "now": [{"id": 9966, "bonus": (12733,), "name": "能量之雕花鎧甲", "search": "雕花鎧甲", "req": 39,
                            "score": 26, "gain": 6,
                            "price": 60000, "priceAt": sync.iso(SCAN.timestamp()), "vendorSellCopper": 10000,
                            "units": 1, "stats": {"STR": 6}, "effects": ["裝備：測試"]}],
                   "later": []}],
    }

    def test_gear_uses_official_prices_if_auctionator_is_unreadable_or_missing(self):
        def analyze(args):
            self.assertEqual((args.source, args.character_source), ("api", "local"))
            return dict(self.RESULT, listing_source={"kind": "api", "at": SCAN.timestamp()})

        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(sync.ag, "analyze", side_effect=analyze):
            root, saved = make_root(tmp)
            for broken in (True, False):
                with self.subTest(broken=broken):
                    if broken:
                        (saved / "Auctionator.lua").write_text("AUCTIONATOR_SAVEDVARS = {", encoding="utf-8")
                    else:
                        (saved / "Auctionator.lua").unlink()
                    snapshot, notes = sync.build_snapshot(root, slug="測試-角色")
                    self.assertEqual(any(note.startswith("auctionator：") for note in notes), broken)
                    self.assertIsNone(snapshot["auctionator"])
                    plan = snapshot["gear"]["specs"]["ret"]
                    self.assertEqual((plan["level"], plan["listings"]["kind"]), (40, "api"))

    def test_max_level_uses_tank_and_healer(self):
        with mock.patch.object(sync.ag, "analyze", return_value=dict(self.RESULT, level=60)) as analyze:
            gear = sync.gear_section("/wow", "測試-角色", Path("/cache"), [], level=60)
        self.assertEqual(list(gear["specs"]), ["prot", "holy"])
        self.assertTrue(all(call.args[0].ahead == 0 and call.args[0].below >= 13 for call in analyze.call_args_list))

    def test_compact_result_and_skipped_specs(self):
        def analyze(args):
            self.assertEqual((args.source, args.character_source, args.character), ("auto", "local", "測試-角色"))
            if args.spec == "prot":
                raise SystemExit("測試-角色 is WARRIOR")
            return self.RESULT

        notes = []
        with mock.patch.object(sync.ag, "analyze", side_effect=analyze):
            gear = sync.gear_section("/wow", "測試-角色", Path("/cache"), notes, now=SCAN.timestamp() + 120)
        self.assertEqual(list(gear["specs"]), ["ret"])
        self.assertEqual(notes, ["裝備 prot：測試-角色 is WARRIOR"])
        self.assertEqual(gear["at"], sync.iso(SCAN.timestamp() + 60))
        ret = gear["specs"]["ret"]
        self.assertEqual(ret["listings"], {"kind": "scan", "label": "拍賣小幫手完整掃描（摘要模式）；拍賣 API 沒讀到，隨機屬性裝備的詞綴可能已賣掉",
                                           "at": sync.iso(SCAN.timestamp())})
        [slot] = ret["slots"]
        self.assertEqual(slot["owned"], [{"id": 1, "name": "舊鎧甲", "score": 20, "where": "銀行", "stats": "力量 +5"}])
        self.assertEqual(slot["now"][0], {"id": 9966, "bonus": [12733], "name": "能量之雕花鎧甲", "search": "雕花鎧甲",
                                          "req": 39, "score": 26,
                                          "gain": 6, "priceCopper": 60000, "priceAt": sync.iso(SCAN.timestamp()),
                                          "vendorSellCopper": 10000, "units": 1, "stats": "力量 +6｜＊裝備：測試"})

    def test_compact_gear_preserves_addon_version_and_priced_effect(self):
        row = self.RESULT["slots"][0]
        item = dict(row["owned"][0], effect_score=12.3, effects=["裝備：測試"])
        source = "Forever Leveling BiS v1.16.2 50–54 級，預設權重，含單件特效"
        compact = sync.compact_gear(dict(self.RESULT, weights_source=source, slots=[dict(row, owned=[item])]))
        self.assertEqual(compact["weightsSource"], source)
        self.assertEqual(compact["slots"][0]["owned"][0]["stats"], "力量 +5、特效已計 +12.3 分")

    def test_one_auction_api_fetch_for_every_spec(self):
        noted = dict(self.RESULT, listing_source=dict(self.RESULT["listing_source"], note="隨機屬性裝備用拍賣 API 11/30 15:10"))

        def analyze(args):
            try:
                args.api_listings()
            except OSError:
                pass  # analyze() then keeps the scan
            if args.spec != "ret":
                raise SystemExit("another class")
            return noted

        notes = []
        with mock.patch.object(sync.ag, "analyze", side_effect=analyze), \
                mock.patch.object(sync.ag, "api_listings", side_effect=OSError("auction API: HTTP 503")) as api:
            gear = sync.gear_section("/wow", "測試-角色", Path("/cache"), notes, now=SCAN.timestamp() + 120)
        self.assertEqual(api.call_count, 1)
        self.assertEqual([n for n in notes if n.startswith("拍賣 API")], ["拍賣 API：auction API: HTTP 503"])
        self.assertEqual(gear["specs"]["ret"]["listings"]["label"], "拍賣小幫手完整掃描（摘要模式）；隨機屬性裝備用拍賣 API 11/30 15:10")


class WorkerTest(unittest.TestCase):
    def test_environment_secret_wins(self):
        with mock.patch.dict(os.environ, {"WOW_FOREVER_OWNER_PUSH_TOKEN": "synthetic"}), \
                mock.patch.object(sync.subprocess, "run") as run:
            self.assertEqual(sync.secret("push"), "synthetic")
            run.assert_not_called()

    def test_upload_sends_a_bearer_put(self):
        sent = {}

        class Reply:
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def read(self):
                return b'{"sections":{"scan":{"at":"x","from":"stored"}}}'

        def urlopen(request, timeout):
            sent.update(url=request.full_url, method=request.get_method(), auth=request.get_header("Authorization"),
                        body=json.loads(request.data))
            return Reply()

        with mock.patch.object(sync.urllib.request, "urlopen", side_effect=urlopen):
            result = sync.worker("https://publisher.example/", "synthetic", "PUT", {"schema": 1, "gear": {"bonus": (1, 2)}})
        self.assertEqual(sent, {"url": "https://publisher.example/owner-snapshot.json", "method": "PUT",
                                "auth": "Bearer synthetic", "body": {"schema": 1, "gear": {"bonus": [1, 2]}}})
        self.assertEqual(result["sections"]["scan"]["from"], "stored")


if __name__ == "__main__":
    unittest.main()
