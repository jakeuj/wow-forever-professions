#!/usr/bin/env python3
"""Read Auctionator's saved price scans for WoW Forever.

Auctionator writes AUCTIONATOR_PRICE_DATABASE to
_forever_/WTF/Account/<account>/SavedVariables/Auctionator.lua only on /reload or
logout. With C_EncodingUtil the current realm is stored as a CBOR string. Each
item key maps to {m: last seen lowest buyout, l/h: lowest and highest daily low,
a: most seen available}, days counted from 2020-01-01 local time. Item names come
from wowamobi.com's market list. Read-only: never writes into the game folder.
"""

import argparse
from collections import Counter
import datetime
import html
import json
import math
import os
from pathlib import Path
import re
import string
import struct
import sys
import tempfile
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
import amobi_recipe_value as av  # noqa: E402

DAY0 = datetime.date(2020, 1, 1)
ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "a": "\a", "b": "\b", "f": "\f", "v": "\v",
           "\\": "\\", '"': '"', "'": "'", "\n": "\n"}


class LuaReader:
    """Parses the table literals in SavedVariables files and addon data files.

    Addon data also writes constant fractions such as `scale = 2 / 3`."""

    def __init__(self, text):
        self.s, self.i = text, 0

    def skip(self):
        while self.i < len(self.s):
            if self.s[self.i].isspace() or self.s[self.i] in ",;":
                self.i += 1
            elif self.s.startswith("--", self.i):
                end = self.s.find("\n", self.i)
                self.i = len(self.s) if end < 0 else end + 1
            else:
                return

    def value(self):
        self.skip()
        c = self.s[self.i]
        if c == "{":
            return self.table()
        if c in "\"'":
            return self.string()
        m = re.compile(r"-?(?:0x[0-9a-fA-F]+|\d+\.?\d*(?:[eE][-+]?\d+)?)|true|false|nil").match(self.s, self.i)
        if not m:
            raise ValueError(f"unexpected {self.s[self.i:self.i + 20]!r}")
        self.i = m.end()
        word = m.group()
        if word in ("true", "false"):
            return word == "true"
        if word == "nil":
            return None
        number = int(word, 16) if "x" in word else (float(word) if any(ch in word for ch in ".eE") else int(word))
        while m := re.compile(r"\s*/\s*(\d+\.?\d*)").match(self.s, self.i):
            self.i = m.end()
            number /= float(m.group(1))
        return number

    def string(self):
        quote, out = self.s[self.i], []
        self.i += 1
        while self.s[self.i] != quote:
            c = self.s[self.i]
            if c != "\\":
                out.append(c)
                self.i += 1
                continue
            nxt = self.s[self.i + 1]
            if nxt.isdigit():
                digits = re.compile(r"\d{1,3}").match(self.s, self.i + 1).group()
                out.append(chr(int(digits)))
                self.i += 1 + len(digits)
            elif nxt == "x":
                out.append(chr(int(self.s[self.i + 2:self.i + 4], 16)))
                self.i += 4
            else:
                out.append(ESCAPES.get(nxt, nxt))
                self.i += 2
        self.i += 1
        return "".join(out)  # one char per byte (file read as latin-1)

    def table(self):
        self.i += 1
        result, n = {}, 1
        while True:
            self.skip()
            if self.s[self.i] == "}":
                self.i += 1
                return result
            if self.s[self.i] == "[":
                self.i += 1
                key = self.value()
                self.expect("]")
                self.expect("=")
                result[key] = self.value()
                continue
            m = re.compile(r"([A-Za-z_]\w*)\s*=").match(self.s, self.i)
            if m:
                self.i = m.end()
                result[m.group(1)] = self.value()
            else:
                result[n] = self.value()
                n += 1

    def expect(self, char):
        while self.s[self.i].isspace():
            self.i += 1
        if self.s[self.i] != char:
            raise ValueError(f"expected {char!r} at {self.s[self.i:self.i + 20]!r}")
        self.i += 1


