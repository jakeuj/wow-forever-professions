#!/usr/bin/env python3
"""Read one character's saved ForeverAH equipment sets offline, without executing Lua."""

import argparse
from datetime import datetime, timedelta, timezone
import json
import re
import sys
import time

from auctionator_prices import LuaReader, resolve_wow_root
from leveling_route import local_slug

NAMES = ("防護", "神聖")
SLOTS = ("頭部", "頸部", "肩部", "襯衣", "胸部", "腰部", "腿部", "腳部", "手腕", "手部",
         "戒指一", "戒指二", "飾品一", "飾品二", "背部", "主手", "副手", "遠程／聖契", "外袍")
SOURCES = {"equipped": "身上", "bag": "背包", "bank": "銀行"}
SET_STATUS = {"ok": "已讀取", "partial": "部分可用", "pending": "等待確認",
              "unavailable": "無法核實", "absent": "找不到同名套裝"}
SLOT_STATUS = {"ignored": "略過", "empty": "指定空格", "missing": "位置不明",
               "unavailable": "無法核實", "pending": "資料載入中"}
REFRESH = "請確認啟用新版 ForeverAH，完整重啟遊戲，登入指定角色等約 10 秒，再 /reload 或正常登出。"
TAIWAN = timezone(timedelta(hours=8))


def character_file(root, character, account=None, realm=None):
    """Select the directory before checking for a save, even if another character has a newer one."""
    forever = (root if root.name == "_forever_" else root / "_forever_").resolve()
    if not forever.is_dir():
        raise ValueError("找不到 _forever_，請核對 --root 或 local.md 的安裝根目錄。")
    if not character:
        raise ValueError("請指定 --character 名字-姓氏，或在 local.md 設定 API 角色 slug。")
    slug = character.replace(" ", "-").casefold()
    matches = [p for p in forever.glob("WTF/Account/*/*/*")
               if p.name.casefold() == slug
               and (realm is None or p.parent.name == realm)
               and (account is None or p.parents[1].name == account) and p.is_dir()]
    if not matches:
        raise ValueError("找不到指定角色目錄，請核對 --character、--account、--realm 和 --root。" + REFRESH)
    if len(matches) > 1:
        raise ValueError("有多個同名角色，請用 --account 和 --realm 指定帳號與伺服器目錄。")
    path = matches[0] / "SavedVariables" / "ForeverAH.lua"
    if path.resolve() != path:
        raise ValueError("角色存檔路徑指向其他位置，請核對實際目錄。")
    if not path.is_file():
        raise ValueError("指定角色缺少 SavedVariables/ForeverAH.lua。" + REFRESH)
    return path


def verified_item(row, bank_open):
    """Cross-check the explicit fields. Only empty *link* fields may encode zero."""
    item, enchant, suffix = (row.get(k) for k in ("itemID", "enchantID", "suffixID"))
    link, source = row.get("link"), row.get("source")
    if not (type(item) is int and item > 0 and type(enchant) is int and enchant >= 0
            and type(suffix) is int and isinstance(link, str) and isinstance(source, str)
            and source in SOURCES and (source != "bank" or bank_open)):
        return None
    match = re.search(r"\|Hitem:([^|]+)\|h\[([^|\r\n]+)\]\|h", link)
    if not match:
        return None
    fields = match[1].split(":")
    try:
        if (int(fields[0]), int(fields[1] or 0), int(fields[6] or 0)) != (item, enchant, suffix):
            return None
        count = int(fields[12] or 0) if len(fields) > 12 else 0
        bonuses = sorted(int(v) for v in fields[13:13 + count])
    except (IndexError, ValueError):
        return None
    if count != len(bonuses) or any(v <= 0 for v in bonuses):
        return None
    key = f"suffix:{suffix}:bonus:{','.join(map(str, bonuses))}" if suffix or bonuses else "base"
    if row.get("variantKey") != key:
        return None
    return {"status": "verified", "itemID": item, "name": match[2], "source": source, "link": link,
            "enchantID": enchant, "suffixID": suffix, "variantKey": key, "bonusIDs": bonuses}


def read_slot(row, bank_open):
    if not isinstance(row, dict) or row.get("status") not in (*SLOT_STATUS, "verified"):
        return {"status": "unavailable", "reason": "invalidSlot"}
    status = row["status"]
    if status == "verified":
        return verified_item(row, bank_open) or {"status": "unavailable", "reason": "invalidItem"}
    slot = {"status": status}
    if status in ("missing", "unavailable", "pending"):
        if type(row.get("itemID")) is int and row["itemID"] > 0:
            slot["reportedItemID"] = row["itemID"]
        if row.get("reason") == "bankClosed":
            slot["reason"] = "bankClosed"
    return slot


def read_set(name, raw, bank_open):
    if not isinstance(raw, dict) or raw.get("name") != name or raw.get("status") not in tuple(SET_STATUS):
        return {"name": name, "status": "unavailable", "reason": "invalidSet"}
    result = {"name": name, "status": raw["status"]}
    if type(raw.get("setID")) is int and raw["setID"] >= 0:
        result["setID"] = raw["setID"]
    if raw["status"] not in ("ok", "partial"):
        return result
    slots = raw.get("slots")
    if "setID" not in result or not isinstance(slots, dict):
        return {**result, "status": "unavailable", "reason": "invalidSet"}
    # Lua boolean keys are distinct from numeric keys, unlike Python True and 1.
    slots = {key: row for key, row in slots.items() if type(key) is int}
    result["slots"] = {}
    for i, label in enumerate(SLOTS, 1):
        slot = read_slot(slots.get(i), bank_open)
        result["slots"][i] = {"slotName": label, **slot}
        if slot["status"] not in ("verified", "empty", "ignored"):
            result["status"] = "partial"
    return result


