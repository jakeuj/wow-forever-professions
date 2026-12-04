#!/usr/bin/env python3
"""Write data/vendor-factions.json: which faction each NPC vendor serves, by zhTW name.

Amobi lists a recipe's vendors with their zone only, so leveling_route.py cannot tell that
食譜：蜘蛛蛋糕 is sold only in Stormwind. DungeonsForeverProf (無限副本手冊's profession
module) carries every NPC's faction: Data/Entities.lua has npcs[id].faction ("A", "H" or
"N") and roles.vendor, and Data/Locales/zhTW.lua names them. Names are the join key, since
Amobi gives no NPC id; a name several vendors share keeps every faction they have
("AH"), and the route only skips a vendor whose factions are all the other side's.

    python3 vendor_factions.py            # install root from local.md
    python3 vendor_factions.py --root '<WoW install root>'

Read-only on the game folder. Rerun after a DungeonsForeverProf update that moves NPCs.
"""

import argparse
import datetime
import json
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from auctionator_prices import resolve_wow_root  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "data" / "vendor-factions.json"


def section(text, start, end):
    """The text between the first `start` and the next `end` after it."""
    a = text.index(start)
    return text[a:text.index(end, a)]


def vendor_factions(entities, locale):
    """{zhTW name: factions} for every NPC with roles.vendor, factions sorted ("A", "AH", "N"...)."""
    npcs = section(entities, "\n    npcs = {", "\n    objects = {")
    starts = list(re.finditer(r"\n      \[(\d+)\] = \{", npcs))
    side = {}
    for i, m in enumerate(starts):
        body = npcs[m.end(): starts[i + 1].start() if i + 1 < len(starts) else len(npcs)]
        faction = re.search(r'faction = "(\w+)"', body)
        if faction and "vendor = true" in body:
            side[int(m.group(1))] = faction.group(1)
    # npc_tag (subtitles such as 釣魚供應商) follows npc with the same ids: stop before it.
    names = section(locale, "\n  npc = {", "\n  npc_classification = {")
    out = {}
    for npc, name in re.findall(r'\[(\d+)\] = "((?:[^"\\]|\\.)*)"', names):
        if int(npc) in side:
            out.setdefault(name, set()).update(side[int(npc)])
    return {name: "".join(sorted(f)) for name, f in sorted(out.items())}


def main():
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--root", help="WoW install root (default: 安裝根目錄 in ~/.config/wow-forever/local.md)")
    parser.add_argument("--out", type=Path, default=OUT)
    args = parser.parse_args()
    root = resolve_wow_root(args.root)
    forever = root if root.name == "_forever_" else root / "_forever_"
    addon = forever / "Interface" / "AddOns" / "DungeonsForeverProf"
    if not (addon / "Data" / "Entities.lua").is_file():
        sys.exit(f"DungeonsForeverProf data not found under {addon}; check --root")
    toc = (addon / "DungeonsForeverProf.toc").read_text(encoding="utf-8-sig")
    version = re.search(r"^## Version:\s*(\S+)", toc, re.M)
    vendors = vendor_factions((addon / "Data" / "Entities.lua").read_text(encoding="utf-8"),
                              (addon / "Data" / "Locales" / "zhTW.lua").read_text(encoding="utf-8"))
    data = {
        "source": f"DungeonsForeverProf {version.group(1) if version else '?'} Data/Entities.lua npcs + Locales/zhTW.lua",
        "retrieved": datetime.date.today().isoformat(),
        "note": "商人服務的陣營：A 聯盟、H 部落、N 中立；同名商人合併成多個字母。leveling_route.py 只略過全是對面陣營的配方商人。用 vendor_factions.py 重建。",
        "vendors": vendors,
    }
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(vendors)} vendors → {args.out}")


if __name__ == "__main__":
    main()