def cbor(data, i=0):
    """Minimal CBOR decoder: returns (value, next index)."""
    head = data[i]
    major, info = head >> 5, head & 31
    i += 1
    if major == 7:
        if info == 20: return False, i
        if info == 21: return True, i
        if info in (22, 23): return None, i
        if info == 25:
            return struct.unpack(">e", data[i:i + 2])[0], i + 2
        if info == 26:
            return struct.unpack(">f", data[i:i + 4])[0], i + 4
        if info == 27:
            return struct.unpack(">d", data[i:i + 8])[0], i + 8
        raise ValueError(f"unsupported simple value {info}")
    if info < 24:
        arg = info
    elif info in (24, 25, 26, 27):
        size = 1 << (info - 24)
        arg = int.from_bytes(data[i:i + size], "big")
        i += size
    elif info == 31:
        arg = None  # indefinite length
    else:
        raise ValueError(f"bad additional info {info}")
    if major == 0: return arg, i
    if major == 1: return -1 - arg, i
    if major in (2, 3):
        if arg is None:
            chunks = []
            while data[i] != 0xFF:
                chunk, i = cbor(data, i)
                chunks.append(chunk)
            return "".join(chunks), i + 1
        # C_EncodingUtil writes Lua strings as byte strings; they are UTF-8 text.
        return bytes(data[i:i + arg]).decode("utf-8", "replace"), i + arg
    if major == 4:
        out = []
        while (len(out) < arg) if arg is not None else data[i] != 0xFF:
            item, i = cbor(data, i)
            out.append(item)
        return out, (i if arg is not None else i + 1)
    if major == 5:
        out = {}
        while (len(out) < arg) if arg is not None else data[i] != 0xFF:
            key, i = cbor(data, i)
            out[key], i = cbor(data, i)
        return out, (i if arg is not None else i + 1)
    if major == 6:
        return cbor(data, i)  # ignore tags
    raise ValueError(f"unknown major type {major}")


def find_saved_files(root):
    root = Path(root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    return sorted(forever.glob("WTF/Account/*/SavedVariables/Auctionator.lua"), key=lambda p: p.stat().st_mtime, reverse=True)


WINDOWS_INSTALLS = (r"Program Files (x86)\World of Warcraft", r"Program Files\World of Warcraft",
                    "World of Warcraft", r"Games\World of Warcraft")


def has_forever(root):
    return root.name == "_forever_" and root.is_dir() or (root / "_forever_").is_dir()


def installed_wow_roots():
    """Installs holding _forever_ in the usual folders of every local disk, last played first (Windows)."""
    if sys.platform != "win32":
        return []
    import ctypes
    fixed = [f"{c}:\\" for c in string.ascii_uppercase if ctypes.windll.kernel32.GetDriveTypeW(f"{c}:\\") == 3]
    roots = [Path(drive, folder) for drive in fixed for folder in WINDOWS_INSTALLS]

    def last_played(root):
        return max((p.stat().st_mtime for p in root.glob("_forever_/WTF/Account/*/SavedVariables")), default=0)
    return sorted((r for r in roots if has_forever(r)), key=last_played, reverse=True)


def existing_root(root, source):
    """`root`, or the install found on another disk when the game is no longer there."""
    if has_forever(root):
        return root
    found = next(iter(installed_wow_roots()), None)
    if not found:
        return root
    print(f"{source} {root} 沒有 _forever_，改用 {found}。請更新 ~/.config/wow-forever/local.md 的「安裝根目錄」。",
          file=sys.stderr)
    return found


def resolve_wow_root(override=None):
    """Use --root as given, else the install path in local.md or the platform default; when the game
    isn't there (moved to another disk), the install found on this computer."""
    if override is not None:
        return Path(override).expanduser()

    local_notes = Path.home() / ".config" / "wow-forever" / "local.md"
    try:
        settings = local_notes.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeDecodeError):
        settings = ""
    match = re.search(r"^[ \t]*-[ \t]+安裝根目錄[ \t]*[：:][ \t]*(`[^`\n]+`|[^`\n]+)", settings, re.MULTILINE)
    if match:
        root = Path(os.path.expanduser(match[1].strip().strip("`")))
        if root.is_absolute():
            return existing_root(root, "local.md 的安裝根目錄")

    if sys.platform == "win32":
        program_files = os.environ.get("ProgramFiles(x86)") or r"C:\Program Files (x86)"
        return existing_root(Path(program_files) / "World of Warcraft", "系統預設路徑")
    return Path("/Applications/World of Warcraft")


