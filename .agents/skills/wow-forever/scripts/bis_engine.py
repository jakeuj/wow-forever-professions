#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["lupa>=2"]
# ///
"""Score paladin gear with the installed Forever Leveling BiS, outside the game.

Runs the addon's own Lua (up to UI.lua, plus EnchantsView.lua) in an embedded Lua 5.1 with the WoW
API stubbed out, for an Undead paladin on the addon's default weights. Reads the install, never
writes to it. Unlike auction_gear.py this covers Holy, whole sets, enchants and hit caps.

    uv run bis_engine.py set --spec holy                 # whole T1 set, as the window's left column
    uv run bis_engine.py set --spec holy --preset preraid  # without raids, PvP or owned items
    uv run bis_engine.py rank --spec prot --slot legs    # best items for one slot without raids
    uv run bis_engine.py score 15066 10280/12754         # one item, or item/bonus ids for a suffix
    uv run bis_engine.py enchants --spec holy --slot head
    uv run bis_engine.py offers offers.json --spec holy  # auction_gear.py --candidates --json output
    uv run bis_engine.py check                           # published scores against this version

Without uv, install lupa first and use python. Scores of one item leave out set bonuses and enchants.
"""

import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys

from auctionator_prices import resolve_wow_root
from inspect_install import read_toc

ADDON = "ForeverLevelingBiS"
SPECS = {"holy": ("holy", "held"), "prot": ("protection", "shield"), "ret": ("retribution", "twohand")}
SPEC_NAMES = {"神聖": "holy", "防護": "prot"}
SLOT_NAMES = {"頭": "head", "頸": "neck", "背": "back", "胸": "chest", "腕": "wrist", "手": "hands", "腿": "legs",
              "腳": "feet", "主手": "mainhand", "盾": "offhand"}
SHIELD = 279262  # what the shield enchants are scored on
SLOTS = ("head", "neck", "shoulder", "back", "chest", "wrist", "hands", "waist", "legs", "feet",
         "finger", "trinket", "mainhand", "offhand", "ranged")
REPO = Path(__file__).resolve().parents[4]
GUIDE = REPO / "guides/paladin/bis/index.html"
TABLE = Path(__file__).resolve().parents[1] / "references/class-gear-stats.md"

