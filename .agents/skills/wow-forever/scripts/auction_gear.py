#!/usr/bin/env python3
"""Find gear upgrades on the Horde auction house for one character and spec.

For each slot, compares the listings with the best item the character already owns
for that spec. Equipment-manager sets live on the server and are not in any save
file, so the items you own (worn, bags, bank, mail) stand in for both sets.

    python3 auction_gear.py --spec ret               # main character in local.md
    python3 auction_gear.py --spec ret --candidates --below 60  # scores relative to worn items
    python3 auction_gear.py --spec prot --ahead 3
    python3 auction_gear.py --spec holy --below 15 --ahead 0
    python3 auction_gear.py --spec ret --character 名字-姓氏 --level 40

Each kind of data comes from the newer of a local save and the Battle.net API, and
the header prints both times (--source / --character-source force one):
- Listings: Auctionator's last full scan of the Horde house (min price and units per
  item; random stats as "gr:<item>:<suffix>", mapped to bonus ids with Auctionator's
  Data_Forever/Suffixes.lua), or the auction API's hourly snapshot (bonus_lists).
- Character: Syndicator (level from its item links; worn, bags, bank, mail; saved on
  /reload or logout), or the character API (level and worn items; updated on logout).
  Bags, bank and mail only exist in Syndicator, so they count even when the API wins.
Slot, armor type and a first level filter come from DungeonsForeverGear's zhTW
Data_Gear.lua; a worn item the table lacks (Forever-new quest rewards) takes them from its
tooltip so the baseline still counts it. Fallback stats come from Wowhead Forever tooltips (?bonus= for random stats),
cached under <temp>/wow-forever-site-cache/wowhead-tooltip; the official item API
answers 404 for most items older than Forever. For bonus lists flagged by ItemBonus
type 54, use the corresponding Forever caster weapon damage range before scoring.

Read the installed Forever Leveling BiS weights, items, suffixes and effect values
for the selected character level and spec. All items use the same level, even those
previewed with --ahead. The older per-spec estimates are a labelled fallback.
Check enchantments, set bonuses, hit caps and unpriced effects (＊) in game.
"""

import argparse
import concurrent.futures
import datetime
import email.utils
import html
import json
import math
from pathlib import Path
import re
import sys
import tempfile
import time
import urllib.error
import urllib.request

sys.path.insert(0, str(Path(__file__).resolve().parent))
import auctionator_prices as ap  # noqa: E402
import leveling_bis  # noqa: E402
from gear_vendor_prices import catalog_vendor_prices, gear_cost, tooltip_vendor_sell  # noqa: E402
from quest_rewards import parse_gear, unpack_gear  # noqa: E402
import syndicator_inventory as si  # noqa: E402

API = "https://tw.api.blizzard.com/data/wow/ruleset/1/auctions/113?namespace=dynamic-forever-tw&locale=zh_TW"
WOWHEAD = "https://nether.wowhead.com/{env}/tw/tooltip/item/{id}"
USER_AGENT = "Mozilla/5.0 (compatible; wow-forever-professions-skill)"
TAIPEI = datetime.timezone(datetime.timedelta(hours=8))
CASTER_WEAPON_DAMAGE = json.loads(
    (Path(__file__).resolve().parents[1] / "data" / "caster-weapon-damage.json").read_text(encoding="utf-8")
)
REDUCED_DPS_BONUSES = frozenset(CASTER_WEAPON_DAMAGE["reducedDpsBonusIds"])
CLASS_IDS = {1: "WARRIOR", 2: "PALADIN", 3: "HUNTER", 4: "ROGUE", 5: "PRIEST", 7: "SHAMAN",
             8: "MAGE", 9: "WARLOCK", 11: "DRUID"}

SLOT_NAMES = {"Head": "頭部", "Neck": "頸部", "Shoulder": "肩部", "Back": "背部", "Chest": "胸部",
              "Wrist": "手腕", "Hands": "手", "Waist": "腰部", "Legs": "腿部", "Feet": "腳",
              "Finger": "手指", "Trinket": "飾品", "Two-Hand": "雙手武器", "One-Hand": "主手",
              "Main Hand": "主手", "Shield": "盾牌", "Held In Off-hand": "盾牌", "Relic": "聖契"}
PAIRED = {"Finger", "Trinket"}  # two slots: an upgrade replaces the weaker of the two you own
ACCESSORY = {"Back", "Neck", "Finger", "Trinket"}  # any armor type
WEAPON = {"Two-Hand", "One-Hand", "Main Hand"}
ARMOR_SLOTS = {"Head", "Shoulder", "Chest", "Wrist", "Hands", "Waist", "Legs", "Feet"}

# Retribution solo questing against equal-level mobs, from SixtySim's leveling sims (engine
# 7fb69ed, 5 Nov 2026; /guides/paladin/leveling/stats/): how much a point of each stat shortens
# the kill cycle, the best stat at 1. HIT and CRIT are per rating point and ARMOR per point of armor.
RET_LEVELING = {
    10: {"STR": 0.976, "SP": 1, "INT": 0, "AP": 0.542, "AGI": 0.374, "HIT": 0.277, "CRIT": 0.099, "MP5": 0, "SPI": 0.464, "STA": 0.391, "ARMOR": 0.012},
    15: {"STR": 0.953, "SP": 1, "INT": 0.001, "AP": 0.546, "AGI": 0.461, "HIT": 0.343, "CRIT": 0.202, "MP5": 0.002, "SPI": 0.427, "STA": 0.104, "ARMOR": 0.015},
    20: {"STR": 0.784, "SP": 1, "INT": 0.063, "AP": 0.367, "AGI": 0.458, "HIT": 0.422, "CRIT": 0.253, "MP5": 0.07, "SPI": 0.468, "STA": 0.518, "ARMOR": 0.019},
    25: {"STR": 0.911, "SP": 1, "INT": 0.367, "AP": 0.412, "AGI": 0.579, "HIT": 0.844, "CRIT": 0.309, "MP5": 0.501, "SPI": 0.547, "STA": 0.562, "ARMOR": 0.02},
    30: {"STR": 0.464, "SP": 0.476, "INT": 0.255, "AP": 0.207, "AGI": 0.568, "HIT": 0.702, "CRIT": 0.356, "MP5": 1, "SPI": 0.47, "STA": 0.215, "ARMOR": 0.009},
    35: {"STR": 0.909, "SP": 0.866, "INT": 0.291, "AP": 0.261, "AGI": 0.69, "HIT": 1, "CRIT": 0.515, "MP5": 0.366, "SPI": 0.307, "STA": 0.152, "ARMOR": 0.011},
    40: {"STR": 0.724, "SP": 0.639, "INT": 0.42, "AP": 0.323, "AGI": 0.661, "HIT": 1, "CRIT": 0.616, "MP5": 0, "SPI": 0.119, "STA": 0.12, "ARMOR": 0.004},
    45: {"STR": 0.65, "SP": 0.675, "INT": 0.884, "AP": 0.378, "AGI": 0.375, "HIT": 0.644, "CRIT": 0.418, "MP5": 1, "SPI": 0.21, "STA": 0.041, "ARMOR": 0.003},
    50: {"STR": 0.696, "SP": 0.804, "INT": 0.561, "AP": 0.279, "AGI": 0.266, "HIT": 0.854, "CRIT": 0.572, "MP5": 1, "SPI": 0.602, "STA": 0, "ARMOR": 0.002},
    55: {"STR": 0.636, "SP": 0.602, "INT": 0.541, "AP": 0.263, "AGI": 0.546, "HIT": 1, "CRIT": 0.52, "MP5": 0.538, "SPI": 0.568, "STA": 0.406, "ARMOR": 0.018},
    60: {"STR": 0.616, "SP": 0.592, "INT": 0.411, "AP": 0.222, "AGI": 0.488, "HIT": 1, "CRIT": 0.355, "MP5": 0.432, "SPI": 0.184, "STA": 0.115, "ARMOR": 0.003},
}
# Retribution at 60 against a level-63 raid boss, MythicSim's EP (Strength = 1; engine a667dce,
# 7 Dec 2026; /wow-forever/stat-priority/retribution-paladin). Its reference build is at the hit
# cap and measured hit at 0, so HIT is SixtySim's pre-raid Undead Retribution measurement
# (/data/sims/stat-weights.json, 1 boss 2 min, 7 Dec 2026) and HOLY is SixtySim's Holy-to-spell
# damage ratio there (1.42 / 1.51). Haste and expertise have no tooltip rule yet, so are not scored.
RET_RAID_60 = {"STR": 1, "SP": 1.93, "INT": 1.5, "AGI": 1.25, "AP": 0.41, "CRIT": 1.61, "HIT": 0.49,
               "MP5": 0, "SPI": 0, "STA": 0, "ARMOR": 0}
