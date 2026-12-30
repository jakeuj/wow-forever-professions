"""Read the installed Forever Leveling BiS tables. Never run Lua or write to the game."""
import math
import re
from collections import Counter

from auctionator_prices import LuaReader


# Paladins share one set of saved profiles per spec. These are the default setup keys.
SPECS = {"ret": ("retribution", "twohand"), "prot": ("protection", "shield"), "holy": ("holy", "held")}
STATS = {
    "str": "STR", "agi": "AGI", "sta": "STA", "int": "INT", "spi": "SPI",
    "armor": "ARMOR", "armorbonus": "BARMOR", "defrtng": "DEF", "block": "BLOCKV",
    "dodgePct": "DODGE", "parryPct": "PARRY", "blockPct": "BLOCKP",
    "atkpwr": "AP", "dps": "DPS", "speed": "SPEED", "speedRef": "SPEED_REF",
    "hitPct": "HIT", "critPct": "CRIT", "hastePct": "HASTE", "expPct": "EXPERTISE",
    "splpwr": "SP", "spldmg": "DMG", "splheal": "HEAL", "holsplpwr": "HOLY",
    "firsplpwr": "FIRE", "shasplpwr": "SHADOW", "manargn": "MP5", "splpen": "PEN",
    "wpndmg": "WEAPON_DAMAGE",
    # What a weapon scores 0.4, 0.8 and 1.2 s off the reference speed, in place of SPEED (level 60).
    "speedFastA": "SPEED_FAST_A", "speedFastB": "SPEED_FAST_B", "speedFastC": "SPEED_FAST_C",
    "speedSlowA": "SPEED_SLOW_A", "speedSlowB": "SPEED_SLOW_B", "speedSlowC": "SPEED_SLOW_C",
}


def _table(path, assignment):
    text = path.read_text(encoding="utf-8-sig")
    match = re.search(r"^\s*" + re.escape(assignment) + r"\s*=\s*(?=\{)", text, re.M)
    if not match:
        raise ValueError(f"找不到 {assignment}")
    reader = LuaReader(text)
    reader.i = match.end()
    return reader.value()


def _array(table):
    return [table[i] for i in sorted(k for k in table if isinstance(k, int))]


def _settings(saved, name):
    db = _table(saved, "ForeverLevelingBiSDB") if saved and saved.is_file() else {}
    character = next((c for key, c in db.get("chars", {}).items() if key.partition("-")[0] == name), {})
    return db, character


def _profile(db, character, spec, setup):
    group = db.get("weightProfiles", {}).get("sets", {}).get(f"PALADIN:{spec}:{setup}", {})
    picked = group.get("picked")
    if character.get("spec") != spec:
        for other in _array(character.get("offSpecs", {})):
            if other.get("spec") == spec and other.get("setup", setup) == setup:
                picked = other.get("weights", "default")
                break
    if picked is not None and picked != "default":
        return next((p for p in _array(group.get("list", {})) if p.get("id") == picked), None)


def _tune_tank(row, share):
    """Reweight the survival component, retaining spell damage as the paladin reference."""
    base = row["stats"]
    default = row["threatShare"]
    if share == default:
        return base
    if not 0.2 <= share <= 0.8:
        raise ValueError("防騎傷害比重超出範圍")
    adjustment = (default - share) / (share * (1 - default))
    survival = row["surv"]
    scale = 1 + adjustment * survival.get("spldmg", 0)
    result = {}
    for key in base.keys() | survival.keys():
        value = (base.get(key, 0) + adjustment * survival.get(key, 0)) / scale
        if key not in base and value < 0.005:
            continue
        result[key] = value if key == "speed" or base.get(key, 0) < 0 else max(0, value)
    return result