def load_price_db(path):
    text = path.read_bytes().decode("latin-1")
    m = re.search(r"^AUCTIONATOR_PRICE_DATABASE\s*=\s*", text, re.M)
    if not m:
        sys.exit("AUCTIONATOR_PRICE_DATABASE not in the file yet; /reload or log out first")
    reader = LuaReader(text)
    reader.i = m.end()
    db = reader.value()
    realms = {}
    for key, value in db.items():
        if key == "__dbversion":
            continue
        name = key.encode("latin-1").decode("utf-8", "replace") if isinstance(key, str) else str(key)
        if isinstance(value, str):
            value, _ = cbor(value.encode("latin-1"))
        elif isinstance(value, dict) and value.get("serialized"):
            # Large realms are saved as {1: cbor, 2: cbor, ..., serialized = true},
            # each chunk a separate map of items.
            merged = {}
            for k in sorted(k for k in value if isinstance(k, int)):
                chunk, _ = cbor(value[k].encode("latin-1"))
                if chunk is None:
                    continue  # Auctionator can save an empty part 0 as CBOR null
                merged.update(chunk)
            value = merged
        realms[name] = value
    return realms


# AUCTIONATOR_SAVEDVARS keys Auctionator sets when a full scan starts, and the scan mode each one names.
SCAN_MODES = {
    "TimeOfLastReplicateScan": "複製模式",  # modern AH: every auction in one dump
    "TimeOfLastGetAllScan": "GetAll",  # legacy AH: every auction in one dump
    "TimeOfLastBrowseScan": "摘要模式",  # modern AH: lowest price and units per item
}
DUMP_SCANS = ("TimeOfLastReplicateScan", "TimeOfLastGetAllScan")
SAME_VISIT = 30 * 60  # seconds: a DungeonsForever snapshot and an Auctionator scan made in one visit


def scan_starts(path):
    """{AUCTIONATOR_SAVEDVARS key: Unix seconds} for each full scan mode Auctionator has started."""
    text = path.read_bytes().decode("latin-1")
    m = re.search(r"^AUCTIONATOR_SAVEDVARS\s*=\s*", text, re.M)
    if not m:
        return {}
    reader = LuaReader(text)
    reader.i = m.end()
    state = reader.value()
    return {k: state[k] for k in SCAN_MODES if isinstance(state.get(k), (int, float))}


def last_full_scan(path):
    """(Unix seconds, mode name) of the newest full scan Auctionator started, or None.

    With replicate mode off (DungeonsForever 2.2 offers to turn it off) the full scan button runs a
    summary scan instead; it refreshes every listed item's lowest price and units just the same."""
    starts = scan_starts(path)
    if not starts:
        return None
    key = max(starts, key=starts.get)
    return starts[key], SCAN_MODES[key]


def full_scan_started(path):
    """When the newest full scan of any mode started (Unix seconds), or None."""
    scan = last_full_scan(path)
    return scan[0] if scan else None


def scan_day(prices, started):
    """The day number `prices` files the full scan begun at `started` under.

    Auctionator works the day out once, when it loads (daysSinceZero in Database/Mixin.lua), so a
    scan after midnight without a /reload goes under the day before. Searching adds a few items to a
    newer day, so this is the newest day holding at least a quarter of the fullest day's items."""
    latest = (datetime.date.fromtimestamp(started) - DAY0).days
    items = Counter(day for rec in prices.values() if isinstance(rec, dict)
                    for day in {int(d) for key in "alh" for d in (rec.get(key) or {})} if day <= latest)
    fullest = max(items.values(), default=0)
    return max((day for day, n in items.items() if n * 4 >= fullest), default=latest)