HIT_RATING_PER_PCT, CRIT_RATING_PER_PCT = 10, 14  # tooltips show percent; the sims count rating
HOLY_PER_SP = 0.94
AP_PER_WEAPON_DPS = 14


def ret_weights(level):
    """(weights in attack-power equivalents, source label) for Retribution at a level."""
    if level >= 60:
        base, source = RET_RAID_60, "MythicSim 60 級打團 EP（2026-12-07）"
    else:
        marks = sorted(RET_LEVELING)
        level = max(level, marks[0])
        low = max(m for m in marks if m <= level)
        high = min(m for m in marks if m >= level)
        t = (level - low) / (high - low) if high != low else 0
        base = {k: RET_LEVELING[low][k] + t * (RET_LEVELING[high][k] - RET_LEVELING[low][k]) for k in RET_LEVELING[low]}
        span = f"{low} 級" if high == low else f"{low}–{high} 級內插"
        source = f"SixtySim 單練權重 {span}（2026-11-05）"
    scale = 2 / base["STR"]  # 1 Str = 2 AP
    w = {k: v * scale for k, v in base.items()}
    w["HIT"] *= HIT_RATING_PER_PCT
    w["CRIT"] *= CRIT_RATING_PER_PCT
    w["HOLY"] = w["SP"] * HOLY_PER_SP
    w["DPS"] = w["AP"] * AP_PER_WEAPON_DPS
    return {k: round(v, 3) for k, v in w.items()}, source


def spec_weights(spec, level):
    """Built-in estimates for installations without usable addon data."""
    weights = spec["weights"]
    return weights(level) if callable(weights) else (weights, "腳本內建粗估")


PALADIN = {"class": "PALADIN", "armor": {"鎖甲", "板甲"}, "plate_at": 40}
BIS_UNIT = "Forever Leveling BiS 分"
SPECS = {
    "ret": {**PALADIN, "label": "懲戒",
            "slots": ARMOR_SLOTS | ACCESSORY | {"Two-Hand", "Relic"},
            "subs": {"雙手斧", "雙手錘", "雙手劍", "長柄武器", "聖契"},
            "unit": "攻強當量",
            "weights": ret_weights},
    "holy": {**PALADIN, "label": "神聖", "armor": {"布甲", "皮甲", "鎖甲", "板甲"},
             "slots": ARMOR_SLOTS | ACCESSORY | {"One-Hand", "Main Hand", "Shield", "Held In Off-hand", "Relic"},
             "subs": {"單手斧", "單手錘", "單手劍", "盾牌", "聖契"},
             "unit": "治療分",
             # Forever Leveling BiS 1.23.1, PALADIN.holy at 60.
             "weights": {"INT": 1.56, "SPI": 0.77, "SP": 1, "DMG": 0, "HEAL": 1,
                         "HASTE": 4.66, "MP5": 4.09, "CRIT": 23.9}},
    "prot": {**PALADIN, "label": "防護",
             "slots": ARMOR_SLOTS | ACCESSORY | {"One-Hand", "Main Hand", "Shield", "Relic"},
             "subs": {"單手斧", "單手錘", "單手劍", "盾牌", "聖契"},
             "unit": "坦度分",
             "weights": {"STA": 1.5, "ARMOR": 0.02, "DEF": 1.5, "DODGE": 15, "PARRY": 15, "BLOCKP": 15,
                         "BLOCKV": 0.5, "STR": 0.5, "AGI": 0.5, "SP": 0.6, "HIT": 5, "DPS": 1}},
}


def character_weights(addons, syndicator, name, spec_key, level):
    """Read the settings from the same account as the gear."""
    saved = syndicator[0].with_name("ForeverLevelingBiS.lua") if syndicator else None
    try:
        weights, source = leveling_bis.read_weights(addons, saved, name, spec_key, level)
        return weights, source, BIS_UNIT
    except (OSError, ValueError, TypeError, AttributeError, KeyError, IndexError) as error:
        spec = SPECS[spec_key]
        weights, source = spec_weights(spec, level)
        reason = "找不到插件檔案" if isinstance(error, FileNotFoundError) else type(error).__name__
        return weights, f"Forever Leveling BiS 讀取失敗（{reason}），備援：{source}", spec["unit"]


