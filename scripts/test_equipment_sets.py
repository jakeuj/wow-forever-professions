import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / ".agents/skills/wow-forever/scripts"
sys.path.insert(0, str(SCRIPTS))
import equipment_sets as es  # noqa: E402

STAMP = 1800000000


def item(number, enchant=0, source="bag", suffix=0, bonuses=()):
    fields = [number, enchant or "", "", "", "", "", suffix or "", "", "", "", "", "", len(bonuses), *bonuses]
    link = "|cff0070dd|Hitem:" + ":".join(map(str, fields)) + f"|h[合成物品{number}]|h|r"
    key = f"suffix:{suffix}:bonus:{','.join(map(str, sorted(bonuses)))}" if suffix or bonuses else "base"
    return (f'{{status="verified", source="{source}", link="{link}", itemID={number}, '
            f'enchantID={enchant}, suffixID={suffix}, variantKey="{key}"}}')


def outfit(name, rows, status="ok", set_id=0):
    # WoW can serialize consecutive numeric slots as an array with index comments.
    slots = "".join(rows.get(i, '{status="empty"}') + f", -- [{i}]\n" for i in range(1, 20))
    return f'["{name}"]={{name="{name}", setID={set_id}, status="{status}", slots={{{slots}}}}}'


def save(*outfits, bank="true", at=STAMP, schema=1, history="{}"):
    return (f'-- Test character\nForeverAHCharDB = {{ ["equipmentSets"] = {{ schema={schema}, at={at}, '
            f'bankOpen={bank}, sets={{{",".join(outfits)}}}, lastKnown={history} }}, visits={{}} }}\n')


class EquipmentSetsTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.accounts = self.root / "_forever_/WTF/Account"
        self.path = self.character("Sample", "001", "測試-甲")

    def character(self, account, realm, name):
        path = self.accounts / account / realm / name / "SavedVariables/ForeverAH.lua"
        path.parent.mkdir(parents=True)
        return path

    def read(self, text, now=STAMP):
        self.path.write_text(text, encoding="utf-8-sig")
        return es.read_snapshot(self.path, now)

    def test_two_sets_and_same_id_variants(self):
        shield = item(41001, 35, "equipped")
        prot = {11: item(42001, 7, suffix=-8), 12: item(42001, 9, suffix=13, bonuses=(31, 15)),
                13: item(43001), 14: item(43002), 16: item(44001, 101), 17: shield, 18: item(45001)}
        holy = {11: item(42001, bonuses=(27,)), 16: item(44002, 102, "bank"), 17: shield, 18: item(45002)}
        report = self.read(save(outfit("神聖", holy, set_id=4), outfit("防護", prot)))
        self.assertEqual(report["sets"]["防護"]["setID"], 0)
        self.assertEqual(report["sets"]["神聖"]["setID"], 4)
        tank, heal = (report["sets"][k]["slots"] for k in ("防護", "神聖"))
        self.assertEqual(list(tank), list(range(1, 20)))
        self.assertEqual([tank[i]["slotName"] for i in range(11, 15)], ["戒指一", "戒指二", "飾品一", "飾品二"])
        self.assertEqual([tank[i]["enchantID"] for i in (11, 12)], [7, 9])
        self.assertEqual(tank[11]["suffixID"], -8)
        self.assertEqual(tank[12]["variantKey"], "suffix:13:bonus:15,31")
        self.assertEqual(tank[12]["bonusIDs"], [15, 31])
        self.assertIn(":2:31:15|h", tank[12]["link"])
        self.assertEqual(heal[11]["variantKey"], "suffix:0:bonus:27")
        self.assertEqual(heal[11]["enchantID"], 0)
        self.assertIn("無附魔", es.describe(heal[11]))
        self.assertEqual([tank[i]["itemID"] for i in (13, 14, 16, 18)], [43001, 43002, 44001, 45001])
        self.assertEqual([heal[i]["itemID"] for i in (16, 18)], [44002, 45002])
        self.assertEqual(heal[16]["source"], "bank")
        self.assertEqual(heal[17], tank[17])
        self.assertEqual(report["sameLinkSlots"], [17])

    def test_partial_never_inherits_last_known_or_unverified_fields(self):
        old = item(46000, 9876)
        history = '{["防護"]={slots={[3]=' + old + ',[5]=' + old + '}, at=123}}'
        rows = {1: '{status="ignored"}', 2: '{status="empty"}',
                3: old.replace("verified", "missing"), 4: old.replace("verified", "pending"),
                5: '{status="unavailable", reason="bankClosed", source="bank", itemID=46000}', 6: item(46001)}
        report = self.read(save(outfit("防護", rows, "partial"), bank="false", history=history))
        self.assertFalse(report["bankOpen"])
        slots = report["sets"]["防護"]["slots"]
        self.assertEqual([slots[i]["status"] for i in range(1, 7)],
                         ["ignored", "empty", "missing", "pending", "unavailable", "verified"])
        for i in range(1, 6):
            self.assertFalse(set(slots[i]) & {"itemID", "enchantID", "source", "link", "variantKey", "suffixID"})
            self.assertNotIn("無附魔", es.describe(slots[i]))
        self.assertEqual(slots[3]["reportedItemID"], 46000)
        self.assertEqual(slots[5]["reason"], "bankClosed")
        self.assertNotIn("9876", json.dumps(report))
        self.assertNotIn("lastKnown", report)

    def test_whole_set_gate_precedes_slot_status(self):
        for status in ("pending", "unavailable", "absent"):
            with self.subTest(status=status):
                report = self.read(save(outfit("神聖", {16: item(47001)}, status)))
                self.assertEqual(report["sets"]["神聖"]["status"], status)
                self.assertNotIn("slots", report["sets"]["神聖"])
                self.assertEqual(report["sets"]["防護"]["status"], "unavailable")
                self.assertEqual(report["sameLinkSlots"], [])

    def test_bad_set_does_not_contaminate_other_set(self):
        raw = outfit("防護", {16: item(48001)})
        for damaged in (raw.replace('name="防護"', 'name="神聖"'), raw.replace("setID=0", "setID=false"),
                        raw.replace("slots=", "other="), raw.replace('"ok"', '"unknown"')):
            report = self.read(save(damaged, outfit("神聖", {16: item(48002)}, set_id=3)))
            self.assertNotIn("slots", report["sets"]["防護"])
            self.assertEqual(report["sets"]["神聖"]["slots"][16]["itemID"], 48002)

    def test_sparse_or_corrupt_slots_never_assume_zero_or_guess_a_link(self):
        raw = item(49001, bonuses=(29,))
        bad = [raw.replace(k, v) for k, v in (("enchantID=0", ""), ("suffixID=0", ""),
                                             ("enchantID=0", "enchantID=false"), ("enchantID=0", "enchantID=1"),
                                             ("Hitem:49001", "Hitem:49002"), ("bonus:29", "bonus:28"),
                                             (":1:29|h", ":2:29|h"), ("bag", "bank"), ("bag", "mail"),
                                             ("link=", "other="), ("verified", "unknown"))]
        slots = f"[true]={raw}," + ",".join(f"[{i}]={value}" for i, value in enumerate(bad, 2))
        prot = '["防護"]={name="防護",setID=0,status="ok",slots={' + slots + ',["18"]=' + raw + ',[19]=' + raw + '}}'
        result = self.read(save(prot, bank="false"))["sets"]["防護"]
        self.assertEqual(result["status"], "partial")
        for i in range(1, 19):
            self.assertEqual(result["slots"][i]["status"], "unavailable", i)
            self.assertNotIn("enchantID", result["slots"][i])
        self.assertEqual(result["slots"][19]["status"], "verified")

    def test_time_is_unix_seconds_not_mtime(self):
        report = self.read(save(), now=STAMP + 86399)
        self.assertEqual(report["atTaiwan"], "2027-01-15T16:00:00+08:00")
        self.assertFalse(report["stale"])
        self.assertEqual(report["ageSeconds"], 86399)
        self.assertTrue(self.read(save(), now=STAMP + 86400)["stale"])
        for at in (0, "false", STAMP + 61, STAMP * 1000):
            with self.assertRaisesRegex(ValueError, "Unix"):
                self.read(save(at=at))

    def test_invalid_schema_old_character_file_and_truncated_save(self):
        for text in (save(schema=2), save(schema="true"), save(bank="0"), "ForeverAHDB = {scan={}}",
                     save()[:-7], "ForeverAHCharDB = {equipmentSets={at=1/0}}", save() + "os.exit()"):
            with self.assertRaises(ValueError):
                self.read(text)
        with self.assertRaisesRegex(ValueError, r"equipmentSets.*重啟.*?/reload"):
            self.read("ForeverAHCharDB = {visits={}}")

    def test_never_falls_back_to_another_character_account_scan_or_backup(self):
        other = self.character("Sample", "001", "測試-乙")
        account_file = self.accounts / "Sample/SavedVariables/ForeverAH.lua"
        account_file.parent.mkdir()
        for path in (other, account_file, self.path.with_suffix(".lua.bak")):
            path.write_text(save(), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, r"缺少.*ForeverAH.lua.*?/reload"):
            es.character_file(self.root, "測試-甲")
        self.assertEqual(es.character_file(self.root / "_forever_", "測試 乙"), other)
        for name in ("測試-*", "測試", "../測試-乙", "", None):
            with self.assertRaises(ValueError):
                es.character_file(self.root, name)

    def test_multiple_accounts_and_realms_require_explicit_selection(self):
        self.path.write_text(save(), encoding="utf-8")
        self.character("Other", "001", "測試-甲")
        self.character("Sample", "002", "測試-甲")
        for args in ((), ("Sample",), (None, "001")):
            with self.assertRaisesRegex(ValueError, "--account.*--realm"):
                es.character_file(self.root, "測試-甲", *args)
        self.assertEqual(es.character_file(self.root, "測試-甲", "Sample", "001"), self.path)

    def test_cli_default_uses_local_main_and_reports_old_save(self):
        notes = self.root / ".config/wow-forever/local.md"
        notes.parent.mkdir(parents=True)
        notes.write_text(f"- 安裝根目錄：`{self.root}`\n- API 角色 slug：`測試-甲`", encoding="utf-8")
        self.path.write_text("ForeverAHCharDB = {visits={}}", encoding="utf-8")
        self.character("Sample", "001", "測試-乙").write_text(save(at=1234567890), encoding="utf-8")
        env = {**os.environ, "HOME": str(self.root), "USERPROFILE": str(self.root), "PYTHONIOENCODING": "utf-8"}
        result = subprocess.run([sys.executable, str(SCRIPTS / "equipment_sets.py"), "--json"],
                                env=env, capture_output=True, encoding="utf-8")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, "")
        self.assertIn("equipmentSets", result.stderr)
        self.assertIn("/reload", result.stderr)

    def test_cli_json_and_plain_text(self):
        cmd = [sys.executable, "-X", "utf8", str(SCRIPTS / "equipment_sets.py"), "--root", str(self.root),
               "--character", "測試-甲", "--realm", "001", "--account", "Sample"]
        # Use a timestamp that stays stale independently of the date this test runs.
        self.path.write_text(save(outfit("神聖", {18: item(49003)}), at=1234567890), encoding="utf-8")
        report = json.loads(subprocess.check_output([*cmd, "--json"], encoding="utf-8"))
        self.assertEqual(report["character"], "測試-甲")
        self.assertEqual(report["sets"]["神聖"]["slots"]["18"]["name"], "合成物品49003")
        self.assertNotIn("Sample", json.dumps(report))
        text = subprocess.check_output(cmd, encoding="utf-8")
        self.assertIn("歷史參考", text)
        self.assertIn("遠程／聖契", text)