def horde_full_scan(path, same_visit=False, with_ref=False):
    """Return the timestamp and complete DungeonsForeverProf market rows for this scan.

    The snapshot comes from DungeonsForever's own replicate scan (2.2+) or from reading the one
    Auctionator just made, so it must not be older than Auctionator's last replicate scan. Callers
    that pair the snapshot with Auctionator's prices pass `same_visit`: Auctionator's newest scan of
    any mode must then have started within SAME_VISIT of the snapshot.

    Since 2.2.1 (snapshot `v` 4) `items` holds only the items its profession module uses, with
    price levels `d`; every other listed item is in `ref` with a reference price `p` (not the
    lowest) and units `q`. `with_ref` adds those as rows marked `ref`, so callers can tell a listed
    item without price levels from one nobody listed."""
    handbook = path.with_name("DungeonsForeverProf.lua")
    if not handbook.is_file():
        return None
    lua = handbook.read_bytes().decode("latin-1")
    match = re.search(r"^DungeonsForeverProfDB\s*=\s*", lua, re.M)
    if not match:
        return None
    reader = LuaReader(lua)
    reader.i = match.end()
    market = "rules:1:forever:2:100:Horde"
    scan = reader.value().get("prof", {}).get("auctionFullScans", {}).get(market, {})
    starts, stamp = scan_starts(path), scan.get("t")
    dumped = max((starts[k] for k in DUMP_SCANS if k in starts), default=0)
    if (not stamp or not dumped <= stamp <= scan.get("completedAt", 0)
            or scan.get("mk") != market or scan.get("c") is not True or scan.get("dv") != 1
            or not scan.get("items") or not scan.get("received") or scan["received"] != scan.get("expected")):
        return None
    if same_visit and abs(max(starts.values(), default=0) - stamp) > SAME_VISIT:
        return None
    if not with_ref:
        return stamp, scan["items"]
    ref = scan.get("ref") if isinstance(scan.get("ref"), dict) else {}
    extra = {i: {"q": row.get("q"), "p": row.get("p"), "ref": True}
             for i, row in ref.items() if isinstance(row, dict) and i not in scan["items"]}
    return stamp, {**scan["items"], **extra}


def scan_levels(items):
    """Full-scan rows as {item id: [(unit price in whole copper, units)]} plus the ids it could not read.

    Same shape as the official API levels: whole copper rounded down, cheapest first. `ref` rows
    have no price levels, so they count as unread and callers keep the API's price for them."""
    levels, unread = {}, set()
    rows = lambda table: list(table.values()) if isinstance(table, dict) else list(table or [])
    for item_id, item in items.items():
        if item.get("ref"):
            unread.add(int(item_id))
            continue
        pairs = [rows(row) for row in rows(item.get("d"))]
        valid = all(len(p) == 2 and all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in p)
                    for p in pairs)
        if item.get("failure") or not valid or sum(p[1] for p in pairs) != item.get("q", 0):
            unread.add(int(item_id))
            continue
        merged = {}
        for price, units in pairs:
            merged[math.floor(price)] = merged.get(math.floor(price), 0) + units
        if merged:
            levels[int(item_id)] = sorted(merged.items())
    return levels, unread


def latest_dungeons_scan(root):
    """Return (snapshot timestamp t, levels, unread ids) for the newest complete Horde scan, or None.

    DungeonsForever 2.2.1 (snapshot v4) records completion time in t.
    """
    newest = None
    for path in find_saved_files(root):
        try:
            scan = horde_full_scan(path, with_ref=True)
        except (OSError, ValueError, IndexError, AttributeError, TypeError):
            continue
        if scan and (newest is None or scan[0] > newest[0]):
            newest = scan
    return (newest[0], *scan_levels(newest[1])) if newest else None


def _positive(value):
    return type(value) in (int, float) and math.isfinite(value) and value > 0


def _whole(value):
    return _positive(value) and value % 1 == 0