# One rule per stat, matched against each tooltip line; the first number group that matched wins.
STAT_RULES = [
    ("STR", r"^\+\s*(\d+)\s*力量"), ("AGI", r"^\+\s*(\d+)\s*敏捷"), ("STA", r"^\+\s*(\d+)\s*耐力"),
    ("INT", r"^\+\s*(\d+)\s*智力"), ("SPI", r"^\+\s*(\d+)\s*精神"),
    ("BARMOR", r"^\+\s*(\d+)\s*點護甲"),
    ("BLOCKV", r"^\+?\s*(\d+)\s*格擋$|格擋值提高(\d+)"),
    ("AP", r"^裝備：\s*\+\s*(\d+)\s*點攻擊強度"),
    ("SP", r"^\+\s*(\d+)\s*法術強度|法術傷害提高最多(\d+)|傷害和治療效果最多提高(\d+)"),
    ("HEAL", r"治療效果提高最多(\d+)"),
    ("HASTE", r"加速(?:等級|率)?提高([\d.]+)%"), ("EXPERTISE", r"熟練(?:度)?提高([\d.]+)%"),
    ("PEN", r"法術穿透(?:力)?提高(\d+)"),
    ("FIRE", r"^裝備：\s*使火焰法術和效果所造成的傷害最多提高(\d+)"),
    ("SHADOW", r"^裝備：\s*使暗影法術和效果所造成的傷害最多提高(\d+)"),
    ("CRIT", r"致命一擊的機率提高([\d.]+)%"), ("HIT", r"命中(?:機)?率提高([\d.]+)%"),
    ("DEF", r"防禦(?:技能)?提高(\d+)點|^\+\s*(\d+)\s*防禦"),
    ("DODGE", r"閃躲攻擊的機率提高([\d.]+)%"), ("PARRY", r"招架攻擊的機率提高([\d.]+)%"),
    ("BLOCKP", r"格擋攻擊的機率提高([\d.]+)%"),
    ("HOLY", r"^裝備：\s*使神聖法術和效果所造成的傷害最多提高(\d+)點"),
    ("MP5", r"每5秒回覆\s*\+\s*(\d+)\s*法力|^裝備：\s*每5秒恢復(\d+)點法力"),
]
STAT_LABELS = {"STR": "力量", "AGI": "敏捷", "STA": "耐力", "INT": "智力", "SPI": "精神", "AP": "攻強",
               "SP": "法術強度", "HOLY": "神聖法傷", "CRIT": "致命一擊 %", "HIT": "命中 %", "MP5": "每 5 秒回魔",
               "DEF": "防禦", "DODGE": "閃躲 %", "PARRY": "招架 %", "BLOCKP": "格擋 %", "BLOCKV": "格擋值",
               "BARMOR": "額外護甲", "HEAL": "治療", "HASTE": "加速 %", "EXPERTISE": "熟練 %",
               "PEN": "法術穿透", "FIRE": "火焰法傷", "SHADOW": "暗影法傷",
               "DMG": "法術傷害", "WEAPON_DAMAGE": "武器傷害"}
EFFECT = ("裝備：", "使用：", "使用:", "命中率：", "擊中時")
LINK = re.compile(r"\|Hitem:([^|]*)\|h\[([^\]]*)\]")
# Worn items the addon's gear table lacks (Forever-new quest rewards such as 座狼束縛者足靴 275003)
# get their slot and subclass from the Wowhead tooltip, which writes "拾取後綁定腳" then "板甲".
WORN = {"equipped", "之前穿著"}
TOOLTIP_SLOTS = {"頭部": "Head", "頸部": "Neck", "肩部": "Shoulder", "背部": "Back", "胸部": "Chest",
                 "手腕": "Wrist", "手": "Hands", "腰部": "Waist", "腿部": "Legs", "腳": "Feet",
                 "手指": "Finger", "飾品": "Trinket", "雙手": "Two-Hand", "單手": "One-Hand",
                 "主手": "Main Hand", "副手": "Off Hand", "聖物": "Relic"}
TOOLTIP_SLOT_LINE = re.compile(r"^(?:(?:拾取|裝備|使用)後綁定|靈魂綁定)?(?:唯一|僅可裝備一件)?(.+)$")
WEAPON_KINDS = {"劍": "劍", "斧": "斧", "錘": "錘", "權杖": "錘"}


# ---- item stats -------------------------------------------------------------

def tooltip_lines(markup):
    text = re.sub(r"<!--.*?-->", "", markup)
    text = re.sub(r"<br\s*/?>|</(?:span|td|th|tr|div|table)>", "\n", text)
    text = html.unescape(re.sub(r"<[^>]+>", "", text))
    text = re.sub(r"[\x00-\x09\x0b-\x1f]", "", text)  # Wowhead puts \x08 before 需要等級 on some items
    return [line.strip() for line in text.split("\n") if line.strip()]


def parse_tooltip(payload, include_tooltip=False, *, item_id=None, bonus=()):
    """Read tooltip fields before applying the installed addon's item and effect data."""
    markup = (payload or {}).get("tooltip") or ""
    if not markup:
        return None
    lines = tooltip_lines(markup)
    title = re.search(r'<b class="q\d">([^<]*)</b>', markup)
    name = html.unescape(title.group(1)) if title else payload.get("name", "")
    search = name
    if " " in name and not name.startswith("["):
        search, suffix = name.rsplit(" ", 1)
        name = suffix + search  # Wowhead writes "雕花鎧甲 能量之"; the game shows 能量之雕花鎧甲
    # The auction house search matches the base name (銀石項鏈), not the suffixed one (猛虎之銀石項鏈).
    out = {"name": name, "search": search, "quality": payload.get("quality"), "req": 0, "armor": 0, "dps": None,
           "random": any("隨機附魔" in line for line in lines), "stats": {}, "effects": []}
    item_level = None
    for line in lines:
        if re.match(r"^\(\d+\)\s*組合\s*[:：]", line):
            continue  # conditional set bonus; the full tooltip retains it for loadout comparisons
        if m := re.match(r"需要等級\s*(\d+)", line):
            out["req"] = int(m.group(1))
        elif m := re.match(r"物品等級\s*[:：]\s*(\d+)", line):
            item_level = int(m.group(1))
        elif m := re.match(r"^(\d+)\s*護甲$", line):
            out["armor"] = int(m.group(1))
        elif m := re.match(r"^速度\s*(\d+(?:\.\d+)?)", line):
            out["speed"] = float(m.group(1))
        elif m := re.search(r"每秒傷害\s*([\d.]+)", line):
            out["dps"] = float(m.group(1))
        matched = False
        for key, pattern in STAT_RULES:
            m = re.search(pattern, line)
            if m and key not in out["stats"]:
                value = next(g for g in m.groups() if g)
                out["stats"][key] = float(value) if "." in value else int(value)
                matched = True
        if not matched and line.startswith(EFFECT):
            out["effects"].append(line)
    if out["dps"] is not None and REDUCED_DPS_BONUSES.intersection(bonus):
        damage = CASTER_WEAPON_DAMAGE["weapons"].get(str(item_id))
        if not damage or item_level != damage[0]:
            return None  # The base damage would overrate this variant.
        _, speed, low, high = damage
        out["speed"] = speed
        out["dps"] = round((low + high) / (2 * speed), 2)
        if include_tooltip:
            lines = [re.sub(r"^\d+(?:\s*[-–]\s*\d+)?\s*傷害$", f"{low} - {high}傷害", line) for line in lines]
            lines = [re.sub(r"(?<=每秒傷害)\s*[\d.]+", f"{out['dps']:g}", line) for line in lines]
    if include_tooltip:
        out["tooltip"] = lines
    if any(line.startswith(("唯一", "僅可裝備一件", "Unique")) for line in lines):
        out["unique"] = True
    return out


