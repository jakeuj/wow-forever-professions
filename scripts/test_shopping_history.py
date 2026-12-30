import datetime
import unittest

from shopping_history import evidence, recipes, samples, update, variants


class HistoryTest(unittest.TestCase):
    def test_sampling_excludes_gaps_and_sold(self):
        series = [[1, 50], [4, None], [6, 60]]
        self.assertEqual(list(samples(series, [2, 3, 4, 5, 7])), [(2, 50), (3, 50), (7, 60)])
        hour = 490000
        prices = [[hour + n * 6, n + 1] for n in range(12)]
        self.assertEqual(evidence(prices, (1, hour))[:4], [1, 6.5, 4, 12])
        self.assertIsNone(evidence(prices[:11], (1, hour))[2])
        self.assertIsNone(evidence([[hour + n, 5] for n in range(12)], (5, hour))[2])

    def test_variant_replay_and_permanent_low(self):
        def row(item, bonus, price):
            return {"item": {"id": item, "bonus_lists": bonus}, "buyout": price}
        exact = variants([row(10, [888], 60), row(10, [888], 50), row(10, [889], 48), row(11, [], 20)])
        self.assertEqual(exact, {"10/888": [50, 2], "10/889": [48, 1]})
        state = {}

        def process(hour, offers, data):
            return update({"hours": [hour], "items": data},
                          {"updatedAt": datetime.datetime.fromtimestamp(hour * 3600, datetime.timezone.utc).isoformat(),
                           "variants": offers}, state)["stats"]

        for _ in range(2):
            result = process(490000, exact, {"10": [3, [[489000, 30], [490000, 48]]]})
            self.assertEqual(result["10/888"][:4], [50, 50, None, 1])
            self.assertEqual(result["10"][5], 30)
        old = process(493000, {}, {"10": [1, [[493000, 90]]]})
        self.assertEqual(old["10"][5], 30)
        self.assertEqual(old["10/888"][5], 50)
        self.assertIsNone(old["10/888"][0])

    def test_crafting_supplies(self):
        data = recipes()
        self.assertIn([12753, 4], data["products"]["18511"][0][3])
        self.assertIn([14341, 3], data["products"]["279258"][0][3])
        self.assertGreater(data["npc"]["14341"][0], 0)
