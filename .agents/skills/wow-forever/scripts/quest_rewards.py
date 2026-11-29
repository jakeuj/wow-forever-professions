#!/usr/bin/env python3
"""List WoW Forever quest reward gear by level, faction and class from installed addon data.

Reads only local addon files (no game files are written):
- DungeonsForeverQuest/Core/Data_QuestRewards.lua: quest -> reward items. The first
  number is how many leading items are a choice; the rest are always given.
- DungeonsForeverGear/Core/Data/zhTW/Data_Gear.lua: item name and a packed field
  (quality, item level, class, subclass, slot). Its required level is usually 0, so
  the level filter uses the quest's required level.
- QuestieDB/QuestieDB_Forever.toc: baked "## X-Quest-<id>-<field>: base64(CBOR)" lines.
  Field S holds {1 name, 4 required level, 5 quest level, 6 race mask, 7 class mask,
  17 zone}; 2 is the quest giver list, 12/13 the prerequisite quests. NPC S holds
  {1 name}; NPC 7 holds {zone: [[x, y], ...]}.

--wowhead adds Traditional Chinese quest names and item stats from
nether.wowhead.com tooltips (one request per row, rate-limited).
"""

import argparse
import base64
import html
import json
from pathlib import Path
import re
import sys
import time
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parent))
from auctionator_prices import cbor, resolve_wow_root  # noqa: E402

GEAR_SLOTS = ("", "Back", "Chest", "Feet", "Finger", "Hands", "Head", "Held In Off-hand", "Legs",
              "Main Hand", "Neck", "Off Hand", "One-Hand", "Ranged", "Relic", "Shield", "Shirt",
              "Shoulder", "Tabard", "Thrown", "Trinket", "Two-Hand", "Waist", "Wrist")
ACCESSORY_SLOTS = {"Back", "Neck", "Finger", "Trinket"}
HORDE_RACES = 0x2 | 0x10 | 0x20 | 0x80  # orc, undead, tauren, troll
ALLIANCE_RACES = 0x1 | 0x4 | 0x8 | 0x40  # human, dwarf, night elf, gnome
CLASS_BITS = {"warrior": 1, "paladin": 2, "hunter": 4, "rogue": 8, "priest": 16,
              "shaman": 64, "mage": 128, "warlock": 256, "druid": 1024}
QUESTIE_LINE = re.compile(r"## X-(Quest|Npc)-(\d+)-(\w+): (.*)")