def tooltip_gear(payload):
    """(slot, subclass name as in the addon table, required level) from a tooltip, or None."""
    lines = tooltip_lines((payload or {}).get("tooltip") or "")
    for i, line in enumerate(lines[:6]):
        slot = TOOLTIP_SLOTS.get(TOOLTIP_SLOT_LINE.match(line).group(1))
        if not slot:
            continue
        kind = lines[i + 1] if i + 1 < len(lines) else ""
        if slot == "Off Hand" and kind in ("盾", "盾牌"):
            slot, sub = "Shield", "盾牌"
        elif slot == "Off Hand" and kind not in WEAPON_KINDS:
            slot, sub = "Held In Off-hand", kind
        elif slot in WEAPON and kind in WEAPON_KINDS:
            sub = ("雙手" if slot == "Two-Hand" else "單手") + WEAPON_KINDS[kind]
        else:
            sub = kind
        return slot, sub, (parse_tooltip(payload) or {}).get("req", 0)
    return None


def effect_score(item, weights):
    return sum(weights.get(k, 0) * v for k, v in item.get("effect_stats", {}).items())


def speed_score(speed, weights):
    """Weights.lua SpeedScore: along the curve on the weapon's side of the reference speed, else linear."""
    if not speed or "SPEED_REF" not in weights:
        return 0
    off = speed - weights["SPEED_REF"]
    curve = [weights.get(f"SPEED_{'FAST' if off < 0 else 'SLOW'}_{point}") for point in "ABC"]
    if curve[0] is None:
        return off * 10 * weights.get("SPEED", 0)
    at, value, slope = 0, 0, 0
    for step, target in enumerate(curve, 1):
        if target is None:
            break
        slope = (target - value) / 0.4
        if abs(off) <= step * 0.4:
            break
        at, value = step * 0.4, target
    return value + slope * (abs(off) - at)


def score(item, weights, slot):
    stats = dict(item["stats"], ARMOR=item["armor"])
    if "BARMOR" not in weights:
        stats["ARMOR"] += stats.pop("BARMOR", 0)
    # Healing gear sometimes lists damage and healing separately.
    if item.get("stats_source") != "Forever Leveling BiS" and "HEAL" in stats and "SP" in stats and "DMG" in weights:
        stats["DMG"] = stats.pop("SP")
    mult = item.get("stat_multipliers", {})
    total = sum(weights.get(k, 0) * v * mult.get(k, 1) for k, v in stats.items())
    total += effect_score(item, weights)
    if slot in WEAPON and item.get("dps"):
        total += max(0, weights.get("DPS", 0) * item["dps"] + speed_score(item.get("speed"), weights))
    return round(total, 2)


def scored_item(payload, item_id, bonus, slot, weights, item_data=None, *, include_tooltip=False):
    """Use one scoring path for worn items, inventory, listings, crafts and quest comparisons."""
    parsed = parse_tooltip(payload, include_tooltip, item_id=item_id, bonus=bonus)
    if not parsed and item_data and not bonus and not (payload or {}).get("tooltip"):
        parsed = item_data.fixed_item(item_id)
    if not parsed:
        return None
    parsed.update(id=item_id, bonus=bonus)
    if item_data:
        item_data.apply(parsed)
        if item_data.items.get(item_id, {}).get("unique"):
            parsed["unique"] = True
        if "effect_stats" in parsed:
            parsed["effect_score"] = round(effect_score(parsed, weights), 2)
    parsed["score"] = score(parsed, weights, slot)
    return parsed


def comparison(item, old):
    gain = round(item["score"] - old["score"], 2)
    pct = 100 * gain / old["score"] if old["score"] else None
    # Tooltip.lua DeltaText rounds to a whole percent, directly from the ratio.
    shown = None
    if pct is not None and 1 <= abs(pct) < 1000:
        shown = math.floor(pct + 0.5) if pct > 0 else math.ceil(pct - 0.5)
    return {"id": old["id"], "name": old["name"], "score": old["score"], "gain": gain,
            "percent": round(pct, 1) if pct is not None else None, "tooltip_percent": shown}


def compare_equipped(inventory, offers):
    """Tooltip comparison, separate from the shopping list's best-owned baseline."""
    worn = {}
    for item in inventory:
        if item["where"] == "equipped":
            worn.setdefault(SLOT_NAMES[item["slot"]], []).append(item)
    for item in inventory + offers:
        if item.get("where") == "equipped" or item.get("owned_unique"):
            continue
        slot = item["slot"]
        current = worn.get(SLOT_NAMES[slot], [])
        if not current or (slot in PAIRED and len(current) < 2):
            continue
        old = min(current, key=lambda o: o["score"])
        item["vs_equipped"] = comparison(item, old)


def fetch_tooltip(cache, item_id, bonus=(), env="forever"):
    tag = "-".join(map(str, (item_id,) + tuple(bonus)))
    path = cache / (f"{tag}.json" if env == "forever" else f"{env}-{tag}.json")
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    url = WOWHEAD.format(env=env, id=item_id) + (f"?bonus={':'.join(map(str, bonus))}" if bonus else "")
    data = None
    for attempt in range(3):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=30) as resp:
                data = json.loads(resp.read())
            break
        except urllib.error.HTTPError as error:
            if error.code == 404:
                data = {}  # Wowhead does not know the item; remember that
                break
        except (OSError, ValueError):
            pass
        time.sleep(2 * (attempt + 1))
    if data is None:
        return None
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    time.sleep(0.1)
    return data


def fetch_all(cache, keys, workers):
    with concurrent.futures.ThreadPoolExecutor(workers) as pool:
        return dict(zip(keys, pool.map(lambda k: fetch_tooltip(cache, *k), keys)))


# ---- listings: Auctionator scan or auction API -----------------------------

def suffix_bonus(addons):
    """Auctionator's random-suffix index -> bonus id (Data_Forever/Suffixes.lua), {} if absent."""
    try:
        text = (addons / "Auctionator" / "Data_Forever" / "Suffixes.lua").read_text(encoding="utf-8")
    except OSError:
        return {}
    return {int(index): int(bonus) for bonus, index in re.findall(r"\[(\d+)\]\s*=\s*(\d+)", text)}


