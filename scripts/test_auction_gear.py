import datetime
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
import auctionator_prices as ap  # noqa: E402
from auction_gear import (RET_LEVELING, SPECS, api_listings, confirmed_randoms, link_info, parse_tooltip,  # noqa: E402
                          pick, ret_weights, scan_listings, score, spec_weights, tooltip_gear)
from gear_vendor_prices import gear_cost, tooltip_vendor_sell  # noqa: E402

# Shapes copied from Wowhead Forever tooltips (2026-11-30): a random-suffix two-hander
# fetched with ?bonus=, and a ring whose required level follows a \x08 control character.
WEAPON = {
    "name": "閃光雙手劍", "quality": 2,
    "tooltip": '<table><tr><td><b class="q2">閃光雙手劍 猛虎之</b><span class="q"><br>物品等級：<!--ilvl-->44</span>'
               '<table width="100%"><tr><td>雙手</td><th><!--scstart2:8--><span class="q1">劍</span><!--scend--></th></tr></table>'
               '<table width="100%"><tr><td><span><!--dmg-->94 - 141傷害</span></td><th>速度 <!--spd-->2.80</th></tr></table>'
               '<!--dps-->（每秒傷害41.96）<br><span><!--stat4-->+10 力量</span><br><span><!--stat3-->+9 敏捷</span>'
               '<br>耐久: 85 / 85</td></tr></table><table><tr><td>需要等級 <!--rlvl-->39<br>'
               '<span class="q2">命中率： 向目標射出一支暗影箭，對其造成161至301點暗影傷害。</span></td></tr></table>',
}
RING = {
    "name": "突擊指環", "quality": 3,
    "tooltip": '<table><tr><td><b class="q3">突擊指環</b><br>唯一<table width="100%"><tr><td>手指</td><th></th></tr></table>'
               '<span><!--stat7-->+7 耐力</span><br><span><!--stat6-->+5 精神</span></td></tr></table>'
               '<table><tr><td>\x08需要等級 39<br><span class="q2">裝備：+<!--rtg38-->20點攻擊強度。</span></td></tr></table>',
}
BACKBREAKER = {
    "name": "斷脊者", "quality": 2,
    "tooltip": '<b class="q2">斷脊者 導魔師之</b><br>物品等級：<!--ilvl-->56<br>'
               '<!--dmg-->107 - 162傷害<br>速度 <!--spd-->3.10<br>'
               '<!--dps-->（每秒傷害43.39）<br>+18 耐力<br>+12 精神<br>需要等級 51<br>'
               '裝備：使魔法法術和效果造成的傷害和治療效果最多提高48點。',
}

# A Forever-new quest reward missing from DungeonsForeverGear's table (2026-12-07): the bind text
# and the slot join into one line, the subclass follows. The shield writes 盾, the table 盾牌.
TREADS = {
    "name": "[Worgbinder's Treads]", "quality": 3,
    "tooltip": '<table><tr><td><b class="q3">[Worgbinder\'s Treads]</b><span class="q"><br>物品等級：<!--ilvl-->45</span>'
               '<br>拾取後綁定<table width="100%"><tr><td>腳</td><th><span class="q1">板甲</span></th></tr></table>'
               '<span><!--amr-->330護甲</span><br><span><!--stat4-->+10 力量</span><br><span><!--stat5-->+15 智力</span>'
               '<br>耐久: 65 / 65</td></tr></table><table><tr><td>需要等級 <!--rlvl-->40<br></td></tr></table>',
}
SHIELD = {
    "name": "暮光屏障", "quality": 2,
    "tooltip": '<table><tr><td><b class="q2">暮光屏障</b><span class="q"><br>物品等級：<!--ilvl-->46</span>'
               '<br>拾取後綁定<table width="100%"><tr><td>副手</td><th><span class="q1">盾</span></th></tr></table>'
               '<span><!--amr-->1436護甲</span><br>21格擋<br><span><!--stat4-->+9 力量</span></td></tr></table>',
}


