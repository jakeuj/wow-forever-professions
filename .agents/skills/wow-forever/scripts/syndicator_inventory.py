#!/usr/bin/env python3
"""List the bags, banks and mail Syndicator recorded for each WoW Forever character.

Syndicator writes SYNDICATOR_DATA to
_forever_/WTF/Account/<account>/SavedVariables/Syndicator.lua only on /reload or
logout. A character appears after it logs in once with Syndicator loaded; its bank
and mail appear after it opens them. Read-only: never writes into the game folder.

Mail items carry Syndicator's expirationTime: time() plus the mail's days left when
the mailbox was opened, or 30 days for mail sent to an alt, returned mail and AH buys.
--expiring DAYS lists only mail expiring within DAYS, soonest first, in Taiwan time,
one row per item and expiry.
"""

import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
from auctionator_prices import LuaReader, resolve_wow_root  # noqa: E402

PARTS = ("bags", "bankTabs", "bank", "mail")
LINK_NAME = re.compile(r"\[(.*?)\]")
TAIWAN = timezone(timedelta(hours=8))


def utf8(text):
    """LuaReader keeps one char per byte (file read as latin-1); restore UTF-8."""
    return text.encode("latin-1").decode("utf-8", "replace")


def find_saved_files(root):
    root = Path(root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    return sorted(forever.glob("WTF/Account/*/SavedVariables/Syndicator.lua"),
                  key=lambda p: p.stat().st_mtime, reverse=True)


def load_data(path):
    text = path.read_bytes().decode("latin-1")
    m = re.search(r"^SYNDICATOR_DATA\s*=\s*", text, re.M)
    if not m:
        sys.exit("SYNDICATOR_DATA not in the file yet; /reload or log out first")
    reader = LuaReader(text)
    reader.i = m.end()
    return reader.value()


def ordered(value):
    """Lua arrays come back as {1: ..., 2: ...}; return the values in order."""
    if isinstance(value, dict):
        return [value[k] for k in sorted(value, key=lambda k: k if isinstance(k, int) else 0)]
    return value or []


def slots(part):
    """Every item slot in a part: a list of bags, of bank tabs ({slots = ...}) or of mail."""
    for container in ordered(part):
        if isinstance(container, dict) and "slots" in container:
            container = container["slots"]
        if isinstance(container, dict) and "itemID" in container:
            yield container  # a flat list of items (mail)
            continue
        yield from ordered(container)


def places(character):
    """(place, slot) for every item slot, by where it sits: "bags", "bank" (the bank body,
    bankTabs[1], or the old flat bank), "bankBag1", "bankBag2"... (bankTabs[2], [3]...: the bank
    bags in order), "mail" and "auctions" (the character's own listings)."""
    for slot in slots(character.get("bags")):
        yield "bags", slot
    for index, tab in enumerate(ordered(character.get("bankTabs"))):
        content = tab["slots"] if isinstance(tab, dict) and "slots" in tab else tab
        for slot in ordered(content):
            yield ("bank" if index == 0 else f"bankBag{index}"), slot
    for part in ("bank", "mail", "auctions"):
        for slot in slots(character.get(part)):
            yield part, slot


PLACE_NAMES = {"bags": "背包", "bank": "銀行本體", "mail": "信箱", "auctions": "拍賣掛單"}


def place_name(place):
    if place.startswith("bankBag"):
        return f"第 {place.removeprefix('bankBag')} 個銀行背包"
    return PLACE_NAMES.get(place, place)


def summarise(character):
    """Item totals per part. Mail items also get "expires": the soonest expirationTime
    (Unix seconds) among the mails holding that item."""
    out = {}
    for part in PARTS:
        counts, names, expires, used, total = Counter(), {}, {}, 0, 0
        for slot in slots(character.get(part)):
            total += 1
            if not isinstance(slot, dict) or not slot.get("itemID"):
                continue
            used += 1
            item = slot["itemID"]
            counts[item] += slot.get("itemCount", 1)
            link = LINK_NAME.search(utf8(slot.get("itemLink", "")))
            names[item] = (link.group(1) if link else str(item), slot.get("quality"))
            when = slot.get("expirationTime")
            if isinstance(when, (int, float)):
                expires[item] = min(expires.get(item, when), when)
        if total or counts:
            items = []
            for i, c in sorted(counts.items(), key=lambda t: (-(names[t[0]][1] or 0), names[t[0]][0])):
                items.append({"id": i, "name": names[i][0], "quality": names[i][1], "count": c})
                if i in expires:
                    items[-1]["expires"] = int(expires[i])
            out[part] = {"used": used, "slots": total, "items": items}
    return out


def mail_batches(character, cutoff):
    """Mail items expiring by cutoff, one row per (item, expirationTime), soonest first."""
    counts, names = Counter(), {}
    for slot in slots(character.get("mail")):
        if not isinstance(slot, dict) or not slot.get("itemID"):
            continue
        when = slot.get("expirationTime")
        if not isinstance(when, (int, float)) or when > cutoff:
            continue
        item = slot["itemID"]
        counts[item, int(when)] += slot.get("itemCount", 1)
        link = LINK_NAME.search(utf8(slot.get("itemLink", "")))
        names[item] = (link.group(1) if link else str(item), slot.get("quality"))
    return [{"id": i, "name": names[i][0], "quality": names[i][1], "count": c, "expires": w}
            for (i, w), c in sorted(counts.items(), key=lambda t: (t[0][1], names[t[0][0]][0]))]


def expiry_text(when, now, label="到期"):
    stamp = datetime.fromtimestamp(when, TAIWAN).strftime("%m/%d %H:%M")
    return f"{label} {stamp}（剩 {(when - now) / 86400:.1f} 天）"


def main():
    if hasattr(sys.stdout, "reconfigure"):  # zhTW output; Windows consoles default to cp950
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", help="WoW install root or its _forever_ folder (default: 安裝根目錄 in ~/.config/wow-forever/local.md, else the platform default)")
    parser.add_argument("--file", type=Path, help="a specific Syndicator.lua (overrides --root)")
    parser.add_argument("--character", help="only characters whose 'Name Surname-Realm' key contains this")
    parser.add_argument("--item", help="only items whose name contains this")
    parser.add_argument("--expiring", type=float, metavar="DAYS",
                        help="only mail items expiring within DAYS days, soonest first")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    files = [args.file] if args.file else find_saved_files(resolve_wow_root(args.root))
    if not files or not files[0].is_file():
        sys.exit("Syndicator.lua not found; check --root or pass --file")
    data = load_data(files[0])

    now = time.time()
    result = []
    for key, character in ordered_items(data.get("Characters", {})):
        name = utf8(key)
        if args.character and args.character not in name:
            continue
        details = character.get("details", {})
        parts = summarise(character)
        if args.item:
            for part in parts.values():
                part["items"] = [i for i in part["items"] if args.item in i["name"]]
        if args.expiring is not None:
            mail = parts.get("mail", {"used": 0, "slots": 0})
            mail["items"] = [i for i in mail_batches(character, now + args.expiring * 86400)
                             if not args.item or args.item in i["name"]]
            parts = {"mail": mail}
        result.append({"character": name, "class": details.get("className"),
                       "money": character.get("money", 0), "parts": parts})

    if args.json:
        json.dump({"file": str(files[0]), "characters": result}, sys.stdout, ensure_ascii=False, indent=1)
        return
    print(f"# {files[0]}")
    for c in result:
        print(f"== {c['character']} {c['class']} {c['money'] / 10000:.2f}g")
        for part, info in c["parts"].items():
            if (args.item or args.expiring is not None) and not info["items"]:
                continue
            print(f"-- {part}: {info['used']}/{info['slots']} slots used")
            for i in info["items"]:
                label = "到期" if args.expiring is not None else "最早到期"
                when = f" {expiry_text(i['expires'], now, label)}" if "expires" in i else ""
                print(f"   q{i['quality']} {i['name']} x{i['count']} ({i['id']}){when}")


def ordered_items(table):
    return sorted(table.items(), key=lambda kv: str(kv[0]))


if __name__ == "__main__":
    main()