# Just enough of the client for the addon's data and scoring files to load. Undead, Horde, zhTW.
CLIENT = r'''
local function stub() return setmetatable({}, { __index = function() return function() end end }) end
local function none() end
local function zero() return 0 end
local function no() return false end
CreateFrame, CreateFont = stub, stub
UIParent, GameTooltip, DEFAULT_CHAT_FRAME, Minimap, WorldFrame = stub(), stub(), stub(), stub(), stub()
function GetLocale() return "zhTW" end
function UnitClass() return "聖騎士", "PALADIN", 2 end
function UnitRace() return "不死族", "Scourge", 5 end
function UnitLevel() return 60 end
function UnitFactionGroup() return "Horde", "部落" end
function UnitName() return "Test" end
UnitFullName = UnitName
function UnitGUID() return "Player-1-1" end
function UnitSex() return 2 end
function GetRealmName() return "Realm" end
GetNormalizedRealmName = GetRealmName
GetTime, debugprofilestop, GetNumSkillLines, GetNumTalentTabs = zero, zero, zero, zero
InCombatLockdown, IsLoggedIn, IsSpellKnown = no, no, no
hooksecurefunc, GetInventoryItemLink, GetInventoryItemID = none, none, none
GetSpellInfo, GetItemInfo, GetProfessions = none, none, none
time, date = os.time, os.date
function GetBuildInfo() return "1.60.1", "0", "", 16001 end
function geterrorhandler() return error end
function securecallfunction(f, ...) return f(...) end
function wipe(t) for k in pairs(t) do t[k] = nil end return t end
table.wipe = wipe
tinsert, tremove, sort = table.insert, table.remove, table.sort
format, strlower, strupper, strfind, strmatch, gsub, strsub =
  string.format, string.lower, string.upper, string.find, string.match, string.gsub, string.sub
floor, ceil, max, min, abs = math.floor, math.ceil, math.max, math.min, math.abs
function strtrim(s) return (s:gsub("^%s+", ""):gsub("%s+$", "")) end
function strsplit(sep, s, n)
  local out, from = {}, 1
  while true do
    local a = s:find(sep, from, true)
    if not a or (n and #out + 1 >= n) then out[#out + 1] = s:sub(from) return unpack(out) end
    out[#out + 1] = s:sub(from, a - 1); from = a + #sep
  end
end
function CopyTable(t) local o = {} for k, v in pairs(t) do o[k] = type(v) == "table" and CopyTable(v) or v end return o end
C_Timer = { After = none, NewTimer = stub, NewTicker = stub }
SlashCmdList, StaticPopupDialogs, UISpecialFrames = {}, {}, {}
local function bits(f) return function(a, b)
  local r, p = 0, 1
  while a > 0 or b > 0 do
    if f(a % 2 == 1, b % 2 == 1) then r = r + p end
    a, b, p = floor(a / 2), floor(b / 2), p * 2
  end
  return r
end end
bit = { band = bits(function(a, b) return a and b end), bor = bits(function(a, b) return a or b end),
        lshift = function(a, n) return a * 2 ^ n end, rshift = function(a, n) return floor(a / 2 ^ n) end }
ns = {}
function LOAD(source, name)
  local chunk, problem = loadstring(source, "@" .. name)
  if not chunk then error(problem, 0) end
  chunk("ForeverLevelingBiS", ns)
end
'''

QUERIES = r'''
-- Item class -> slot group. ns.SlotGroups leaves the hands to the weapon setup.
local SLOT = { [13] = "mainhand", [17] = "mainhand", [21] = "mainhand", [14] = "offhand", [22] = "offhand", [23] = "offhand" }
for _, g in ipairs(ns.SlotGroups) do for inv in pairs(g.inv or {}) do SLOT[inv] = g.key end end
-- The hit talents a level-60 Protection build takes. Without them the set reaches for more hit gear.
local ENTRY = { talentRanks = { [20189] = 3, [20096] = 5 }, talentClass = "PALADIN", class = "PALADIN", level = 60 }

local function Player(spec, setup, level)
  local p = ns.GetPlayer()
  p.level, p.spec, p.setup = level, spec, setup
  return p
end

-- nil for a suffix the data doesn't know: in game its stats come from the client's own tooltip.
function ITEM(id, bonus, name)
  local item = ns.Items[id]
  if not item then return end
  if bonus and bonus ~= "" then
    local _, count = bonus:gsub("%d+", "")
    local link = ("|cff1eff00|Hitem:%d::::::::60:1486::1:%d:%s:|h[x]|h|r"):format(id, count, bonus)
    return ns.LinkSuffix(link, item) and ns.LinkItem(id, link) or nil
  end
  for _, s in ipairs(name and ns.ItemSuffixes(item) or {}) do
    local words = ns.SuffixText(s.id)
    if words and name:sub(1, #words) == words then return ns.SuffixedItem(item, s.id) end
  end
  return item
end

function SCORE(item, spec, setup, level)
  local slot = item and SLOT[item.slot]
  if slot then return ns.SlotScorer(Player(spec, setup, level), {})(item, slot, false), slot end
end

-- The addon's own list of what this spec can use without raids, scored one item at a time. It hides
-- crafts that bind to the crafter unless you have the profession: count every one as yours, and say so.
local CRAFTER = CopyTable(ENTRY)
CRAFTER.professions = setmetatable({}, { __index = function() return true end })

function RANK(spec, setup, level, slot)
  local p, out = Player(spec, setup, level), {}
  p.alt = ns.INSPECTED
  local all = ns.WithPreset(ns.Preset("preraid"), CRAFTER, function() return ns.Rank(p, {})[slot].all end)
  for _, e in ipairs(all) do
    local kinds, names = {}, {}
    for _, s in ipairs(e.item.sources or {}) do
      if not s.raid and s.side ~= 1 then
        kinds[(ns.SourceLabels[ns.SourceKind(s)] or s.type) .. (s.bop and "（限自己做）" or "")] = true
      end
    end
    for kind in pairs(kinds) do names[#names + 1] = kind end
    table.sort(names)
    out[#out + 1] = { SCORE(e.item, spec, setup, level) or 0, e.id, (ns.SuffixText(e.item.suffix) or "") .. ns.ItemName(e.id),
                      table.concat(names, "、"), e.item.reqLevel or 0 }
  end
  table.sort(out, function(a, b) return a[1] > b[1] end)
  return out
end

function ENCHANTS(spec, setup, level, slot, id)
  local out, found = {}, ns.EnchantsFor(slot, Player(spec, setup, level), id and ns.Items[id])
  for _, e in ipairs(found and found.ranked or {}) do out[#out + 1] = { e.score, e.e.text .. "  " .. e.e.name, e.e.item or e.e.id } end
  return out
end

function SET(spec, setup, preset)
  local p, out = Player(spec, setup, 60), {}
  p.alt = ns.INSPECTED
  return ns.WithPreset(ns.Preset(preset), ENTRY, function()
    local ranked = ns.Rank(p, {})
    for _, g in ipairs(ns.SlotGroups) do
      for place = 1, g.slots or 1 do
        local e = ranked[g.key] and ns.SlotPick(ranked[g.key], place)
        if e then out[#out + 1] = { g.key, e.id, ns.ItemName(e.id), e.score or 0 } end
      end
    end
    return out, ranked.planTotal
  end)
end
'''


