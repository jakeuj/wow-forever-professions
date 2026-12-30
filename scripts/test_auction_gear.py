import datetime
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
import auctionator_prices as ap  # noqa: E402
import auction_gear as gear  # noqa: E402
import leveling_bis  # noqa: E402
from auction_gear import (RET_LEVELING, SPECS, api_listings, character_weights, compare_equipped,  # noqa: E402
                          confirmed_randoms, link_info, parse_tooltip, pick, ret_weights, scan_listings, speed_score,
                          score, spec_weights, tooltip_gear)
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
        self.assertTrue(item["unique"])
        self.assertEqual(item["req"], 39)
        self.assertEqual(item["stats"], {"STA": 7, "SPI": 5, "AP": 20})
        self.assertEqual(item["effects"], [])

    def test_weapon_dps_counts_only_in_weapon_slots(self):
        item = parse_tooltip(WEAPON)
        weights, _ = spec_weights(SPECS["ret"], 40)
        stats = weights["STR"] * 10 + weights["AGI"] * 9
        self.assertEqual(score(item, weights, "Two-Hand"), round(41.96 * weights["DPS"] + stats, 2))
        self.assertEqual(score(item, weights, "Back"), round(stats, 2))

    def test_weapon_speed_and_shield_block(self):
        item = parse_tooltip(WEAPON)
        weights = {"DPS": 10, "SPEED": 5, "SPEED_REF": 3.3}
        self.assertEqual(score(item, weights, "Two-Hand"), 394.6)
        self.assertEqual(score(item, weights, "Back"), 0)
        self.assertEqual(score(parse_tooltip(SHIELD), {"BLOCKV": 2}, "Shield"), 42)

    def test_level_60_weapon_speed_follows_the_addon_curve(self):
        weights = {"SPEED": -14.05, "SPEED_REF": 1.8, "SPEED_FAST_A": 73.99, "SPEED_FAST_B": 207.7,
                   "SPEED_SLOW_A": -38.42, "SPEED_SLOW_B": -63.69, "SPEED_SLOW_C": -78.59}
        for speed, expected in ((1.8, 0), (2.2, -38.42), (2.4, -51.055), (2.6, -63.69), (3.4, -93.49), (1.6, 36.995)):
            self.assertAlmostEqual(speed_score(speed, weights), expected, places=2, msg=str(speed))
        self.assertAlmostEqual(speed_score(2.4, {"SPEED": 5, "SPEED_REF": 2.2}), 10)

    def test_split_healing_and_bonus_armor_do_not_double_count(self):
        item = parse_tooltip({"tooltip": "31護甲<br>+50 點護甲<br>裝備：治療效果提高最多13點，法術傷害提高最多5點。"})
        weights = {"SP": 2, "DMG": 1, "HEAL": 0.1, "ARMOR": 1, "BARMOR": 2}
        self.assertEqual(score(item, weights, "Back"), 137.3)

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