def _read_forever_ah_summary(raw, now, levels):
    at = raw.get("historyAt")
    summary = {"historyAt": at if _whole(at) and at <= now + 60 else None}
    for kind, field in (("deals", "median"), ("watch", "limit"), ("disenchant", "profit")):
        rows = []
        for _, row in sorted((raw.get(kind) or {}).items()):
            item_id, price, count = (row.get(key) for key in ("id", "price", "count"))
            reference = row.get(field)
            tiers = levels.get(item_id)
            if not (_whole(item_id) and tiers and price == tiers[0][0] and _whole(count)
                    and count <= sum(units for _, units in tiers) and _positive(reference)):
                continue
            result = {"id": item_id, "price": price, "count": count, field: reference}
            if kind == "disenchant":
                result["evidence"] = row.get("evidence") is True
            rows.append(result)
            if len(rows) == 3:
                break
        summary[kind] = rows
    return summary


def _exact_variants(book, levels):
    """No item links in the upload. Unknown suffixes cannot prove a variant sold."""
    variants, covered = {}, []
    for item, groups in (book.get("variations") or {}).items():
        if item not in levels or not isinstance(groups, dict):
            continue
        left = dict(levels[item])
        for group in groups.values():
            match = re.search(r"item:([-0-9:]+)", group.get("link") or "")
            parts = match[1].split(":") if match else []
            if len(parts) < 14 or not parts[12].isdigit() or int(parts[12]) != 1 or not parts[13].isdigit():
                continue
            key = f"{item}/{int(parts[13])}"
            for row in (group.get("tiers") or {}).values():
                price, n = row.get(1), row.get(2)
                if _whole(n) and left.get(price, 0) >= n:
                    left[price] -= n
                    low, count = variants.get(key, [price, 0])
                    variants[key] = [min(low, price), count + n]
        if not any(left.values()):
            covered.append(item)
    return {"variants": variants, "covered": covered}


def _read_forever_ah(path, now, with_variants=False):
    if path.stat().st_size > 16 * 1024 * 1024:
        return None
    text = path.read_text(encoding="utf-8-sig")
    match = re.search(r"^ForeverAHDB\s*=\s*", text, re.M)
    if not match:
        return None
    reader = LuaReader(text)
    reader.i = match.end()
    book = reader.value().get("scan")
    if not book or book.get("schema") != 1 or book.get("market") != {"region": "tw", "ruleset": 1, "house": 113}:
        return None
    at = book.get("at")
    if not _whole(at) or at > now + 60 or not book.get("depths"):
        return None
    levels = {}
    for item_id, rows in book["depths"].items():
        if not _whole(item_id) or not rows:
            return None
        tiers = []
        for _, row in sorted(rows.items()):
            price, units = row.get(1), row.get(2)
            if not _positive(price) or not _whole(units) or (tiers and price <= tiers[-1][0]):
                return None
            tiers.append((price, units))
        levels[item_id] = tiers
    try:
        summary = _read_forever_ah_summary(book.get("summary") or {}, now, levels)
    except (AttributeError, TypeError, ValueError, OverflowError):
        summary = None
    result = at, levels, set(), "forever-ah", summary
    if with_variants:
        try:
            return (*result, _exact_variants(book, levels))
        except (AttributeError, TypeError, ValueError):
            pass
    return result


