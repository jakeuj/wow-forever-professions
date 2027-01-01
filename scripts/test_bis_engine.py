import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
import bis_engine as bis  # noqa: E402


class BisEngineTest(unittest.TestCase):
    """The parts that need neither lupa nor the installed addon. `bis_engine.py check` covers the rest."""

    def test_load_order_stops_at_the_window_and_adds_enchants(self):
        toc = ("## Version: v1\n# comment\nCore.lua\nData\\Names_zhTW.lua [AllowLoadTextLocale zhTW]\n"
               "Data\\Names_deDE.lua [AllowLoadTextLocale deDE]\nFrames.xml\nUI.lua\nEnchantsView.lua\n")
        self.assertEqual(bis.load_order(toc), ["Core.lua", "Data/Names_zhTW.lua", "EnchantsView.lua"])
        with self.assertRaises(SystemExit):
            bis.load_order("Core.lua\n")

    def test_every_published_score_is_read(self):
        guide, table = bis.GUIDE.read_text(encoding="utf-8"), bis.TABLE.read_text(encoding="utf-8")
        rows = list(bis.published(guide, table))
        self.assertEqual({row[:2] for row in rows}, {(w, s) for w in ("技能表", "過渡裝", "真幣") for s in ("prot", "holy")})
        self.assertIn(("過渡裝", "prot", 58, 10280, "防衛者之海蛇腿鎧", 56.3), rows)
        self.assertIn(("真幣", "prot", 60, 272440, "防衛者抓握穩定器", 39.6), rows)
        budget = guide[guide.index('aria-labelledby="budget"'):]
        cells = re.findall(r"<td>\d+\.\d</td>", budget[:budget.index("</table>")])
        self.assertEqual(sum(row[0] == "過渡裝" and row[2] == 58 for row in rows) * 2, len(cells))

    def test_every_enchant_score_is_read(self):
        guide, table = bis.GUIDE.read_text(encoding="utf-8"), bis.TABLE.read_text(encoding="utf-8")
        rows = list(bis.published_enchants(guide, table))
        self.assertEqual({row[:2] for row in rows}, {(w, s) for w in ("附魔頁", "附魔技能表") for s in ("prot", "holy")})
        self.assertIn(("附魔頁", "prot", "wrist", 13931, 20.6), rows)
        self.assertIn(("附魔頁", "holy", "hands", 13948, 8.4), rows)
        self.assertIn(("附魔技能表", "prot", "feet", 279258, 39.8), rows)
        self.assertEqual(sum(row[0] == "附魔頁" for row in rows), guide.count("data-enchant="))
        page = {row[1:4]: row[4] for row in rows if row[0] == "附魔頁"}
        skill = {row[1:4]: row[4] for row in rows if row[0] == "附魔技能表"}
        self.assertEqual(page, {key: skill.get(key) for key in page})

    def test_protection_enchant_reagents_match_the_skill_and_shopping_list(self):
        guide, table = bis.GUIDE.read_text(encoding="utf-8"), bis.TABLE.read_text(encoding="utf-8")
        # Battle.net zh_TW recipes 51809, 11383, 7657, 54423 and 54449, keyed here by spell ID.
        recipes = {
            1219587: ("back", {"強效不滅精華": 3, "幻影之塵": 9, "火焰精華": 1}),
            20015: ("back", {"幻影之塵": 8}),
            13746: ("back", {"幻象之塵": 1}),
            1249060: ("neck", {"強效虛空精華": 8, "大塊強光碎片": 2, "夢境之塵": 2, "天藍染料": 2, "洋紅染料": 2}),
            1248665: ("wrist", {"大塊魔光碎片": 3}),
        }
        for spell, (slot, reagents) in recipes.items():
            with self.subTest(spell=spell):
                token = f'data-enchant="prot/{slot}/{spell}"'
                self.assertEqual(guide.count(token), 1)
                row = guide.split(token)[1].split("</tr>")[0]
                line = next(line for line in table.splitlines() if f"`{spell}`" in line and line.startswith("| "))
                expected = [(name, str(qty)) for name, qty in reagents.items()]
                self.assertCountEqual(re.findall(r'data-ah="([^"]+)">\1</span>&nbsp;×(\d+)', row), expected)
                self.assertCountEqual(re.findall(r'([^ 、|]+) ×(\d+)', line), expected)

    def test_both_presets_have_separate_gear_and_totals(self):
        guide = bis.GUIDE.read_text(encoding="utf-8")
        sets = {(preset, spec): (items, total) for preset, spec, items, total in bis.published_sets(guide)}
        self.assertEqual(len(sets), 4)
        for items, total in sets.values():
            self.assertEqual(items.total(), 17)
            self.assertGreater(float(total), 0)
        holy = sets["preraid", "holy"][0]
        self.assertIn(("offhand", 17718), holy)
        self.assertIn(("offhand", 279262), sets["t1", "holy"][0])
        self.assertNotIn(("offhand", 279262), holy)
        self.assertIn(("hands", 226990), sets["preraid", "prot"][0])
        self.assertIn(("hands", 226982), holy)
        changes = guide.split('aria-labelledby="holy-changes"', 1)[1].split("</table>", 1)[0]
        rows = changes.split("<tbody>")[1].split("</tr>")[:-1]
        expected = {"肩部": ("shoulder", 18720, 19050), "胸部": ("chest", 250601, 280027),
                    "手腕": ("wrist", 13969, 226977), "腰部": ("waist", 226978, 18405),
                    "戒指Ⅰ": ("finger", 13178, 16058), "飾品Ⅱ": ("trinket", 18371, 13968)}
        self.assertEqual(len(rows), len(expected))
        for row in rows:
            slot, old, new = expected.pop(re.search(r'scope="row">([^<]+)<', row)[1])
            self.assertEqual(re.findall(r'item=(\d+)"', row), [str(old), str(new)])
            self.assertEqual(re.findall(r"<small>(\d+)</small>", row), [str(old), str(new)])
            self.assertNotIn((slot, old), holy)
            self.assertIn((slot, new), holy)

    def test_raid_alternatives_do_not_require_personal_raid_progress(self):
        guide = bis.GUIDE.read_text(encoding="utf-8")
        for spec, expected in (("prot", {22383, 279247}), ("holy", {11832, 13968, 279262, 279248})):
            section = guide.split(f'<section class="gear-list" id="{spec}"', 1)[1].split("</section>", 1)[0]
            picks = [int(re.search(r'item=(\d+)"', row)[1]) for row in section.split("</li>") if "<li data-pre>" in row]
            self.assertCountEqual(picks, expected)

    def test_set_check_catches_dropped_rings_and_wrong_totals_but_ignores_order(self):
        guide = bis.GUIDE.read_text(encoding="utf-8")
        expected = {(spec, preset): ([(slot, item, "", 0) for slot, item in reversed(list(items.elements()))],
                                     float(total))
                    for preset, spec, items, total in bis.published_sets(guide)}

        class Fake:
            def set(self, spec, preset):
                return expected[spec, preset]

        self.assertEqual(bis.check_sets(Fake(), guide), [])
        with self.assertRaisesRegex(SystemExit, "團本前戒指"):
            list(bis.published_sets(guide.replace('item=22334"', 'item="')))
        wrong = guide.replace('item=22334"', 'item=13178"')
        wrong = wrong.replace('data-set-total="preraid/holy">', 'data-set-total="preraid/holy">9')
        issues = bis.check_sets(Fake(), wrong)
        self.assertEqual(len(issues), 3)
        for key in ("22334", "13178", "總分"):
            self.assertTrue(any(key in issue for issue in issues))

    def test_offers_must_beat_owned_gear_and_cheaper_listings(self):
        scores = {1: (30, "finger"), 2: (50, "finger"), 3: (31, "finger"), 4: (40, "finger"), 5: (35, "finger"),
                  6: (None, None), 7: (99, "finger")}

        class Fake:
            def score(self, item, spec, level, bonus):
                return scores[item]

        def offer(item, price, req=50):
            return {"id": item, "name": str(item), "price": price, "req": req, "units": 1, "price_source": "api"}

        data = {"owned": [{"id": 1, "name": "1", "where": "equipped"}, {"id": 2, "name": "2", "where": "bankTabs"}],
                "offers": [offer(4, 300), offer(3, 100), offer(5, 400), offer(6, 1), offer(7, 1, req=60),
                           dict(offer(2, 50), owned_unique=True)]}
        found, unscored = bis.bargains(Fake(), data, "holy", 59)
        # The second ring slot holds the 30-point ring; 35 costs more than 40.
        self.assertEqual(found["finger"][0], (30, "1"))
        self.assertEqual([row[0] for row in found["finger"][1]], [31, 40])
        self.assertEqual(unscored, [(None, "6")])


if __name__ == "__main__":
    unittest.main()