class Engine:
    def __init__(self, folder):
        try:
            from lupa import lua51
        except ImportError:
            raise SystemExit("缺少 lupa。用 uv run 執行這支腳本，或先安裝 lupa。")
        self.version = read_toc(folder / f"{ADDON}.toc").get("version")
        self.lua = lua51.LuaRuntime(encoding="utf-8", unpack_returned_tuples=True)
        self.lua.execute(CLIENT)
        self.call = self.lua.globals()
        for name in load_order((folder / f"{ADDON}.toc").read_text(encoding="utf-8-sig")):
            source = (folder / name).read_text(encoding="utf-8-sig")
            if name == "Core.lua":
                source += "\nns.ApplyOverridesNow = ApplyOverrides\n"  # normally runs at login
            if name == "EnchantsView.lua":
                self.lua.execute("ns.UI = setmetatable({}, { __index = function() return function() end end })")
            self.call.LOAD(source, name)
        self.lua.execute("ns.db, ns.charDB = ns.db or {}, ns.charDB or {}; ns.ApplyOverridesNow()")
        self.lua.execute(QUERIES)
        if not self.lua.eval("ns.EnchantsView and ns.EnchantsView.Takes ~= nil"):
            raise SystemExit("EnchantsView.lua 沒有載入，整套會漏算附魔。請核對新版插件。")

    def score(self, item_id, spec, level, bonus=(), name=None):
        """(score, slot group), or (None, None) for an item the addon lacks or this spec can't use."""
        item = self.call.ITEM(item_id, ":".join(map(str, bonus)), name)
        return (self.call.SCORE(item, *SPECS[spec], level) or (None, None)) if item else (None, None)

    def rank(self, spec, level, slot):
        return [tuple(row.values()) for row in self.call.RANK(*SPECS[spec], level, slot).values()]

    def enchants(self, spec, level, slot, item_id=None):
        return [tuple(row.values()) for row in self.call.ENCHANTS(*SPECS[spec], level, slot, item_id).values()]

    def set(self, spec, preset="t1"):
        rows, total = self.call.SET(*SPECS[spec], preset)
        return [tuple(row.values()) for row in rows.values()], total


