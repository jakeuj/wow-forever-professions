"""Private out-of-game shopping client. Returns the same data as the AI connectors."""
import argparse
import json
import sys

import owner_sync as sync


def call(tool, args):
    token = sync.secret("mcp") or sync.windows_credential("muse-mcp") or sync.windows_credential("grok-mcp")
    if not token:
        sys.exit("請設定 WOW_FOREVER_OWNER_MCP_KEY 或本機唯讀連接器")
    body = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": tool, "arguments": args}}
    response = sync.worker(sync.READER_URL, token, "POST", body, path="/mcp")
    result = response.get("result", {})
    if not result:
        sys.exit("請核對私人 MCP 授權及工具版本")
    text = result["content"][0]["text"]
    if result.get("isError"):
        sys.exit(text)
    return json.loads(text)


def gold(amount):
    return "—" if amount is None else f"{amount / 10000:.4f}".rstrip("0").rstrip(".") + "G"


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", nargs="?", choices=["advice", "bis60", "signals", "prices"], default="advice")
    parser.add_argument("items", nargs="*", help="物品 ID 或名稱，可用 ID=數量 或 ID/詞綴")
    parser.add_argument("--spec", choices=["holy", "prot"])
    parser.add_argument("--slot")
    parser.add_argument("--sort", choices=["gain", "gold"], default="gain")
    parser.add_argument("--limit", type=int, default=40)
    parser.add_argument("--since")
    parser.add_argument("--fee-copper", type=int)
    parser.add_argument("--json", action="store_true")
    a = parser.parse_args()
    if a.mode == "prices":
        if not a.items:
            parser.error("prices 需要物品 ID 或名稱")
        items = []
        for item in a.items:
            key, _, qty = item.partition("=")
            key, _, bonus = key.partition("/")
            items.append({"query": int(key) if key.isdigit() else key, "quantity": int(qty or 1),
                          **({"bonus": int(bonus)} if bonus else {})})
        data = call("get_item_prices", {"items": items, **({"feeCopper": a.fee_copper} if a.fee_copper is not None else {})})
    else:
        params = {k: v for k, v in vars(a).items() if k in ("spec", "slot", "sort", "limit", "since") and v is not None}
        if a.mode == "bis60":
            params["mode"] = a.mode
        data = call({"signals": "get_my_buy_signals", "advice": "get_my_buy_advice", "bis60": "get_gear_upgrades"}[a.mode], params)
    if a.json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return
    print(data.get("market"), "· 庫存", sync.taipei(data["inventoryAt"]) if data.get("inventoryAt") else "—")
    if data.get("warning"):
        print(data["warning"])
    for r in data["items"]:
        q = r.get("shopping", r)
        c = q.get("craft", {})
        print(r.get("name") or r.get("query"), r.get("error", ""), gold(q.get("price")),
              q.get("source", ""), sync.taipei(q["at"]) if q.get("at") else "—", q.get("advice", ""))
        print("  七天最低", gold(q.get("low7")), "歷史最低", gold(q.get("recordLow")), q.get("recordDate") or "",
              "目標", gold(q.get("target")), "備料", gold(c.get("subtotal")), c.get("status", ""))
        if c.get("recipe"):
            print("  扣庫存後", gold(c.get("afterStock")), "加代工共", gold(c.get("payable")),
                  "工作台待查" if c.get("stationUnknown") else "", "缺料或拾綁" if c.get("missing") else "")
        for up in r.get("upgrades", [r] if r.get("spec") else []):
            d = up.get("actual")
            print(" ", {"prot": "防護", "holy": "神聖"}[up["spec"]], up["slot"], "+" + str(up["gain"]),
                  "比較", up["replaces"] or "空欄")
            if up.get("better"):
                other = up["better"]
                print("  同部位替代", other["name"], gold(other["price"]), "提升", other["gain"])
            for label, stat in (("實穿", d), ("最佳持有", up.get("bestOwned"))):
                if stat:
                    print(f"  {label}防禦估計 {stat['defense']}→{stat['after']}（{stat['change']:+}），距 440 差 {stat['gap440']}",
                          "資料不全" if stat["partial"] else "")
        if r.get("perGold") is not None:
            print("  實際花費", gold(r.get("netCostCopper")), "每金提升", r["perGold"])
        for alt in ([r["cheaper"]] if isinstance(r.get("cheaper"), dict) else r.get("cheaper", [])):
            print("  便宜次選", alt["name"], gold(alt["price"]), "提升", alt["gain"], "省", gold(alt["saves"]))
    print("共", data.get("total", len(data["items"])), "筆")


if __name__ == "__main__":
    main()