def scan_listings(prices, stamp, suffixes, present=None):
    """{(item id, bonus ids): [lowest buyout, units]} from Auctionator's last full scan.

    `prices` is one realm of AUCTIONATOR_PRICE_DATABASE: m is the latest lowest price and a[day]
    the most units seen that day (days since 2020-01-01), so an item sold since an earlier scan
    that day still shows. `present` ({item id: units}, from a DungeonsForever snapshot of the same
    visit) drops those and gives exact units; a random-stat item keeps the smaller of the two
    counts, since the snapshot counts every suffix together. Random-stat gear has
    "gr:<item>:<suffix>" keys next to the plain item key, which then lumps every suffix together
    and is dropped.
    """
    day = ap.scan_day(prices, stamp)
    out, randoms = {}, set()
    for key, rec in prices.items():
        if not isinstance(rec, dict) or not rec.get("m"):
            continue
        avail = rec.get("a") or {}
        units = avail.get(str(day), avail.get(day))
        if not units:
            continue
        key = str(key)
        if key.isdigit():
            item, bonus = int(key), ()
        elif (m := re.fullmatch(r"gr:(\d+):(\d+)", key)) and int(m[2]) in suffixes:
            item, bonus = int(m[1]), (suffixes[int(m[2])],)
            randoms.add(item)
        else:
            continue
        if present is not None:
            if not present.get(item):
                continue
            units = min(units, present[item]) if bonus else present[item]
        out[(item, bonus)] = [rec["m"], units]
    return {k: v for k, v in out.items() if k[1] or k[0] not in randoms}


def confirmed_randoms(prices, stamp, suffixes, present):
    """{random-stat item id: bonus keys still listed} for the items the scan can vouch for.

    Auctionator keeps every suffix seen on the scan's day, and the snapshot only counts units per
    item id. The plain key's m is the lowest price at the last scan, so a suffix priced below it
    has sold, and with one unit left the listed one is the suffix priced exactly at it. When the
    remaining suffixes add up to the snapshot's units, they are the ones listed now; otherwise
    nothing says which sold and the item is left out.
    """
    if not present:
        return {}
    day = str(ap.scan_day(prices, stamp))
    lowest = {int(k): rec.get("m") for k, rec in prices.items() if str(k).isdigit() and isinstance(rec, dict)}
    seen = {}
    for key, rec in prices.items():
        m = re.fullmatch(r"gr:(\d+):(\d+)", str(key))
        units = ((rec.get("a") or {}).get(day) if isinstance(rec, dict) else None) or 0
        if m and units:
            seen.setdefault(int(m[1]), []).append((suffixes.get(int(m[2])), rec.get("m"), units))
    out = {}
    for item, rows in seen.items():
        units, low = present.get(item), lowest.get(item)
        if not units or any(bonus is None for bonus, _, _ in rows):
            continue
        if low:
            rows = [r for r in rows if r[1] >= low]
            if units == 1:
                rows = [r for r in rows if r[1] == low]
        if sum(r[2] for r in rows) == units:
            out[item] = {(bonus,) for bonus, _, _ in rows}
    return out


def api_listings(lowest_quantities=None):
    """{(item id, bonus ids): [lowest buyout, units]} and the snapshot time from the auction API."""
    import forever_api  # credentials from the environment, Keychain or DPAPI
    status, headers, body = forever_api.fetch(API, {"Authorization": f"Bearer {forever_api.get_token()}"}, timeout=180)
    if status != 200:
        raise OSError(f"auction API: HTTP {status}")
    out = {}
    for row in json.loads(body).get("auctions") or []:
        item, buyout, quantity = row.get("item") or {}, row.get("buyout"), row.get("quantity") or 1
        if not isinstance(item.get("id"), int) or not buyout:
            continue
        key = (item["id"], tuple(item.get("bonus_lists") or ()))
        low, units = out.get(key, (None, 0))
        unit = buyout // quantity
        if lowest_quantities is not None:
            if low is None or unit < low:
                lowest_quantities[key] = quantity
            elif unit == low:
                lowest_quantities[key] += quantity
        out[key] = [unit if low is None else min(low, unit), units + quantity]
    modified = (headers or {}).get("Last-Modified")
    return out, email.utils.parsedate_to_datetime(modified).timestamp() if modified else None


# ---- character: Syndicator or character API --------------------------------

def link_info(link):
    """(item id, link level, bonus ids, name) from an item link; level is the owner's when saved."""
    m = LINK.search(link or "")
    if not m:
        return None
    fields = m.group(1).split(":")
    num = lambda i: int(fields[i]) if len(fields) > i and fields[i].isdigit() else None
    count = num(12) or 0
    bonus = tuple(int(x) for x in fields[13:13 + count] if x.isdigit())
    return num(0), num(8), bonus, m.group(2)


def syndicator_items(character):
    """[(item id, bonus ids, link level, where)] for worn, bags, bank and mail."""
    out = []
    for where in ("equipped",) + si.PARTS:
        part = character.get(where)
        rows = si.ordered(part) if where == "equipped" else si.slots(part)
        for slot in rows:
            if isinstance(slot, dict) and slot.get("itemLink"):
                info = link_info(si.utf8(slot["itemLink"]))
                if info and info[0]:
                    out.append((info[0], info[2], info[1], where))
    return out


def local_character(save, name):
    """Syndicator's view: class, level, items and the save time, or None."""
    for key, character in si.ordered_items(si.load_data(save).get("Characters", {})):
        if si.utf8(key).split("-")[0] == name:
            items = syndicator_items(character)
            level = max((lvl for _, _, lvl, where in items if where == "equipped" and lvl), default=None)
            details = character.get("details") or {}
            return {"class": details.get("className"), "level": level,
                    "race_id": {"Human": 1, "Gnome": 7}.get(details.get("race")),
                    "items": items, "at": save.stat().st_mtime}
    return None


def api_character(slug):
    """The character API's view: class, level, worn items and the profile time, or None."""
    import forever_api
    api = forever_api.Api("tw")
    base = f"/profile/wow/character/{slug.strip().lower()}"
    profile, gear = api.get(base), api.get(base + "/equipment")
    if profile["status"] != 200 or gear["status"] != 200:
        return None
    info = profile["payload"] or {}
    level = info.get("level")
    items = [(row["item"]["id"], tuple(row.get("bonus_list") or ()), level, "equipped")
             for row in (gear["payload"] or {}).get("equipped_items") or []]
    modified = gear["last_modified"] or profile["last_modified"]
    return {"class": CLASS_IDS.get((info.get("character_class") or {}).get("id")), "level": level,
            "race_id": (info.get("race") or {}).get("id"),
            "items": items, "at": email.utils.parsedate_to_datetime(modified).timestamp() if modified else None}