class LevelingBisTest(unittest.TestCase):
    def setUp(self):
        self.addons = Path(self.enterContext(tempfile.TemporaryDirectory()))
        folder = self.addons / "ForeverLevelingBiS"
        (folder / "Data").mkdir(parents=True)
        (folder / "ForeverLevelingBiS.toc").write_text("## Version: vTest\n", encoding="utf-8")
        self.model = folder / "Data/ModelWeights.lua"
        self.model.write_text("""local _, ns = ...
ns.ModelWeights = { PALADIN = {
    holy = { brackets = { { upTo = 60, stats = { int = 1.56, spi = 0.77, splheal = 1, splpwr = 1 } } } },
    retribution = { brackets = {
        { upTo = 49, stats = { str = 2 } },
        { upTo = 54, stats = { str = 3, hitPct = 15, speed = 4 }, speedRef = { speed = 3.5 } },
        { upTo = 59, stats = { str = 4 } },
        { upTo = 60, stats = { str = 5 } },
    } },
    protection = { brackets = {
        { upTo = 49, stats = { sta = 1 } },
        { upTo = 54, stats = { armor = 0.05, sta = 1.13, int = 1.48, defrtng = 0.88, splpwr = 1.02 },
          surv = { sta = 1, spldmg = 0.1 }, threatShare = 0.45 },
    } },
} }""", encoding="utf-8")
        self.save = self.addons / "ForeverLevelingBiS.lua"

    def weights(self, spec, level):
        return character_weights(self.addons, [self.save.with_name("Syndicator.lua")], "測試 角色", spec, level)

    def test_holy_uses_healing_and_ignores_separate_spell_damage(self):
        w, source, _ = self.weights("holy", 60)
        self.assertIn("vTest", source)
        self.assertEqual((w["HIT"], w["CRIT"]), (0, 6))
        item = {"armor": 0, "stats": {"INT": 8, "SPI": 6, "HEAL": 98, "SP": 33}}
        self.assertEqual(score(item, w, "One-Hand"), 115.1)
        self.assertEqual(score({"armor": 0, "stats": {"INT": 6, "SP": 94}}, w, "Main Hand"), 103.36)

    def test_brackets_are_inclusive_and_percentages_are_not_rating(self):
        self.assertEqual([self.weights("ret", lv)[0]["STR"] for lv in (1, 49, 50, 52, 54, 55, 59, 60)],
                         [2, 2, 3, 3, 3, 4, 4, 5])
        w, source, unit = self.weights("ret", 52)
        self.assertEqual((w["HIT"], w["SPEED_REF"]), (15, 3.5))
        self.assertIn("vTest 50–54 級", source)
        self.assertIn("Forever Leveling BiS", unit)

    def test_equipped_cloak_comparison_matches_level_52_tooltip(self):
        w, source, _ = self.weights("prot", 52)
        self.assertIn("傷害 45%", source)
        old = parse_tooltip({"tooltip": "31護甲<br>+5 耐力<br>+8 智力<br>裝備：傷害和治療效果最多提高4點。"})
        new = parse_tooltip({"tooltip": "32護甲<br>+9 耐力<br>裝備：防禦提高3點。<br>裝備：傷害和治療效果最多提高4點。"})
        worn = dict(old, slot="Back", id=14280, where="equipped", score=score(old, w, "Back"))
        candidate = dict(new, slot="Back", id=14292, where="bags", score=score(new, w, "Back"))
        compare_equipped([worn, candidate, dict(worn, where="bankTabs", score=50)], [])
        self.assertEqual((worn["score"], candidate["score"]), (23.12, 18.49))
        self.assertEqual(candidate["vs_equipped"]["percent"], -20.0)
        self.assertEqual(candidate["vs_equipped"]["gain"], -4.63)

    def test_saved_tank_share_applies_only_to_the_matching_character(self):
        self.save.write_text('''ForeverLevelingBiSDB = { chars = {
            ["另一 角色-"] = { tankShare = { ["PALADIN:protection"] = 0.5 } },
            ["測試 角色-"] = { tankShare = { ["PALADIN:protection"] = 0.30 } },
        } }''', encoding="utf-8")
        w, source, _ = self.weights("prot", 52)
        self.assertIn("傷害 30%", source)
        self.assertAlmostEqual(w["STA"], (1.13 + 10/11) / (1 + 1/11))
        self.assertAlmostEqual(w["INT"], 1.48 / (1 + 1/11))

    def test_custom_profiles_and_explicit_off_spec_default(self):
        self.save.write_text('''ForeverLevelingBiSDB = {
            chars = { ["測試 角色-"] = { spec = "protection", tankShare = { ["PALADIN:protection"] = 0.3 },
                offSpecs = { { spec = "retribution", setup = "twohand" } } } },
            weightProfiles = { sets = {
                ["PALADIN:protection:shield"] = { picked = "p", list = {
                    { id = "p", brackets = { { upTo = 60, stats = { sta = 9 } } } } } },
                ["PALADIN:retribution:twohand"] = { picked = "r", list = {
                    { id = "r", brackets = { { upTo = 60, stats = { str = 99 } } } } } }
            } }
        }''', encoding="utf-8")
        w, source, _ = self.weights("prot", 52)
        self.assertEqual(w, {"STA": 9})
        self.assertIn("自訂", source)
        self.assertEqual(self.weights("ret", 52)[0]["STR"], 3)

    def test_broken_installation_is_explicitly_labelled(self):
        self.model.write_text("ns.ModelWeights = {", encoding="utf-8")
        w, source, unit = self.weights("prot", 52)
        self.assertIn("備援", source)
        self.assertEqual(unit, "坦度分")
        self.assertEqual(w, SPECS["prot"]["weights"])