class TooltipTest(unittest.TestCase):
    def test_vendor_price_uses_the_sell_line_and_all_coin_types(self):
        tooltip = '<div>材料: <span class="moneygold">8</span></div><div class="whtt-sellprice">售價: ' \
                  '<span class="moneygold">1</span> <span class="moneysilver">23</span> ' \
                  '<span class="moneycopper">63</span></div>'
        self.assertEqual(gear_cost(49977, tooltip_vendor_sell(tooltip)),
                         {"buyoutCopper": 49977, "vendorSellCopper": 12363, "netCostCopper": 37614})
        self.assertIsNone(tooltip_vendor_sell('<span class="moneygold">8</span>'))

    def test_candidates_keep_holy_damage_and_conditional_set_text_separate(self):
        item = parse_tooltip({"tooltip": "裝備：使神聖法術和效果所造成的傷害最多提高13點。<br>"
                                         "(2) 組合 : 使你的命中率提高1%。"}, include_tooltip=True)
        self.assertEqual(item["stats"], {"HOLY": 13})
        self.assertIn("(2) 組合", item["tooltip"][1])

    def test_random_suffix_weapon(self):
        item = parse_tooltip(WEAPON)
        self.assertEqual(item["name"], "猛虎之閃光雙手劍")
        self.assertEqual((item["req"], item["dps"]), (39, 41.96))
        self.assertEqual(item["stats"], {"STR": 10, "AGI": 9})
        self.assertEqual(len(item["effects"]), 1)  # the on-hit proc is listed, not scored

    def test_backbreaker_uses_the_damage_for_its_caster_suffix(self):
        item = parse_tooltip(BACKBREAKER, include_tooltip=True, item_id=15264, bonus=(12909,))
        self.assertAlmostEqual(item["dps"], 100 / 3.1, places=2)
        self.assertEqual(item["stats"], {"STA": 18, "SPI": 12, "SP": 48})
        self.assertIn("80 - 120傷害", item["tooltip"])
        self.assertIn("（每秒傷害32.26）", item["tooltip"])
        weights, _ = ret_weights(51)
        self.assertLess(score(item, weights, "Two-Hand"), 563.8)  # equipped Stoneraven

    def test_caster_damage_correction_requires_a_matching_weapon(self):
        physical = parse_tooltip(BACKBREAKER, item_id=15264, bonus=(12722,))
        self.assertEqual(physical["dps"], 43.39)
        self.assertIsNotNone(parse_tooltip(RING, item_id=13095, bonus=(12909,)))
        other_level = dict(BACKBREAKER, tooltip=BACKBREAKER["tooltip"].replace("-->56", "-->57"))
        self.assertIsNone(parse_tooltip(other_level, item_id=15264, bonus=(12909,)))

    def test_required_level_after_control_character_and_equip_ap(self):
        item = parse_tooltip(RING)
        self.assertEqual(item["req"], 39)
        self.assertEqual(item["stats"], {"STA": 7, "SPI": 5, "AP": 20})
        self.assertEqual(item["effects"], [])

    def test_weapon_dps_counts_only_in_weapon_slots(self):
        item = parse_tooltip(WEAPON)
        weights, _ = spec_weights(SPECS["ret"], 40)
        stats = weights["STR"] * 10 + weights["AGI"] * 9
        self.assertEqual(score(item, weights, "Two-Hand"), round(41.96 * weights["DPS"] + stats, 1))
        self.assertEqual(score(item, weights, "Back"), round(stats, 1))

    def test_holy_damage_mana_regen_and_hit_chance_are_scored(self):
        item = parse_tooltip({"tooltip": "裝備：使神聖法術和效果所造成的傷害最多提高33點。<br>每5秒回覆 +5 法力值<br>"
                                         "裝備：使你的命中機率提高2.0%。"})
        self.assertEqual(item["stats"], {"HOLY": 33, "MP5": 5, "HIT": 2.0})
        self.assertEqual(item["effects"], [])


    def test_slot_and_subclass_for_items_the_gear_table_lacks(self):
        self.assertEqual(tooltip_gear(TREADS), ("Feet", "板甲", 40))
        self.assertEqual(tooltip_gear(SHIELD), ("Shield", "盾牌", 0))
        self.assertEqual(tooltip_gear(WEAPON), ("Two-Hand", "雙手劍", 39))
        self.assertEqual(tooltip_gear(RING)[::2], ("Finger", 39))
        self.assertIsNone(tooltip_gear({"tooltip": "<b class=\"q1\">神聖符印</b><br>最大叠加: 5"}))
        self.assertIsNone(tooltip_gear({}))


class RetWeightsTest(unittest.TestCase):
    def test_checkpoint_keeps_sixtysim_ratios_with_strength_as_two_ap(self):
        weights, source = ret_weights(45)
        self.assertEqual(weights["STR"], 2)
        self.assertAlmostEqual(weights["INT"], 2 * RET_LEVELING[45]["INT"] / RET_LEVELING[45]["STR"], places=3)
        # The sims count hit and crit rating; tooltips show percent (10 hit or 14 crit rating = 1 %).
        self.assertAlmostEqual(weights["HIT"], 10 * 2 * RET_LEVELING[45]["HIT"] / RET_LEVELING[45]["STR"], places=2)
        self.assertAlmostEqual(weights["CRIT"], 14 * 2 * RET_LEVELING[45]["CRIT"] / RET_LEVELING[45]["STR"], places=2)
        self.assertAlmostEqual(weights["DPS"], 14 * weights["AP"], places=2)
        self.assertIn("45 級", source)

    def test_levels_between_checkpoints_interpolate(self):
        low, high, mid = (ret_weights(level)[0] for level in (45, 50, 48))
        self.assertTrue(min(low["SP"], high["SP"]) < mid["SP"] < max(low["SP"], high["SP"]))
        self.assertIn("45–50 級內插", ret_weights(48)[1])
        self.assertEqual(ret_weights(5)[0], ret_weights(10)[0])

    def test_level_sixty_uses_raid_ep(self):
        weights, source = ret_weights(60)
        self.assertEqual((weights["SP"], weights["INT"], weights["STR"]), (3.86, 3.0, 2))
        self.assertIn("MythicSim", source)
        self.assertEqual(spec_weights(SPECS["prot"], 60)[0], SPECS["prot"]["weights"])