def read_weights(addons, saved, name, spec_key, level):
    """Return auction stat weights and a source label for a single comparison level."""
    spec, setup = SPECS[spec_key]
    folder = addons / "ForeverLevelingBiS"
    toc = (folder / "ForeverLevelingBiS.toc").read_text(encoding="utf-8-sig")
    version = re.search(r"^## Version:\s*(\S+)", toc, re.M)
    model = _table(folder / "Data/ModelWeights.lua", "ns.ModelWeights")["PALADIN"][spec]
    db, character = _settings(saved, name)
    profile = _profile(db, character, spec, setup)
    source = "自訂權重" if profile else "預設權重"
    if not character:
        source += "（未讀到角色設定）"
    rows = _array((profile or model.get("setups", {}).get(setup) or model)["brackets"])
    start = 1
    for row in rows:
        if level <= row["upTo"]:
            break
        start = row["upTo"] + 1
    else:
        raise ValueError("無適用的等級區間")
    raw = row["stats"]
    if not profile and row.get("surv"):
        share = character.get("tankShare", {}).get(f"PALADIN:{spec}", row["threatShare"])
        raw = _tune_tank(row, share)
        source += f"，傷害 {share:.0%}"
    weights = {key: raw[k] for k, key in STATS.items() if k in raw}
    if not weights or not all(math.isfinite(v) for v in weights.values()):
        raise ValueError("權重資料不完整")
    # Omitted stats in addon profiles carry zero weight. The built-in estimates
    # instead value bonus armor like armor and separate damage like spell power.
    if "ARMOR" in weights:
        weights.setdefault("BARMOR", 0)
    if "SP" in weights:
        weights.setdefault("DMG", 0)
    if "SPEED" in weights:
        weights.setdefault("SPEED_REF", row.get("speedRef", {}).get("speed", 3.3 if setup == "twohand" else 2.4))
    if "DPS" in weights:
        # Weights.lua derives +weapon damage from the measured speed (even on gear other than weapons).
        ref = raw.get("speedRef", row.get("speedRef", {}).get("speed", 2.4))
        weights["WEAPON_DAMAGE"] = weights["DPS"] / ref if ref > 0 else 0
    if not profile:
        # The addon's fallback for brackets without explicit percentage weights.
        crit, hit = {"ret": (25, 25), "prot": (8, 10), "holy": (6, 0)}[spec_key]
        weights.setdefault("CRIT", crit * level / 60)
        weights.setdefault("HIT", hit * level / 60)
    span = str(start) if start == row["upTo"] else f"{start}–{row['upTo']}"
    label = f"Forever Leveling BiS {version[1] if version else '版本未知'} {span} 級，{source}"
    if level == 60 and weights.get("HIT"):
        label += "，命中按未達上限估算"
    return weights, label


def _budget_column(item):
    """Scoring.lua SuffixSlotType, with Lua's one-based StatBudget columns."""
    if item["class"] == 2:
        return 1 if item["subclass"] in (1, 5, 6, 8, 10) else 4  # paladin melee weapons
    if item["slot"] in (1, 5, 7, 20):
        return 1
    return 2 if item["slot"] in (3, 6, 8, 10, 12) else 3


def _stats(row):
    # A paladin never attacks with an off-hand weapon. Ignore nested offHand values.
    return {STATS[k]: v for k, v in row.items() if k in STATS and isinstance(v, (int, float)) and v}