def load_order(toc):
    """Lua files up to UI.lua for zhTW, then EnchantsView.lua: without it no enchant counts."""
    names = []
    for line in toc.splitlines():
        match = re.fullmatch(r"([^#\s]\S*\.lua)(?:\s+\[AllowLoadTextLocale (\w+)\])?", line.strip())
        if match and match[1] == "UI.lua":
            return names + ["EnchantsView.lua"]
        if match and match[2] in (None, "zhTW"):
            names.append(match[1].replace("\\", "/"))
    raise SystemExit("TOC 找不到 UI.lua。請核對新版插件的載入順序。")


def bargains(engine, data, spec, level):
    """({slot: (item to beat, listings that beat it and every cheaper one)}, names left unscored)."""
    unscored = []

    def scored(row):
        value, slot = engine.score(row["id"], spec, level, row.get("bonus") or ())
        if value is None:
            unscored.append((row.get("where"), row["name"]))
        return value, slot

    owned = {}
    for row in data["owned"]:
        value, slot = scored(row)
        if value:
            owned.setdefault(slot, []).append((value, row["name"]))
    best = {}
    for slot, rows in owned.items():
        rows.sort(reverse=True)
        if slot in ("finger", "trinket"):  # two places: a new one replaces the worse of the best two
            rows = rows[1:]
        best[slot] = rows[0] if rows else None
    out = {}
    for row in sorted((r for r in data["offers"] if r.get("price")), key=lambda r: r["price"]):
        if row.get("owned_unique"):
            continue
        value, slot = scored(row)
        if value and row.get("req", 0) <= level:
            kept = out.setdefault(slot, [])
            bar = kept[-1][0] if kept else (best.get(slot) or (0, ""))[0]
            if value > bar:
                kept.append((value, row["name"], row["price"] / 10000, row.get("units"), row.get("price_source")))
    return {slot: (best.get(slot), out[slot]) for slot in SLOTS if out.get(slot)}, unscored


def published(guide, table):
    """(where, spec, level, item id, name, score) for every score on the guide page and in the skill."""
    for line in table.splitlines():
        if match := re.match(r"\| (防護|神聖)\S+ \|", line):
            for name, item, score in re.findall(r"([^\s|，。]+) `(\d+)` (\d+\.\d)", line):
                yield "技能表", SPEC_NAMES[match[1]], 60, int(item), name, float(score)
    part = guide[guide.index('aria-labelledby="budget"'):]
    part = part[:part.index("</table>")]
    levels = [int(n) for n in re.findall(r'<th scope="col">(\d+) 級</th>', part)]
    for row in part.split("<tr>")[2:]:
        links = re.findall(r'item=(\d+)">([^<]+)</a>(?: (\d+\.\d))?', row)
        spec = SPEC_NAMES[re.search(r"<small>(防護|神聖)", row)[1]]
        for level, score in zip(levels, re.findall(r"<td>(\d+\.\d)</td>", row)):
            yield "過渡裝", spec, level, int(links[0][0]), links[0][1], float(score)
        for item, name, score in links[1:]:
            if score:
                yield "過渡裝", spec, 60, int(item), name, float(score)
    part = guide[guide.index('aria-labelledby="coin-title">\n          <thead>'):]
    for row in part[:part.index("</table>")].split("<tr>")[2:]:
        if scores := re.findall(r"<td>(\d+\.\d)</td>", row):
            item, name = re.search(r'item=(\d+)">([^<]+)</a>', row).groups()
            for spec, score in zip(("prot", "holy"), scores, strict=True):
                yield "真幣", spec, 60, int(item), name, float(score)