class SourceTest(unittest.TestCase):
    def test_lowest_buyout_quantity_counts_ties_and_keeps_suffixes_separate(self):
        auctions = [{"item": {"id": 7475, "bonus_lists": [suffix]}, "buyout": price, "quantity": 1}
                    for suffix, price in [(1, 5000), (1, 4500), (1, 4500), (2, 4500), (1, 5500)]]
        response = (200, {}, json.dumps({"auctions": auctions}).encode())
        quantities = {}
        with patch("forever_api.get_token", return_value="test"), patch("forever_api.fetch", return_value=response):
            listings, _ = api_listings(quantities)
        self.assertEqual(listings[(7475, (1,))], [4500, 4])
        self.assertEqual(quantities, {(7475, (1,)): 2, (7475, (2,)): 1})

    def test_link_level_and_bonus(self):
        self.assertEqual(link_info("|cnIQ3:|Hitem:7719::::::::40:1486::1::1:28:5247:::::|h[狂暴者頭盔]|h|r"),
                         (7719, 40, (), "狂暴者頭盔"))
        self.assertEqual(link_info("|cnIQ2:|Hitem:9966::::::::40:1486:::1:12733::::::|h[能量之雕花鎧甲]|h|r"),
                         (9966, 40, (12733,), "能量之雕花鎧甲"))

    def test_scan_listings_keep_suffixes_and_the_scan_day(self):
        stamp = datetime.datetime(2026, 11, 30, 15, 15).timestamp()
        day = (datetime.date(2026, 11, 30) - ap.DAY0).days
        prices = {
            "13095": {"m": 49900, "a": {str(day): 3}},
            "15250": {"m": 6900, "a": {str(day): 9}},  # every suffix lumped together
            "gr:15250:8": {"m": 6900, "a": {str(day): 1}},
            "gr:15250:99": {"m": 5000, "a": {str(day): 1}},  # suffix Auctionator's table lacks
            "7922": {"m": 5900, "a": {str(day - 1): 3}},  # not seen on the scan's day
        }
        rows = scan_listings(prices, stamp, {8: 12723})
        self.assertEqual(rows, {(13095, ()): [49900, 3], (15250, (12723,)): [6900, 1]})

    def test_same_visit_snapshot_drops_items_sold_since_an_earlier_scan(self):
        stamp = datetime.datetime(2026, 11, 30, 17, 47).timestamp()
        day = str((datetime.date(2026, 11, 30) - ap.DAY0).days)
        prices = {
            "13095": {"m": 49900, "a": {day: 3}},  # seen at 15:15, gone by 17:47
            "13132": {"m": 34400, "a": {day: 6}},
            "gr:15250:8": {"m": 6900, "a": {day: 4}},
        }
        rows = scan_listings(prices, stamp, {8: 12723}, present={13132: 5, 15250: 2})
        self.assertEqual(rows, {(13132, ()): [34400, 5], (15250, (12723,)): [6900, 2]})

    def test_which_suffixes_are_still_listed(self):
        stamp = datetime.datetime(2026, 11, 30, 18, 3).timestamp()
        day = str((datetime.date(2026, 11, 30) - ap.DAY0).days)
        suffixes = {10: 12725, 12: 12727, 17: 12732, 18: 12733}
        prices = {
            # Five suffixes seen today and five units listed: all still up.
            "12023": {"m": 9700}, "gr:12023:12": {"m": 18798, "a": {day: 1}}, "gr:12023:10": {"m": 9700, "a": {day: 4}},
            # One unit left at 25599: the of Strength one; the of the Boar at 26000 sold.
            "9919": {"m": 25599}, "gr:9919:17": {"m": 25599, "a": {day: 1}}, "gr:9919:10": {"m": 26000, "a": {day: 1}},
            # Three units, four suffixes at the same price: cannot tell which sold.
            "7491": {"m": 29900}, **{f"gr:7491:{i}": {"m": 29900, "a": {day: 1}} for i in (10, 12, 17, 18)},
        }
        sure = confirmed_randoms(prices, stamp, suffixes, {12023: 5, 9919: 1, 7491: 3})
        self.assertEqual(sure, {12023: {(12727,), (12725,)}, 9919: {(12732,)}})

    def test_newer_source_wins_unless_forced(self):
        local, remote = {"at": 200}, {"at": 100}
        self.assertEqual(pick(local, remote, "auto"), (local, remote))
        self.assertEqual(pick(local, {"at": 300}, "auto")[0]["at"], 300)
        self.assertEqual(pick(local, remote, "api"), (remote, local))
        self.assertEqual(pick(None, remote, "auto"), (remote, None))


if __name__ == "__main__":
    unittest.main()