class ItemData:
    """Read the installed addon's item tables once per comparison, without executing Lua."""

    def __init__(self, addons, saved, name, spec_key, level, race_id=None):
        folder = addons / "ForeverLevelingBiS"
        self.missing = []

        def load(file, table=None):
            try:
                rows = _table(folder / f"{file}.lua", "ns." + (table or file.split("/")[-1]))
                if not isinstance(rows, dict):
                    raise ValueError
                return rows
            except (OSError, ValueError, IndexError, TypeError):
                self.missing.append(table or file.split("/")[-1])
                return {}

        self.spec = SPECS[spec_key][0]
        self.level = level
        self.items = load("Data/Items")
        self.hidden = set()
        for item_id, override in load("Data/Overrides").items():
            if override is False:
                self.hidden.add(item_id)
            else:
                self.items.setdefault(item_id, {}).update(override)
        self.effects = load("Data/ItemEffects")
        self.scales = load("Data/ItemEffects", "EffectLevelScales")
        self.model = load("Data/ModelEffects")
        self.trees = load("Data/Tables", "SuffixTrees")
        self.suffixes = load("Data/Tables", "Suffixes")
        self.budgets = load("Data/Tables", "StatBudget")
        names = load("Data/Names_zhTW", "LocalNames")
        self.names = names.get("item", {})
        self.suffix_names = names.get("suffix", {})
        self.mult = _stats(load("Racials").get(race_id, {}).get("statMult", {})) if race_id else {}
        _, character = _settings(saved, name)
        target = character.get("target")
        self.targets = set()
        self.target_items = {}
        if target:
            data = load("Data/TargetEffects")
            if target in data.get("types", {}).values():
                self.targets = {target, data.get("within", {}).get(target)} - {None}
                self.target_items = data.get("items", {})

    def allowed(self, item_id):
        row = self.items.get(item_id, {})
        return (item_id not in self.hidden and row.get("classMask", 2) & 2 != 0
                and not (self.spec == "protection" and row.get("notTank")))

    def fixed_item(self, item_id):
        """Keep a known item in the baseline if its external tooltip is unavailable."""
        item = self.items.get(item_id)
        if not item or item.get("rand") or "quality" not in item or "reqLevel" not in item:
            return None
        name = self.names.get(item_id) or item.get("name")
        if not name:
            return None
        return {"name": name, "search": name, "req": item["reqLevel"], "quality": item["quality"],
                "random": False, "stats": {}, "armor": 0, "dps": None, "effects": [], "tooltip": []}

    def _suffix(self, item, bonus):
        tree = self.trees.get(item["rand"], {})
        suffix_id = next((key for key in bonus if key in tree.values()), None)
        suffix = self.suffixes.get(suffix_id)
        if not suffix:
            return None
        budgets = self.budgets.get(item["itemLevel"], {}).get(item["quality"], {})
        budget = budgets.get(_budget_column(item))
        if budget is None:
            return None
        stats = {k: math.floor(v * budget / 10000 + 0.5) for k, v in suffix["stats"].items()}
        return stats, suffix.get("caster", False), self.suffix_names.get(suffix.get("name"))

    def _effect_stats(self, item_id):
        """Core.lua combines both models before Scoring.lua applies level and target scaling."""
        base = self.effects.get(item_id, {})
        extra = self.model.get(item_id, {})
        stats = Counter()
        for row in (base, extra):
            stats.update(_stats(row.get("PALADIN", {}).get(self.spec, {})))
        scale = self.scales.get(base.get("levelScale"))
        factor = scale[max(1, min(self.level, len(scale)))] if scale else 1
        times, target_stats = 1, Counter()
        for row in self.target_items.get(item_id, {}).values():
            if row["type"] in self.targets:
                times = max(times, row.get("times", 1))
                target_stats.update(_stats(row.get("stats", {})))
        target_stats.update({k: v * factor * times for k, v in stats.items()})
        return dict(target_stats)

    def apply(self, parsed):
        """Overlay the matching variant only. Never turn proc equivalents into displayed stats."""
        item_id = parsed["id"]
        item = self.items.get(item_id)
        if self.mult:
            parsed["stat_multipliers"] = self.mult
        effects = self._effect_stats(item_id)
        if effects:
            parsed["effect_stats"] = effects
        parsed["stats_source"] = "tooltip"
        if not item:
            return
        stats = Counter(item.get("stats", {}))
        caster, prefix = False, ""
        if item.get("rand"):
            suffix = self._suffix(item, parsed["bonus"])
            if suffix is None:
                return
            extra, caster, prefix = suffix
            stats.update(extra)
        elif parsed["bonus"]:
            return
        if self.names.get(item_id) and prefix is not None and parsed["name"].startswith("["):
            parsed["search"] = self.names[item_id]
            parsed["name"] = prefix + parsed["search"]
        weapon = item.get("weapon")
        if weapon:
            dps = weapon.get("cdps" if caster else "dps")
            if dps is not None:
                parsed.update(dps=dps, speed=weapon["speed"])
        parsed["armor"] = stats.pop("armor", 0)
        parsed["stats"] = _stats(stats)
        parsed["stats_source"] = "Forever Leveling BiS"
