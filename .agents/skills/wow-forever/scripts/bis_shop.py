# /// script
# requires-python = ">=3.11"
# dependencies = ["lupa>=2"]
# ///
"""Private, listing-independent level 60 upgrade index. Run via uv when lupa is not installed."""
import json
from pathlib import Path
import tempfile

from gear_vendor_prices import catalog_vendor_prices, tooltip_vendor_sell
import bis_engine as bis
import leveling_bis
import syndicator_inventory as si


def build(forever, save, slug):
    name = slug.replace("-", " ", 1)
    c = next((p for key, p in si.ordered_items(si.load_data(save)["Characters"])
              if si.utf8(key).split("-")[0] == name), None)
    if not c:
        raise ValueError("找不到主角存檔")
    db, char = leveling_bis._settings(save.with_name("ForeverLevelingBiS.lua"), name)
    if not char or char.get("level") != 60 or char.get("class") != "PALADIN":
        raise ValueError("找不到 60 級聖騎士評分設定")
    folder = forever / "Interface" / "AddOns" / bis.ADDON
    engine = bis.Engine(folder)
    tip = (folder / "Tooltip.lua").read_text(encoding="utf-8-sig")
    if '"mail"' not in tip:
        raise ValueError("請先核對 auction_score60.py check，缺少信箱比較修補")
    engine.call.LOAD(tip, "Tooltip.lua")
    lua, ns = engine.lua, engine.call.ns
    ns.charDB = lua.table_from(char, recursive=True)
    for k in ("auctionFilter", "weightProfiles", "classArmorOnly", "blacklist"):
        if k in db:
            ns.db[k] = lua.table_from(db[k], recursive=True) if isinstance(db[k], dict) else db[k]
    def link(row):
        return si.utf8(row.get("itemLink") or "") if isinstance(row, dict) else ""
    worn = {idx - 1: link(row) for idx, row in si.ordered_items(c["equipped"])
            if 2 <= idx <= 19 and link(row)}
    if len(worn) < 5:
        raise ValueError("實穿資料不完整")
    carried = [link(row) for part in si.PARTS for row in si.slots(c.get(part))
               if link(row) and not row.get("cod") and not row.get("COD")
               and (row.get("expirationTime") or float("inf")) > save.stat().st_mtime]
    engine.call.equipment = lua.table_from(worn)
    engine.call.carried = lua.table_from(carried)
    engine.lua.execute(Path(__file__).with_suffix(".lua").read_text(encoding="utf-8"))
    prices = catalog_vendor_prices()
    cache = Path(tempfile.gettempdir()) / "wow-forever-site-cache/wowhead-tooltip"
    specs = {}
    for key in ("prot", "holy"):
        rows = []
        for candidate in engine.call.SHOP(*bis.SPECS[key]).values():
            row = dict(candidate)
            for stat in ("best", "actual"):
                if stat in row:
                    row[stat] = [row[stat][i] for i in range(1, 7)]
            row["gain"] = round(row["gain"], 6)
            row["vendor"] = prices.get(row["id"])
            if row["vendor"] is None or row["bonus"]:
                tag = str(row["id"]) + (f'-{row["bonus"]}' if row["bonus"] else "")
                path = cache / (tag + ".json")
                if path.is_file():
                    try:
                        tip = json.loads(path.read_text(encoding="utf-8")) or {}
                        row["vendor"] = tooltip_vendor_sell(tip.get("tooltip")) or row["vendor"]
                    except (OSError, ValueError, AttributeError):
                        pass  # The saved sell price is optional.
            rows.append(row)
        specs[key] = sorted(rows, key=lambda r: (-r["gain"], r["id"], r["bonus"]))
    return {"version": engine.version, "specs": specs, "active": char.get("spec"),
            "minLevel": 60 - db.get("auctionFilter", {}).get("below", 20),
            "talentsKnown": isinstance(char.get("talentRanks"), dict)}


if __name__ == "__main__":
    import sys
    args = json.loads(sys.stdin.buffer.read())
    print(json.dumps(build(Path(args["forever"]), Path(args["save"]), args["slug"]), separators=(",", ":")))