def pick(local, remote, forced):
    """(chosen, other) by the source flag or by which is newer."""
    if forced in ("local", "scan"):
        return local, remote
    if forced == "api":
        return remote, local
    if local is None or (remote is not None and (remote["at"] or 0) > (local["at"] or 0)):
        return remote, local
    return local, remote


# ---- output -----------------------------------------------------------------

def stamp(ts):
    return datetime.datetime.fromtimestamp(ts, TAIPEI).strftime("%m/%d %H:%M") if ts else "時間不明"


def source_line(kind, chosen, other, names):
    if chosen is None:
        return f"{kind}：沒有資料"
    text = f"{kind}：{names[chosen['kind']]} {stamp(chosen['at'])}"
    if other is not None:
        newer = (other["at"] or 0) > (chosen["at"] or 0)
        text += f"（{names[other['kind']]} {stamp(other['at'])}，{'較新，但指定不用' if newer else '較舊'}）"
    if chosen.get("note"):
        text += f"；{chosen['note']}"
    return text


def stat_text(item, slot):
    order = list(STAT_LABELS)
    parts = [f"{STAT_LABELS[k]} +{v}" for k, v in sorted(item["stats"].items(), key=lambda kv: order.index(kv[0]))]
    if slot in WEAPON and item.get("dps"):
        parts.insert(0, f"秒傷 {item['dps']}")
        if item.get("speed"):
            parts.insert(1, f"速度 {item['speed']:g}")
    if slot == "Shield":
        parts.insert(0, f"護甲 {item['armor']}")
    if "effect_score" in item:
        # External tooltip damage can differ from the client. Keep it in the raw candidate only.
        parts.append(f"特效已計 {item['effect_score']:+g} 分")
        return "、".join(parts)
    return "、".join(parts) + ("｜＊" + "；".join(item["effects"]) if item["effects"] else "")


def copper_text(copper):
    if copper is None:
        return "待查"
    gold, remainder = divmod(abs(copper), 10000)
    silver, copper_coins = divmod(remainder, 100)
    return ("−" if copper < 0 else "") + f"{gold}金 {silver}銀 {copper_coins}銅"


def display_name(cache, item):
    """Forever data still has some "[English]" names; the game shows Wowhead Classic's zhTW name."""
    if item["name"].startswith("["):
        classic = fetch_tooltip(cache, item["id"], env="classic") or {}
        if classic.get("name"):
            item["search"] = classic["name"]
            return classic["name"]
    return item["name"]


# ---- main -------------------------------------------------------------------

def main():
    if hasattr(sys.stdout, "reconfigure"):  # zhTW output; Windows consoles default to cp950
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--spec", choices=sorted(SPECS), required=True)
    p.add_argument("--character", help="API slug 名字-姓氏 (default: the API 角色 slug in local.md)")
    p.add_argument("--level", type=int, choices=range(1, 61), metavar="1-60",
                   help="character level for all comparisons (default: from the chosen character data)")
    p.add_argument("--ahead", type=int, default=5, help="also list items up to this many levels above yours (default 5)")
    p.add_argument("--below", type=int, default=10, help="skip listings needing more than this many levels below yours (default 10)")
    p.add_argument("--top", type=int, default=3, help="upgrades shown per slot, for now and for later (default 3)")
    p.add_argument("--source", choices=("auto", "api", "scan"), default="auto",
                   help="listings: the newer of Auctionator's full scan and the auction API (auto), or only one")
    p.add_argument("--character-source", choices=("auto", "api", "local"), default="auto",
                   help="level and worn items: the newer of Syndicator and the character API (auto), or only one")
    p.add_argument("--root", help="WoW install root (default: 安裝根目錄 in ~/.config/wow-forever/local.md)")
    p.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "wow-forever-site-cache" / "wowhead-tooltip")
    p.add_argument("--workers", type=int, default=4, help="parallel Wowhead lookups")
    p.add_argument("--json", action="store_true")
    p.add_argument("--candidates", action="store_true",
                   help="export scored items with tooltips and equipped comparisons, including cloth and leather")
    p.add_argument("--no-cloth", action="store_true",
                   help="exclude cloth armor from candidates while keeping cloaks")
    args = p.parse_args()
    out = analyze(args)
    if args.candidates:
        json.dump(out, sys.stdout, ensure_ascii=False)
        return
    if args.json:
        keys = ("character", "spec", "level", "unit", "weights_source", "weights", "sources", "slots")
        json.dump({k: out[k] for k in keys}, sys.stdout, ensure_ascii=False, indent=1, default=list)
        return
    print(f"# {out['label']}，{out['level']} 級；分數是{out['unit']}，權重：{out['weights_source']}；＊ 為沒有獨立估分的提示框文字")
    for line in out["sources"]:
        print(f"# {line}")
    for r in out["slots"]:
        mine = "、".join(f"{o['name']} {o['score']:g}" + ("" if o["where"] == "equipped" else f"（{o['where']}）")
                        for o in r["owned"]) or "沒有"
        print(f"\n== {r['slot']}｜現有 {mine}" + ("，換掉較差的那個" if r["key"] in PAIRED and len(r["owned"]) > 1 else ""))
        if not r["now"] and not r["later"]:
            print("  沒有更好的")
        for o in r["now"] + r["later"]:
            when = "現在" if o["req"] <= out["level"] else f"{o['req']} 級"
            search = f"（搜尋「{o['search']}」）" if o.get("search") and o["search"] != o["name"] else ""
            print(f"  {when:>5} +{o['gain']:g}  {o['name']}{search}  需要 {o['req']} 級  "
                  f"AH 一口價 {copper_text(o['price'])}（共 {o['units']} 件） · "
                  f"商人回收價 {copper_text(o['vendorSellCopper'])} · 使用淨成本 {copper_text(o['netCostCopper'])}  "
                  f"{stat_text(o, r['key'])}")