def published_enchants(guide, table):
    """(where, spec, slot, enchanter's spell or applied item id, score) for every enchant score."""
    for spec, slot, enchant, score in re.findall(r'data-enchant="(\w+)/(\w+)/(\d+)">(\d+\.\d)', guide):
        yield "附魔頁", spec, slot, int(enchant), float(score)
    slot = "(?:" + "|".join(SLOT_NAMES) + ")"
    row = rf"\| [^|`]+ `(\d+)`[^|]* \| ({slot}(?:、{slot})*) \| (\d+(?:\.\d)?) \| (\d+(?:\.\d)?) \|"
    for enchant, slots, *scores in re.findall(row, table):
        for slot in slots.split("、"):
            for spec, score in zip(("prot", "holy"), scores):
                yield "附魔技能表", spec, SLOT_NAMES[slot], int(enchant), float(score)


def published_sets(guide):
    """Current picks by slot. Keep both copies of a pair, but ignore which one appears first."""
    slots = dict(zip("頭部 頸部 肩部 背部 胸部 手腕 手部 腰部 腿部 腳部 戒指 飾品 主手 副手 聖契".split(), SLOTS, strict=True))
    totals = dict(re.findall(r'data-set-total="([^"]+)">(\d+\.\d+)</td>', guide))
    pre = guide.split('id="preraid-gear"', 1)[1].split("</table>", 1)[0]
    for col, spec in enumerate(("prot", "holy")):
        section = guide.split(f'<section class="gear-list" id="{spec}"', 1)[1].split("</section>", 1)[0]
        raid = Counter()
        for row in section.split("</li>")[:-1]:
            slot = re.search(r'class="slot">([^<]+)<', row)[1].rstrip("ⅠⅡ")
            item = re.search(r'class="item [^"]*" href="[^"]*item=(\d+)"', row)[1]
            raid[slots[slot], int(item)] += 1
        yield "t1", spec, raid, totals.get(f"t1/{spec}")
        gear = Counter()
        for row in pre.split("<tbody>", 1)[1].split("</tr>")[:-1]:
            slot = re.search(r'scope="row">([^<]+)<', row)[1].rstrip("ⅠⅡ")
            items = re.findall(r'item=(\d+)"', row)
            if len(items) != 2:
                raise SystemExit(f"團本前{slot}應各列一件防護和神聖裝備，讀到 {len(items)} 件。")
            gear[slots[slot], int(items[col])] += 1
        yield "preraid", spec, gear, totals.get(f"preraid/{spec}")


def check_sets(engine, guide):
    problems = []
    for preset, spec, page, score in published_sets(guide):
        rows, total = engine.set(spec, preset)
        picks = Counter((slot, item) for slot, item, _, _ in rows)
        label = spec + (" 團本 T1" if preset == "t1" else " 團本前")
        print(f"{label}：頁面 {page.total()} 件，算出 {len(rows)} 件，總分 {total:.1f}")
        if score != f"{total:.1f}":
            problems.append(f"{label} 總分：寫 {score}，算出 {total:.1f}")
        for slot, item in (page - picks).elements():
            problems.append(f"{label} {slot} 頁面有、算出沒有：{item}")
        for slot, item in (picks - page).elements():
            problems.append(f"{label} {slot} 算出有、頁面沒有：{item}")
    return problems