def latest_forever_ah_scan(root, with_variants=False):
    """Newest verified standalone scan, with its optional saved in-game recommendations."""
    root = Path(root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    now = time.time()
    newest = None
    for path in forever.glob("WTF/Account/*/SavedVariables/ForeverAH.lua"):
        try:
            scan = _read_forever_ah(path, now, with_variants)
        except (OSError, ValueError, IndexError, AttributeError, TypeError, OverflowError):
            continue
        if scan and (newest is None or scan[0] > newest[0]):
            newest = scan
    return newest


def latest_scan_with_source(root, with_variants=False):
    legacy = latest_dungeons_scan(root)
    standalone = latest_forever_ah_scan(root, with_variants)
    if standalone and (legacy is None or standalone[0] >= legacy[0]):
        return standalone
    return (*legacy, "dungeons-forever", None) if legacy else None


def latest_scan(root):
    scan = latest_scan_with_source(root)
    return scan[:3] if scan else None


def day_label(day):
    return (DAY0 + datetime.timedelta(days=int(day))).strftime("%m/%d")


def main():
    if hasattr(sys.stdout, "reconfigure"):  # zhTW output; Windows consoles default to cp950
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", nargs="*", help="exact in-game item names to show")
    parser.add_argument("--from-html", nargs="+", type=Path, default=[], metavar="FILE",
                        help="also show every data-ah name in these HTML files")
    parser.add_argument("--root", help="WoW install root or its _forever_ folder (default: 安裝根目錄 in ~/.config/wow-forever/local.md, else the platform default)")
    parser.add_argument("--file", type=Path, help="a specific Auctionator.lua (overrides --root)")
    parser.add_argument("--realm", help="Auctionator database key; default: the one with most items")
    parser.add_argument("--all", action="store_true", help="list every item in the scan")
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "wowamobi-cache")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    path = args.file or next(iter(find_saved_files(resolve_wow_root(args.root))), None)
    if path is None or not path.is_file():
        sys.exit("Auctionator.lua not found; type /reload in game (or log out) so the scan is written to disk")
    realms = load_price_db(path)
    if not realms:
        sys.exit("no realm data in AUCTIONATOR_PRICE_DATABASE yet")
    realm = args.realm or max(realms, key=lambda k: len(realms[k]) if isinstance(realms[k], dict) else 0)
    items = realms[realm]

    args.cache.mkdir(parents=True, exist_ok=True)
    market = json.loads(av.fetch(f"{av.BASE}/api/market/items", args.cache, "market-items.json", 24, 0.4))
    names_by_id = {int(k): v[0] for k, v in market["meta"].items()}

    rows = []
    for key, rec in items.items():
        if not isinstance(rec, dict):
            continue
        m = re.match(r"(?:[a-z]+:)?(\d+)", str(key))
        item_id = int(m.group(1)) if m else None
        lows, highs, avail = rec.get("l") or {}, rec.get("h") or {}, rec.get("a") or {}
        days = sorted({int(d) for d in list(lows) + list(highs)})
        last = days[-1] if days else None
        pick = lambda table, d: table.get(str(d), table.get(d)) if d is not None else None
        rows.append({
            "key": str(key), "id": item_id, "name": names_by_id.get(item_id, f"#{key}"),
            "last_min": rec.get("m"), "last_day": day_label(last) if last is not None else None,
            "day_low": pick(lows, last), "day_high": pick(highs, last), "available": pick(avail, last),
            "history": {day_label(d): pick(lows, d) or pick(highs, d) for d in days},
        })

    wanted = set(args.names)
    for f in args.from_html:
        wanted |= {html.unescape(n) for n in re.findall(r'data-ah="([^"]+)"', f.read_text(encoding="utf-8"))}
    shown = rows if args.all or not wanted else [r for r in rows if r["name"] in wanted]
    missing = sorted(wanted - {r["name"] for r in rows}) if wanted else []
    saved = datetime.datetime.fromtimestamp(path.stat().st_mtime).strftime("%Y-%m-%d %H:%M")
    started, mode = last_full_scan(path) or (None, None)
    scan = datetime.datetime.fromtimestamp(started).strftime("%Y-%m-%d %H:%M") if started else None

    if args.json:
        print(json.dumps({"realm_key": realm, "full_scan_started": scan, "full_scan_mode": mode, "saved": saved,
                          "items": shown, "not_in_scan": missing}, ensure_ascii=False, indent=1))
        return
    scan_text = f"完整掃描 {scan}（{mode}）" if scan else "完整掃描未記錄"
    print(f"Auctionator・資料庫 {realm}・{len(rows)} 件物品・{scan_text}・存檔 {saved}（掛單價，非成交價）")
    for r in sorted(shown, key=lambda r: r["name"]):
        trend = " → ".join(f"{d} {av.gold(p)}" for d, p in list(r["history"].items())[-4:])
        count = f"・{r['available']} 件" if r["available"] else ""
        print(f"- {r['name']}：最近最低 {av.gold(r['last_min'])}（{r['last_day']}{count}）｜{trend}")
    if missing:
        print("掃描裡沒有：" + "、".join(missing))


if __name__ == "__main__":
    main()