def read_snapshot(path, now=None):
    if path.stat().st_size > 16 * 1024 * 1024:
        raise ValueError("角色存檔過大，請核對是否誤用帳號層拍賣掃描檔。")
    reader = LuaReader(path.read_text(encoding="utf-8-sig"))
    reader.skip()
    match = re.compile(r"ForeverAHCharDB\s*=").match(reader.s, reader.i)
    if not match:
        raise ValueError("缺少 ForeverAHCharDB，請核對角色層存檔。" + REFRESH)
    reader.i = match.end()
    try:
        db = reader.value()
        reader.skip()
        if reader.i != len(reader.s):
            raise ValueError
    except (ValueError, IndexError, TypeError, RecursionError, ArithmeticError):
        raise ValueError("角色存檔不完整或格式異常。" + REFRESH) from None
    data = db.get("equipmentSets") if isinstance(db, dict) else None
    if not isinstance(data, dict):
        raise ValueError("角色檔沒有 ForeverAHCharDB.equipmentSets。" + REFRESH)
    if type(data.get("schema")) is not int or data["schema"] != 1:
        raise ValueError("無法判讀套裝格式，僅支援 equipmentSets.schema = 1。")
    at, bank, raw = data.get("at"), data.get("bankOpen"), data.get("sets")
    now = int(time.time()) if now is None else now
    if type(at) is not int or at <= 0 or at > now + 60:
        raise ValueError("缺少有效的套裝快照時間，請核對本機時鐘與 at（Unix 秒）。")
    if not isinstance(bank, bool) or not isinstance(raw, dict):
        raise ValueError("套裝快照缺少有效的 bankOpen 或 sets。" + REFRESH)
    # Deliberately project only current slots. lastKnown cannot identify the current enchant.
    sets = {name: read_set(name, raw.get(name), bank) for name in NAMES}
    prot, holy = (s.get("slots", {}) for s in sets.values())
    same = [i for i, slot in prot.items() if slot.get("link") and slot["link"] == holy.get(i, {}).get("link")]
    return {"schema": 1, "at": at, "atTaiwan": datetime.fromtimestamp(at, TAIWAN).isoformat(),
            "ageSeconds": max(0, now - at), "stale": now - at >= 86400, "bankOpen": bank,
            "sets": sets, "sameLinkSlots": same}


def describe(slot):
    status = slot["status"]
    if status == "verified":
        enchant = f"附魔 ID {slot['enchantID']}" if slot["enchantID"] else "無附魔"
        return f"{slot['name']} ({slot['itemID']})  {SOURCES[slot['source']]}  {enchant}  {slot['variantKey']}"
    hint = f"  回報 ID {slot['reportedItemID']}（未核實）" if "reportedItemID" in slot else ""
    reason = f"  {slot['reason']}" if "reason" in slot else ""
    return f"{SLOT_STATUS[status]} ({status}){hint}{reason}"


def show(report):
    print(f"{report['character']}  裝備管理員已存配裝  {report['atTaiwan']}  銀行{'開啟' if report['bankOpen'] else '關閉'}")
    if report["stale"]:
        print("快照已滿 24 小時，僅供歷史參考。請重新登入該角色，等資料載入再 /reload。")
    for outfit in report["sets"].values():
        number = f" #{outfit['setID']}" if "setID" in outfit else ""
        status = outfit["status"]
        print(f"\n{outfit['name']}{number}  {SET_STATUS[status]} ({status})")
        for i, slot in outfit.get("slots", {}).items():
            print(f"{i:2} {slot['slotName']}  {describe(slot)}")
    if report["sameLinkSlots"]:
        print("\n兩套同連結（可能共用，不另計庫存）", "、".join(SLOTS[i - 1] for i in report["sameLinkSlots"]))
    if any(s["status"] != "ok" for s in report["sets"].values()):
        print("請核對套名，若有裝備在銀行，開銀行等資料載入後再 /reload。未核實的格子不能判定缺裝或附魔。")


def main():
    parser = argparse.ArgumentParser(description="唯讀查詢 ForeverAH 裝備管理員的防護與神聖快照。")
    parser.add_argument("--root", help="WoW 安裝根目錄或 _forever_，預設讀 local.md")
    parser.add_argument("--character", help="角色目錄名（名字-姓氏），預設讀 local.md 的 API 角色 slug")
    parser.add_argument("--account", help="WTF 帳號目錄名")
    parser.add_argument("--realm", help="伺服器目錄名")
    parser.add_argument("--json", action="store_true", help="含完整連結、詞綴與快照時間")
    args = parser.parse_args()
    try:
        character = args.character if args.character is not None else local_slug("~/.config/wow-forever/local.md")
        path = character_file(resolve_wow_root(args.root), character, args.account, args.realm)
        report = {"character": path.parents[1].name, **read_snapshot(path)}
    except (OSError, UnicodeError) as exc:
        sys.exit(f"無法讀取角色資料（{type(exc).__name__}），請核對路徑、檔案編碼及讀取權限。")
    except ValueError as exc:
        sys.exit(str(exc))
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    else:
        show(report)


if __name__ == "__main__":
    main()
