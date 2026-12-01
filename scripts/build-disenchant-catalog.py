"""Build the market disenchant catalog from Forever DB2 CSVs, Amobi metadata and Auctionator."""
import argparse
import csv
import json
from pathlib import Path
import re


def addon_rules(addon):
    source = addon / "Source_Classic/Enchant"
    rules = {}
    for line in (source / "DisenchantingProbabilities.lua").read_text().splitlines():
        line = line.split("--")[0].strip()
        if match := re.search(r"Enum\.ItemClass\.(\w+)", line):
            item_class = {"Armor": 4, "Weapon": 2}[match[1]]
        elif match := re.search(r"Enum\.ItemQuality\.(\w+)", line):
            quality = {"Good": 2, "Uncommon": 2, "Rare": 3, "Epic": 4}[match[1]]
        elif line.startswith("{") and line[1:2].isdigit():
            low, high, *parts = json.loads(line.rstrip(",").replace("{", "[").replace("}", "]"))
            if not parts or len(parts) % 3:
                raise ValueError(f"Invalid Auctionator probability row: {line}")
            rules.setdefault((item_class, quality), []).append((low, high, parts))
    if len(rules) != 6:
        raise ValueError("Expected green, blue and epic armor and weapon tables")
    constants = dict(re.findall(r"(\w+)\s*=\s*(\d+)", (source / "DisenchantingMaterials.lua").read_text()))
    pairs = re.findall(r"DisenchantMats\.(\w+)\s*\]\s*=\s*Auctionator.Constants.DisenchantMats\.(\w+)",
                       (source / "DisenchantingMaterialMapping.lua").read_text())
    return rules, {int(constants[k]): int(constants[v]) for k, v in pairs}


def build(sparse, classes, metadata, addon):
    rules, conversions = addon_rules(addon)
    # Server-supplied items are often absent from ItemSparse. Amobi stores
    # required level at index 4 and the actual item level at index 5.
    items = {int(key): (row[0], row[1], row[2], row[5]) for key, row in metadata.items() if len(row) >= 6}
    for row in sparse:
        item = int(row["ID"])
        fallback = items.pop(item, None)
        if int(row["Flags_0"]) & 0x8000:  # ITEM_FLAG_NO_DISENCHANT
            continue
        name = row["Display_lang"]
        if (not name or name.startswith("[")) and fallback:
            name = fallback[0]
        items[item] = (name, int(row["OverallQualityID"]), classes.get(item), int(row["ItemLevel"]))

    yields, indices, gear = [], {}, []
    for item, (name, quality, item_class, level) in sorted(items.items()):
        if not name or not level:
            continue
        for low, high, outcomes in rules.get((item_class, quality), []):
            if low <= level <= high:
                key = tuple(outcomes)
                if key not in indices:
                    indices[key] = len(yields)
                    yields.append(outcomes)
                gear.append([item, name, quality, indices[key]])
                break
    if not gear:
        raise ValueError("No gear matched the catalog inputs")
    return {"conversions": conversions, "yields": yields, "gear": gear}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tables", type=Path, required=True, help="Forever build directory with Item.csv and ItemSparse.csv")
    parser.add_argument("--amobi", type=Path, required=True, help="JSON from https://wowamobi.com/api/market/items")
    parser.add_argument("--addon", type=Path, required=True, help="Installed Auctionator folder")
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "market/disenchant.json")
    args = parser.parse_args()
    with (args.tables / "Item.csv").open(encoding="utf-8-sig", newline="") as stream:
        classes = {int(row["ID"]): int(row["ClassID"]) for row in csv.DictReader(stream)}
    with (args.tables / "ItemSparse.csv").open(encoding="utf-8-sig", newline="") as stream:
        data = build(csv.DictReader(stream), classes, json.loads(args.amobi.read_text())["meta"], args.addon)
    args.out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("],[", "],\n[") + "\n")
    print(f'{len(data["gear"])} items, {len(data["yields"])} distinct yields')


if __name__ == "__main__":
    main()
