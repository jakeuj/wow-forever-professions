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
        self.assertIn(("附魔技能表", "prot", "feet", 279258, 39.8), rows)
        self.assertEqual(sum(row[0] == "附魔頁" for row in rows), guide.count("data-enchant="))
        page = {row[1:4]: row[4] for row in rows if row[0] == "附魔頁"}
        skill = {row[1:4]: row[4] for row in rows if row[0] == "附魔技能表"}
        self.assertEqual(page, {key: skill.get(key) for key in page})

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