def analyze(args):
    """Upgrades per slot for args.spec, as a dict; exits (SystemExit) when data is missing.

    `args` carries main()'s options (spec, character, level, ahead, below, top, source,
    character_source, root, cache, workers). owner_sync.py calls this with an
    argparse.Namespace to upload the result.
    """
    spec = SPECS[args.spec]
    candidates = getattr(args, "candidates", False)

    root = ap.resolve_wow_root(args.root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    addons = forever / "Interface" / "AddOns"
    slug = args.character
    if not slug:
        from leveling_route import local_slug
        slug = local_slug("~/.config/wow-forever/local.md")
        if not slug:
            sys.exit("no API 角色 slug in local.md; pass --character 名字-姓氏")

    # Character: Syndicator or the character API, whichever is newer.
    syndicator = si.find_saved_files(root)
    local = local_character(syndicator[0], slug.replace("-", " ", 1)) if syndicator and args.character_source != "api" else None
    remote = None
    if args.character_source != "local":
        try:
            remote = api_character(slug)
        except (SystemExit, OSError, ValueError) as error:
            print(f"character API failed: {error}", file=sys.stderr)
    for data, kind in ((local, "local"), (remote, "api")):
        if data:
            data["kind"] = kind
    who, other_who = pick(local, remote, args.character_source)
    if who is None:
        sys.exit("no character data: /reload in game for Syndicator, or check the API slug and credentials")
    if who["class"] != spec["class"]:
        sys.exit(f"{slug} is {who['class']}; --spec {args.spec} is for {spec['class']}")
    level = args.level or who["level"]
    if not level:
        sys.exit("no level in the character data; pass --level")
    name = slug.replace("-", " ", 1)
    weights, weights_source, unit = character_weights(addons, syndicator, name, args.spec, level)
    item_data = None
    if unit == BIS_UNIT:
        saved = syndicator[0].with_name("ForeverLevelingBiS.lua") if syndicator else None
        item_data = leveling_bis.ItemData(addons, saved, name, args.spec, level, who.get("race_id"))
        if item_data.missing:
            weights_source += "，插件資料不完整，缺少 " + "、".join(item_data.missing)
        else:
            weights_source += "，含單件特效"
    owned = list(who["items"])
    if who["kind"] == "api" and local:
        # The API has no bags, bank or mail; what Syndicator saw worn is still owned (a set swap
        # since then moves it to the bags), so it counts too.
        worn = {(o[0], o[1]) for o in owned}
        owned += [o if o[3] != "equipped" else (o[0], o[1], o[2], "之前穿著")
                  for o in local["items"] if (o[0], o[1]) not in worn]

    # Listings: Auctionator's last full scan or the auction API, whichever is newer.
    scan = None
    if args.source != "api":
        save = next(iter(ap.find_saved_files(root)), None)
        full = ap.last_full_scan(save) if save else None
        prices = (ap.load_price_db(save).get("PvP Horde") or {}) if full else {}
        if full and prices:
            try:
                snapshot = ap.horde_full_scan(save, same_visit=True, with_ref=True)
            except (OSError, ValueError, IndexError):
                snapshot = None
            present = {i: row.get("q") for i, row in snapshot[1].items()} if snapshot else None
            suffixes = suffix_bonus(addons)
            scan = {"kind": "scan", "at": full[0], "mode": full[1] + ("＋無限副本手冊快照" if snapshot else "，件數是當天看過最多，可能含已賣掉的"),
                    "rows": scan_listings(prices, full[0], suffixes, present),
                    "sure": confirmed_randoms(prices, full[0], suffixes, present)}
    api = None
    lowest_quantities = {}
    if args.source != "scan":
        try:
            if candidates:
                rows, at = api_listings(lowest_quantities)
            else:
                rows, at = (getattr(args, "api_listings", None) or api_listings)()  # owner_sync shares one fetch
            api = {"kind": "api", "at": at, "rows": rows}
        except (SystemExit, OSError, ValueError) as error:
            print(f"auction API failed: {error}", file=sys.stderr)
    market, other_market = pick(scan, api, args.source)
    if market is None:
        sys.exit("no listings: run a full scan and /reload, or check the API credentials")
    unsure = set()
    if market is scan and api is not None and args.source == "auto":
        # Auctionator keeps every suffix seen that day and the snapshot counts by item id, so a
        # random-stat item whose suffix counts do not add up to the snapshot's units may have sold
        # one; those come from the API, which lists each auction's bonus ids.
        sure = scan["sure"]
        randoms = {i for i, bonus in scan["rows"] if bonus}
        unsure = randoms - set(sure)
        scan["rows"] = {**{k: v for k, v in scan["rows"].items()
                           if k[0] not in randoms or (k[0] in sure and k[1] in sure[k[0]])},
                        **{k: v for k, v in api["rows"].items() if k[0] in unsure}}
        scan["note"] = (f"隨機屬性裝備 {len(randoms & set(sure))} 種從掃描確認仍在架上的後綴；"
                        f"{len(unsure)} 種分不出，用拍賣 API {stamp(api['at'])}")

    gear, sub_names = parse_gear((addons / "DungeonsForeverGear/Core/Data/zhTW/Data_Gear.lua").read_text(encoding="utf-8"))
    allowed_subs = spec["armor"] | spec["subs"]
    if candidates:
        allowed_subs |= {"皮甲"} if getattr(args, "no_cloth", False) else {"布甲", "皮甲"}

    # The worn item is the baseline, so one the table lacks would hide behind a weaker bag item.
    missing = sorted({o[0] for o in owned if o[3] in WORN and o[0] not in gear})
    worn_extra = {key[0]: info for key, payload in fetch_all(args.cache, [(i, ()) for i in missing], args.workers).items()
                  if (info := tooltip_gear(payload))} if missing else {}

    def fits(item_id):
        """(slot, subclass name, addon's required level) when the spec can use the item, else None."""
        if item_data and not item_data.allowed(item_id):
            return None
        if item_id in gear:
            g = unpack_gear(gear[item_id][1])
            slot, sub, req = g["slot"], sub_names.get((g["class"], g["subclass"]), ""), g["req"]
        elif item_id in worn_extra:
            slot, sub, req = worn_extra[item_id]
        else:
            return None
        if slot not in spec["slots"]:
            return None
        if slot not in ACCESSORY and slot != "Held In Off-hand" and sub not in allowed_subs:
            return None
        return slot, sub, req

    lo, hi = level - args.below, level + args.ahead
    wanted = {}
    for (item_id, bonus), price in market["rows"].items():
        info = fits(item_id)
        if info and (not info[2] or lo <= info[2] <= hi):
            wanted.setdefault(item_id, {})[bonus] = price

    craftable = {}
    for item_id, recipe in getattr(args, "craftable", {}).items():
        info = fits(item_id)
        if info and info[2] and lo <= info[2] <= hi:
            craftable[item_id] = recipe
    tips = fetch_all(args.cache, [(i, ()) for i in set(wanted) | set(craftable) | {o[0] for o in owned if fits(o[0])}], args.workers)

    def is_random(i):
        if item_data and item_data.items.get(i, {}).get("rand"):
            return True
        return (parse_tooltip(tips.get((i, ()))) or {}).get("random")

    extra = {(i, b) for i, groups in wanted.items() if is_random(i) for b in groups if b}
    extra |= {(o[0], o[1]) for o in owned if o[1] and fits(o[0]) and is_random(o[0])}
    tips.update(fetch_all(args.cache, sorted(extra), args.workers))
    vendor_prices = catalog_vendor_prices()

    def item_for(item_id, bonus):
        random = is_random(item_id)
        if random and not bonus:
            return None  # stats unknown without the suffix
        item_bonus = bonus if random else ()
        data = tips.get((item_id, item_bonus))
        slot, sub, _ = fits(item_id)
        parsed = scored_item(data, item_id, item_bonus, slot, weights, item_data, include_tooltip=candidates)
        if parsed and candidates:
            parsed.update(slot=slot, subclass=sub)
            if sub == "板甲":
                parsed["req"] = max(spec["plate_at"], parsed["req"])
        return parsed

    def plate_ok(sub, req):
        return sub != "板甲" or max(level, req) >= spec["plate_at"]

    def offer_fields(item, price):
        item_id, bonus = item["id"], item["bonus"]
        price_source = api if item_id in unsure else market
        listed_at = datetime.datetime.fromtimestamp(price_source["at"], TAIPEI).isoformat() if price_source["at"] else None
        tooltip = (tips.get((item_id, bonus)) or {}).get("tooltip")
        vendor_sell = vendor_prices.get(item_id)
        if bonus or vendor_sell is None:
            exact_sell = tooltip_vendor_sell(tooltip)
            if exact_sell is not None:
                vendor_sell = exact_sell
        return {**gear_cost(price, vendor_sell), "priceAt": listed_at}

    sources = [source_line("角色", who, other_who, {"local": "Syndicator", "api": "角色 API"}),
               source_line("拍賣", market, other_market, {"scan": f"拍賣小幫手完整掃描（{scan['mode'] if scan else ''}）",
                                                         "api": "拍賣 API"})]
    if who["kind"] == "api":
        sources.append(f"背包、銀行、信箱：Syndicator {stamp(local['at'])}" if local else
                       "背包、銀行、信箱：沒讀到，只跟身上穿的比")

    # Keep the same buying baseline even when the character last logged out in the other spec.
    slots, inventory = {}, []
    unique_owned = set()
    for item_id, bonus, _, where in owned:
        info = fits(item_id)
        item = item_for(item_id, bonus) if info else None
        if not item:
            continue
        item["where"] = where
        if item.get("unique") and info[0] in PAIRED:
            unique_owned.add(item_id)
        if candidates and item["req"] <= hi:
            inventory.append(item)
        slot, sub, _ = info
        if item["req"] > level or not plate_ok(sub, item["req"]) or (slot in ARMOR_SLOTS and sub not in spec["armor"]):
            continue
        group = slots.setdefault(SLOT_NAMES[slot], {"slot": slot, "owned": {}, "offers": {}})
        key = (item_id, item["bonus"])
        if key not in group["owned"] or where == "equipped":
            group["owned"][key] = item
    for group in slots.values():
        keep = 2 if group["slot"] in PAIRED else 1
        mine = sorted(group["owned"].values(), key=lambda i: -i["score"])[:keep]
        group["best"] = mine
        group["replace"] = mine[-1] if len(mine) == keep else None

    if candidates:
        listings = []
        for item_id, groups in wanted.items():
            for bonus, (price, units) in groups.items():
                item = item_for(item_id, bonus)
                if item and lo <= item["req"] <= hi:
                    old = slots.get(SLOT_NAMES[item["slot"]], {}).get("replace")
                    if item_id in unique_owned:
                        # Keep full price data for --candidates, without suggesting a second copy.
                        item["owned_unique"] = True
                    elif old:
                        item["vs_owned"] = dict(comparison(item, old), where=old["where"])
                    from_api = market is api or item_id in unsure
                    listings.append(dict(item, listing_bonus=bonus, price=price, units=units,
                                         price_source="api" if from_api else "scan",
                                         units_at_price=lowest_quantities.get((item_id, bonus)) if from_api else None,
                                         **offer_fields(item, price)))
        compare_equipped(inventory, listings)
        return {"character": slug, "spec": args.spec, "level": level, "sources": sources, "unit": unit,
                "weights": weights, "weights_source": weights_source,
                "owned": inventory, "offers": listings}

    for item_id, groups in wanted.items():
        if item_id in unique_owned:
            continue
        info = fits(item_id)
        merged = {}
        for bonus, (low, units) in groups.items():
            item = item_for(item_id, bonus)
            if not item or (item["quality"] or 0) < 2:
                continue
            key = (item_id, item["bonus"])
            if key in merged:
                merged[key]["price"] = min(merged[key]["price"], low)
                merged[key]["units"] += units
            else:
                merged[key] = dict(item, price=low, units=units)
        for key, item in merged.items():
            if lo <= item["req"] <= hi and plate_ok(info[1], item["req"]):
                item.update(offer_fields(item, item["price"]))
                group = slots.setdefault(SLOT_NAMES[info[0]], {"slot": info[0], "owned": {}, "offers": {}})
                group["offers"][key] = item

    for item_id, recipe in craftable.items():
        info = fits(item_id)
        item = item_for(item_id, ())
        if item and lo <= item["req"] <= hi and plate_ok(info[1], item["req"]):
            group = slots.setdefault(SLOT_NAMES[info[0]], {"slot": info[0], "owned": {}, "offers": {}})
            group.setdefault("crafts", []).append({"id": item_id, "name": item["name"], "level": item["req"],
                "score": item["score"], "reagents": recipe["reagents"]})

    result = []
    for label, group in slots.items():
        mine = group.get("best", [])
        baseline = group["replace"]["score"] if group.get("replace") else 0
        offers = sorted((dict(o, gain=round(o["score"] - baseline, 2)) for o in group["offers"].values()
                         if o["score"] > baseline), key=lambda o: (-o["gain"], o["price"]))
        now = [o for o in offers if o["req"] <= level][:args.top]
        later = [o for o in offers if o["req"] > level][:args.top]
        for o in now + later + mine:
            o["name"] = display_name(args.cache, o)
        result.append({"slot": label, "key": group["slot"], "owned": mine, "baseline": baseline,
                       "now": now, "later": later, "crafts": [r for r in group.get("crafts", []) if r["score"] > baseline]})
    order = list(dict.fromkeys(SLOT_NAMES.values()))
    result.sort(key=lambda r: order.index(r["slot"]))

    if args.spec == "holy":
        for row in result:
            if row["slot"] == "盾牌":
                row["slot"] = "副手"
    return {"character": slug, "spec": args.spec, "label": spec["label"], "level": level, "unit": unit,
            "weights": weights, "weights_source": weights_source, "sources": sources, "slots": result,
            "character_source": {"kind": who["kind"], "at": who["at"]},
            "listing_source": {"kind": market["kind"], "at": market["at"], "mode": market.get("mode"),
                               "note": market.get("note")}}


if __name__ == "__main__":
    main()