def check(engine, guide, table):
    problems, count = [], 0
    ranked = {}
    for where, spec, slot, enchant, score in published_enchants(guide, table):
        if (spec, slot) not in ranked:
            rows = engine.enchants(spec, 60, slot, SHIELD if slot == "offhand" else None)
            ranked[spec, slot] = {row[2]: row[0] for row in rows}
        value = ranked[spec, slot].get(enchant, 0)  # the addon leaves out what the spec gets nothing from
        count += 1
        if abs(value - score) > 0.06:
            problems.append(f"{where} {spec} {slot} {enchant}：寫 {score}，算出 {round(value, 1)}")
    print(f"附魔分數核對 {count} 筆，不符 {len(problems)} 筆")
    count = 0
    for where, spec, level, item, name, score in published(guide, table):
        value, _ = engine.score(item, spec, level, name=name)
        count += 1
        if value is None or abs(value - score) > 0.06:
            problems.append(f"{where} {spec} {level} 級 {name} {item}：寫 {score}，算出 {value and round(value, 1)}")
    problems.extend(check_sets(engine, guide))
    print(f"單件分數核對 {count} 筆，全部不符合計 {len(problems)} 筆")
    for line in problems:
        print("  " + line)
    return not problems


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", help="WoW install root (default: local.md)")
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("set", "rank", "enchants", "score", "offers", "check"):
        sub = commands.add_parser(name)
        if name not in ("score", "check"):
            sub.add_argument("--spec", choices=SPECS, required=True)
        if name in ("rank", "enchants", "offers"):
            sub.add_argument("--level", type=int, default=60)
        if name == "set":
            sub.add_argument("--preset", choices=("t1", "preraid"), default="t1")
        if name in ("rank", "enchants"):
            sub.add_argument("--slot", choices=SLOTS, required=True)
            sub.add_argument("--top", type=int, default=10)
        if name == "enchants":
            sub.add_argument("--item", type=int, help="item it goes on, such as a shield against a held off hand")
        if name == "score":
            sub.add_argument("items", nargs="+", metavar="ID[/BONUS.BONUS]")
            sub.add_argument("--level", type=int, nargs="+", default=[60])
        if name == "offers":
            sub.add_argument("file", type=Path)
    args = parser.parse_args()

    root = resolve_wow_root(args.root)
    client = root if root.name.lower() == "_forever_" else root / "_forever_"
    folder = client / "Interface/AddOns" / ADDON
    if not folder.is_dir():
        sys.exit(f"找不到 {folder}")
    engine = Engine(folder)
    print(f"Forever Leveling BiS {engine.version}，預設權重，不死族聖騎士")

    if args.command == "set":
        rows, total = engine.set(args.spec, args.preset)
        for slot, item, name, score in rows:
            print(f"{slot:9} {score:6.1f}  {name} {item}")
        print(f"整套總分 {total:.1f}，含附魔、套裝與命中")
    elif args.command == "rank":
        for score, item, name, sources, req in engine.rank(args.spec, args.level, args.slot)[:args.top]:
            print(f"{score:6.1f}  {name} {item}  需求 {req}  {sources}")
    elif args.command == "enchants":
        for score, name, _ in engine.enchants(args.spec, args.level, args.slot, args.item)[:args.top]:
            print(f"{score:6.1f}  {name}")
    elif args.command == "score":
        for text in args.items:
            item, _, bonus = text.partition("/")
            print(engine.call.ns.ItemName(int(item)), text)
            for spec in SPECS:
                values = (engine.score(int(item), spec, level, re.findall(r"\d+", bonus))[0] for level in args.level)
                print(f"  {spec:5}" + "".join(f"  {level} 級 {value:6.1f}" if value is not None else f"  {level} 級      —"
                                             for level, value in zip(args.level, values)))
    elif args.command == "offers":
        data = json.loads(args.file.read_text(encoding="utf-8-sig"))
        print("\n".join(data["sources"]))
        found, unscored = bargains(engine, data, args.spec, args.level)
        for slot, (mine, rows) in found.items():
            print(f"{slot}（要勝過持有的 {f'{mine[1]} {mine[0]:.1f}' if mine else '空位'}）")
            for score, name, gold, units, source in rows:
                print(f"  {score:6.1f}  {name}  {gold:.2f} 金 ×{units}  {source}")
        owned = [name for where, name in unscored if where]
        print(f"插件沒有資料而未評分：掛單 {len(unscored) - len(owned)} 筆，持有 {'、'.join(owned) or '無'}")
    elif not check(engine, GUIDE.read_text(encoding="utf-8"), TABLE.read_text(encoding="utf-8")):
        sys.exit(1)


if __name__ == "__main__":
    main()
