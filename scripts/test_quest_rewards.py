import base64
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".agents/skills/wow-forever/scripts"))
from quest_rewards import (  # noqa: E402
    Questie, class_ok, faction_ok, parse_gear, parse_rewards, unpack_gear,
)


def pack(quality, ilvl, req, sub, armor, slot):
    return quality + ilvl * 8 + req * 2048 + sub * 524288 + armor * 16777216 + slot * 67108864


def line(kind, oid, field, cbor_bytes):
    return f"## X-{kind}-{oid}-{field}: {base64.b64encode(cbor_bytes).decode()}\n"


class GearTest(unittest.TestCase):
    def test_unpack_two_hand_axe(self):
        g = unpack_gear(pack(3, 48, 43, 1, 0, 21))
        self.assertEqual(g, {"quality": 3, "ilvl": 48, "req": 43, "subclass": 1, "class": 2, "slot": "Two-Hand"})

    def test_unpack_plate_head(self):
        g = unpack_gear(pack(2, 45, 0, 4, 1, 6))
        self.assertEqual((g["class"], g["subclass"], g["slot"]), (4, 4, "Head"))

    def test_parse_gear_items_and_subclasses(self):
        text = ('  sub = {\n'
                '    [2] = { {0,"單手斧"}, {1,"雙手斧"} },\n'
                '    [4] = { {3,"鎖甲"}, {4,"板甲"} },\n'
                '  },\n'
                '  items = {\n'
                '    {13018,"劊子手之斧",123,"inv_axe_24"}, {10711,"龍血項鍊",456,"inv_jewelry"},\n')
        items, subs = parse_gear(text)
        self.assertEqual(items[13018], ("劊子手之斧", 123))
        self.assertEqual(subs[(2, 1)], "雙手斧")
        self.assertEqual(subs[(4, 4)], "板甲")

    def test_parse_rewards_splits_choice_and_fixed(self):
        rewards = parse_rewards("ns.QuestRewards = {\n[9]={3,3578,1561,276695},\n[22]={0,724,2697},\n[16]={1,4536,99}\n}")
        self.assertEqual(rewards[9], ([3578, 1561, 276695], []))
        self.assertEqual(rewards[22], ([], [724, 2697]))
        self.assertEqual(rewards[16], ([4536], [99]))


class MaskTest(unittest.TestCase):
    HORDE = 8589934770  # QuestieDB Forever: 0x2000000B2
    ALLIANCE = 4294967373  # 0x10000004D

    def test_faction(self):
        self.assertTrue(faction_ok(self.HORDE, "horde"))
        self.assertFalse(faction_ok(self.ALLIANCE, "horde"))
        self.assertTrue(faction_ok(self.ALLIANCE, "alliance"))
        self.assertTrue(faction_ok(None, "horde"))
        self.assertTrue(faction_ok(self.ALLIANCE, "any"))

    def test_class(self):
        self.assertTrue(class_ok(2, "paladin"))
        self.assertFalse(class_ok(1, "paladin"))
        self.assertTrue(class_ok(None, "paladin"))
        self.assertTrue(class_ok(1, None))


class QuestieTest(unittest.TestCase):
    def setUp(self):
        self.db = Questie([
            # Quest 20: {1: "B", 4: 40, 5: 45}, given by NPC 7, after quest 10.
            line("Quest", 20, "S", b"\xa3\x01\x41B\x04\x18\x28\x05\x18\x2d"),
            line("Quest", 20, "2", b"\x81\x81\x07"),
            line("Quest", 20, "13", b"\x81\x0a"),
            line("Quest", 10, "S", b"\xa1\x01\x41A"),
            line("Quest", 10, "12", b"\x81\x05"),
            # NPC 7: {1: "Gorn"}, spawns {3: [[2.5, 45.5]]} as half floats.
            line("Npc", 7, "S", b"\xa1\x01\x44Gorn"),
            line("Npc", 7, "7", b"\xa1\x03\x81\x82\xf9\x41\x00\xf9\x51\xb0"),
            "## X-Item-1-S: AA==\n",
        ])

    def test_quest_and_giver(self):
        self.assertEqual(self.db.quest(20), {1: "B", 4: 40, 5: 45})
        self.assertEqual(self.db.giver(20), 7)
        self.assertEqual(self.db.npc(7), ("Gorn", 3, [2.5, 45.5]))

    def test_chain_earliest_first(self):
        self.assertEqual(self.db.chain(20), [5, 10])

    def test_missing_records(self):
        self.assertEqual(self.db.quest(99), {})
        self.assertEqual(self.db.npc(None), (None, None, None))


if __name__ == "__main__":
    unittest.main()