def unpack_gear(pack):
    """Decode DungeonsForeverGear's packed number (see its GearUI.lua ROW_MT)."""
    slot = (pack // 67108864) % 64
    return {
        "quality": pack % 8,
        "ilvl": (pack // 8) % 256,
        "req": (pack // 2048) % 256,
        "subclass": (pack // 524288) % 32,
        "class": 4 if (pack // 16777216) % 2 else 2,
        "slot": GEAR_SLOTS[slot] if slot < len(GEAR_SLOTS) else str(slot),
    }


def parse_gear(text):
    """Items as {id: (name, pack)} and subclass names as {(class, subclass): name}."""
    items = {int(m[1]): (m[2], int(m[3])) for m in re.finditer(r'\{(\d+),"([^"]*)",(\d+),"[^"]*"\}', text)}
    subs = {}
    for cls, body in re.findall(r"\[(\d)\] = \{(.*?)\},\n", text):
        for sub, name in re.findall(r'\{(\d+),"([^"]*)"\}', body):
            subs[(int(cls), int(sub))] = name
    return items, subs


def parse_rewards(text):
    """Quest rewards as {quest: (choice_items, fixed_items)}."""
    out = {}
    for quest, body in re.findall(r"\[(\d+)\]=\{([^}]*)\}", text):
        nums = [int(x) for x in body.split(",") if x.strip()]
        if nums:
            choices = nums[0]
            out[int(quest)] = (nums[1:1 + choices], nums[1 + choices:])
    return out


def faction_ok(races, faction):
    if faction == "any" or not races:
        return True
    return bool(int(races) & (HORDE_RACES if faction == "horde" else ALLIANCE_RACES))


def class_ok(classes, wanted):
    return not wanted or not classes or bool(int(classes) & CLASS_BITS[wanted])


class Questie:
    """Raw base64 payloads from one pass over the TOC, decoded on first use."""

    FIELDS = {"Quest": ("S", "2", "12", "13"), "Npc": ("S", "7")}

    def __init__(self, lines):
        self.raw, self.cache = {}, {}
        for line in lines:
            m = QUESTIE_LINE.match(line)
            if m and m[3] in self.FIELDS[m[1]]:
                self.raw[(m[1], int(m[2]), m[3])] = m[4]

    def get(self, kind, oid, field):
        key = (kind, oid, field)
        if key not in self.cache:
            payload = self.raw.get(key)
            self.cache[key] = cbor(base64.b64decode(payload + "=="))[0] if payload else None
        return self.cache[key]

    def quest(self, quest_id):
        meta = self.get("Quest", quest_id, "S")
        return meta if isinstance(meta, dict) else {}

    def giver(self, quest_id):
        for group in self.get("Quest", quest_id, "2") or []:
            if isinstance(group, list) and group and isinstance(group[0], int):
                return group[0]
        return None

    def npc(self, npc_id):
        meta = self.get("Npc", npc_id, "S") if npc_id else None
        spawns = (self.get("Npc", npc_id, "7") if npc_id else None) or {}
        zone, coords = next(iter(spawns.items()), (None, []))
        return (meta or {}).get(1) if isinstance(meta, dict) else None, zone, coords[0] if coords else None

    def chain(self, quest_id, seen=None):
        """Prerequisite quests (preQuestGroup and preQuestSingle), earliest first."""
        seen = seen if seen is not None else set()
        if quest_id in seen:
            return []
        seen.add(quest_id)
        out = []
        for field in ("12", "13"):
            for pre in self.get("Quest", quest_id, field) or []:
                if isinstance(pre, int) and pre not in seen:
                    out += self.chain(pre, seen) + [pre]
        return out


def zone_names(addons):
    path = addons / "Questie" / "Localization" / "lookups" / "lookupZones.lua"
    try:
        return {int(k): v for k, v in re.findall(r'\[(\d+)\]="([^"]*)"', path.read_text(encoding="utf-8"))}
    except OSError:
        return {}


def wowhead(kind, oid):
    url = f"https://nether.wowhead.com/forever/tw/tooltip/{kind}/{oid}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    data = json.load(urllib.request.urlopen(req, timeout=20))
    text = re.sub(r"<br\s*/?>|</t[dhr]>", "\n", data["tooltip"])
    lines = [s.strip() for s in html.unescape(re.sub(r"<[^>]+>", "", text)).split("\n") if s.strip()]
    time.sleep(0.25)
    return data["name"], lines


def item_stats(lines):
    keep = re.compile(r"^\+|每秒傷害|^速度|裝備：|命中率：|擊中時|掉落於")
    return " / ".join(s for s in lines if keep.search(s))


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--root", help="WoW install or _forever_ folder (default: local.md, then platform default)")
    p.add_argument("--level", default="38-48", help="quest required level range, e.g. 40 or 38-48 (default 38-48)")
    p.add_argument("--faction", choices=("horde", "alliance", "any"), default="horde")
    p.add_argument("--class", dest="cls", choices=sorted(CLASS_BITS), help="drop quests limited to other classes")
    p.add_argument("--slot", help="comma list of slots, e.g. Two-Hand,Head,Finger")
    p.add_argument("--sub", help="comma list of subclass names for non-accessory slots, e.g. 板甲,鎖甲,雙手劍")
    p.add_argument("--min-quality", type=int, default=2)
    p.add_argument("--wowhead", action="store_true", help="add zhTW quest names and item stats from Wowhead")
    p.add_argument("--json", action="store_true")
    args = p.parse_args()

    root = resolve_wow_root(args.root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    addons = forever / "Interface" / "AddOns"
    lo, _, hi = args.level.partition("-")
    lo, hi = int(lo), int(hi or lo)
    slots = set(args.slot.split(",")) if args.slot else None
    subs_wanted = set(args.sub.split(",")) if args.sub else None

    items, sub_names = parse_gear((addons / "DungeonsForeverGear/Core/Data/zhTW/Data_Gear.lua").read_text(encoding="utf-8"))
    rewards = parse_rewards((addons / "DungeonsForeverQuest/Core/Data_QuestRewards.lua").read_text(encoding="utf-8"))
    with open(addons / "QuestieDB" / "QuestieDB_Forever.toc", encoding="utf-8") as f:
        questie = Questie(f)
    zones = zone_names(addons)

    rows = []
    for quest_id, (choices, fixed) in rewards.items():
        meta = questie.quest(quest_id)
        req = meta.get(4) or 0
        if not (lo <= req <= hi) or not faction_ok(meta.get(6), args.faction) or not class_ok(meta.get(7), args.cls):
            continue
        for item_id in choices + fixed:
            if item_id not in items:
                continue
            name, pack = items[item_id]
            g = unpack_gear(pack)
            if g["quality"] < args.min_quality or (slots and g["slot"] not in slots):
                continue
            sub = sub_names.get((g["class"], g["subclass"]), "")
            if subs_wanted and g["slot"] not in ACCESSORY_SLOTS and sub not in subs_wanted:
                continue
            npc, zone, xy = questie.npc(questie.giver(quest_id))
            chain = questie.chain(quest_id)
            rows.append({
                "item": item_id, "name": name, "quality": g["quality"], "ilvl": g["ilvl"],
                "slot": g["slot"], "subclass": sub, "reward": "choice" if item_id in choices else "fixed",
                "quest": quest_id, "quest_name": meta.get(1), "quest_req": req, "quest_level": meta.get(5),
                "giver": npc, "zone": zones.get(zone, zone), "xy": xy,
                "chain": len(chain), "chain_start": chain[0] if chain else None,
            })
    rows.sort(key=lambda r: (r["quest_req"], r["slot"], -r["ilvl"]))

    if args.wowhead:
        names = {}
        for r in rows:
            if r["quest"] not in names:
                names[r["quest"]] = wowhead("quest", r["quest"])[0]
            r["quest_name_tw"] = names[r["quest"]]
            r["stats"] = item_stats(wowhead("item", r["item"])[1])

    if args.json:
        json.dump(rows, sys.stdout, ensure_ascii=False, indent=1)
        return
    for r in rows:
        where = f"{r['giver'] or '?'} @ {r['zone']} {tuple(r['xy']) if r['xy'] else ''}".strip()
        chain = f"，前置 {r['chain']} 個（從 #{r['chain_start']}）" if r["chain"] else ""
        title = r.get("quest_name_tw") or r["quest_name"]
        print(f"接任務 {r['quest_req']}／任務 {r['quest_level']}｜{r['slot']} {r['subclass']}｜{r['name']} #{r['item']} q{r['quality']} ilvl {r['ilvl']}"
              f"｜{'選一' if r['reward'] == 'choice' else '必得'}｜{title} #{r['quest']}｜{where}{chain}")
        if r.get("stats"):
            print(f"    {r['stats']}")


if __name__ == "__main__":
    main()