class BisItemTest(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.addons = self.root / "_forever_/Interface/AddOns"
        addon = self.addons / "ForeverLevelingBiS"
        self.data = addon / "Data"
        self.data.mkdir(parents=True)
        self.saved = self.root / "ForeverLevelingBiS.lua"
        (addon / "ForeverLevelingBiS.toc").write_text("## Version: v1.16.2\n", encoding="utf-8")
        self.table("ModelWeights", """{ PALADIN = { retribution = { brackets = {
            { upTo = 54, stats = { str = 2.42, agi = 2.17, sta = 0.35, atkpwr = 1,
              dps = 14.13, speed = 8.11 }, speedRef = { speed = 3.45 } }
        } } } }""")
        self.table("Items", """{
            [17766] = { quality = 3, reqLevel = 49, weapon = { dps = 46.47, speed = 3.4 } },
            [13003] = { weapon = { dps = 48.12, speed = 3.2 }, stats = { str = 16, agi = 17, sta = 16 } },
            [3] = { stats = { sta = 2 } },
            [15264] = { class = 2, subclass = 5, quality = 2, itemLevel = 56, rand = 1,
                    weapon = { speed = 3.1, dps = 43.39, cdps = 32.26 } },
        }""")
        self.table("ItemEffects", """{
            [17766] = { PALADIN = { retribution = { atkpwr = 123.2 } } },
            [3] = { levelScale = "test", PALADIN = { protection = { spldmg = 8, offHand = { spldmg = 99 } } } },
        }
ns.EffectLevelScales = { test = { 0.25, 0.5, 1 } }""")
        self.table("ModelEffects", "{ [3] = { PALADIN = { protection = { spldmg = 2, sta = 4 } } } }")
        self.table("Overrides", """{ [3] = { stats = { sta = 5 } }, [5] = { notTank = true },
            [6] = { pvpEffects = { PALADIN = { holypvp = { scale = 2 / 3 } } } }, -- a constant fraction
            [7] = { pvpEffects = { SHAMAN = { enhancementpvp = { scale = 1 / 0.6 } } } }, [8] = false }""")
        self.table("Tables", """{ [1] = { 12909 } }
ns.Suffixes = { [12909] = { stats = { sta = 7601, splpwr = 20000 }, caster = true } }
ns.StatBudget = { [56] = { [2] = {24, 18, 12} } }""", "SuffixTrees")
        self.table("Names_zhTW", '{ item = { [17766] = "瑟萊德絲公主的節杖" } }', "LocalNames")

    def table(self, file, contents, key=None):
        (self.data / (file + ".lua")).write_text(f"ns.{key or file} = {contents}", encoding="utf-8")

    def items(self, spec="ret", level=52):
        return leveling_bis.ItemData(self.addons, self.saved, "測試 角色", spec, level)

    def test_owned_unique_ring_is_priced_but_never_replaces_the_other_ring(self):
        path = self.addons / "DungeonsForeverGear/Core/Data/zhTW/Data_Gear.lua"
        path.parent.mkdir(parents=True)
        path.write_text(''.join(f'{{{i},"test",{4 << 26},""}},\n' for i in (2246, 12016)), encoding="utf-8")
        self.table("Items", "{ [2246] = {unique=true, stats={str=11}}, [12016] = {stats={str=1}} }")
        tips = {(i, ()): {"quality": 4, "name": str(i), "tooltip": "需要等級 39"} for i in (2246, 12016)}
        args = SimpleNamespace(spec="ret", level=52, character="測試-角色", source="api",
                               character_source="api", root=self.root, cache=self.root, workers=1,
                               ahead=0, below=52, top=3, candidates=True)
        who = {"class": "PALADIN", "at": 100, "level": 52, "items": [(2246, (), 52, "equipped"),
                                                                    (12016, (), 52, "equipped")]}
        with (patch.object(gear, "api_character", return_value=who),
              patch.object(gear, "api_listings", return_value=({(2246, ()): (800000, 3)}, 100)),
              patch.object(gear, "fetch_all", return_value=tips)):
            [offer] = gear.analyze(args)["offers"]
            self.assertTrue(offer["owned_unique"])
            self.assertNotIn("vs_equipped", offer)
            self.assertNotIn("vs_owned", offer)
            args.candidates = False
            self.assertEqual(gear.analyze(args)["slots"][0]["now"], [])
            self.table("Items", "{ [2246] = {stats={str=11}}, [12016] = {stats={str=1}} }")
            self.assertEqual(gear.analyze(args)["slots"][0]["now"][0]["id"], 2246)

    def test_level_52_scepter_beats_axe_in_tooltip_and_shopping_list(self):
        path = self.addons / "DungeonsForeverGear/Core/Data/zhTW/Data_Gear.lua"
        path.parent.mkdir(parents=True)
        path.write_text('[2] = {{5,"雙手錘"},{1,"雙手斧"}},\n' +
                        ''.join(f'{{{i},"test",{(21 << 26) + (sub << 19)},""}},\n'
                                for i, sub in [(17766, 5), (13003, 1)]), encoding="utf-8")
        tips = {(17766, ()): {"quality": 3, "name": "[Scepter]", "tooltip":
                "每秒傷害46.47<br>速度 3.4<br>需要等級 49<br>擊中時可能造成傷害"},
                (13003, ()): {"quality": 3, "name": "亞歷山大的戰斧", "tooltip":
                "每秒傷害48.13<br>速度 3.2<br>需要等級 51"}}
        args = SimpleNamespace(spec="ret", level=None, character="測試-角色", source="api",
                               character_source="api", root=self.root, cache=self.root, workers=1,
                               ahead=0, below=10, top=3, candidates=True)
        who = {"class": "PALADIN", "at": 100, "level": 52, "items": [(17766, (), 52, "equipped")]}
        with (patch.object(gear, "api_character", return_value=who),
              patch.object(gear, "api_listings", return_value=({(13003, ()): (85900, 1)}, 100)),
              patch.object(gear, "fetch_all", return_value=tips)):
            result = gear.analyze(args)
            [scepter], [axe] = result["owned"], result["offers"]
            self.assertEqual((scepter["score"], axe["score"]), (775.77, 740.87))
            self.assertEqual((scepter["effect_score"], scepter["stats"]), (123.2, {}))
            self.assertIn("特效已計 +123.2", gear.stat_text(scepter, "Two-Hand"))
            self.assertEqual(axe["vs_equipped"]["gain"], -34.9)
            self.assertEqual(axe["vs_equipped"]["tooltip_percent"], -4)
            who["items"] = [(17766, (), 52, "bags")]
            del tips[(17766, ())]  # The bag baseline survives a missing external tooltip.
            [axe] = gear.analyze(args)["offers"]
            self.assertNotIn("vs_equipped", axe)
            self.assertEqual(axe["vs_owned"]["name"], "瑟萊德絲公主的節杖")
            self.assertEqual(axe["vs_owned"]["gain"], -34.9)
            args.candidates = False
            [slot] = gear.analyze(args)["slots"]
            self.assertEqual((slot["baseline"], slot["now"]), (775.77, []))

    def test_model_and_proc_are_added_before_level_and_target_scaling(self):
        self.saved.write_text('ForeverLevelingBiSDB = { chars = { ["測試 角色-PvP"] = { target = "orc" } } }',
                              encoding="utf-8")
        self.table("TargetEffects", """{ types = {"orc"}, within = { orc = "humanoid" },
            items = { [3] = { {type = "humanoid", times = 2}, {type = "orc", stats = {sta = 1}} } } }""")
        data = self.items("prot", 2)
        self.assertEqual(data.missing, [])
        self.assertAlmostEqual(data.items[6]["pvpEffects"]["PALADIN"]["holypvp"]["scale"], 2 / 3)
        self.assertEqual(data.hidden, {8})
        self.assertFalse(data.allowed(5))
        weights = {"STA": 2, "DMG": 3}
        item = gear.scored_item({"tooltip": "+2 耐力"}, 3, (), "Trinket", weights, data)
        self.assertEqual(item["stats"], {"STA": 5})
        self.assertEqual(item["effect_stats"], {"DMG": 10, "STA": 5})
        self.assertEqual((item["effect_score"], item["score"]), (40, 50))
        self.assertEqual(self.items("ret")._effect_stats(17766), {"AP": 123.2})
        self.assertEqual(data._effect_stats(17766), {})

    def test_caster_suffix_uses_its_budget_and_reduced_dps_once(self):
        data = self.items()
        item = gear.scored_item(BACKBREAKER, 15264, (12909,), "Two-Hand",
                                {"DPS": 1, "STA": 1, "SP": 1}, data)
        self.assertEqual(item["stats"], {"STA": 18, "SP": 48})
        self.assertEqual((item["dps"], item["score"]), (32.26, 98.26))
        other = gear.scored_item({"tooltip": "+9 耐力"}, 15264, (12722,), "Two-Hand", {"STA": 1}, data)
        self.assertEqual((other["stats_source"], other["score"]), ("tooltip", 9))

    def test_missing_effect_file_is_visible_and_keeps_ordinary_stats(self):
        self.table("ItemEffects", "{")
        data = self.items()
        self.assertIn("ItemEffects", data.missing)
        item = gear.scored_item({"tooltip": "擊中時可能造成傷害"}, 17766, (), "Two-Hand", {"DPS": 1}, data)
        self.assertEqual(item["score"], 46.47)
        self.assertIn("＊", gear.stat_text(item, "Two-Hand"))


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
