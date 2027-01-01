# 離線查裝備管理員的防護與神聖

問「補裝主手附了什麼」、「兩套共用哪面盾」或「這枚戒指要換哪格」時，先查指定角色的已存配裝。從 repo 根目錄執行，Windows 先設 `$env:PYTHONIOENCODING='utf-8'`。

```sh
python .agents/skills/wow-forever/scripts/equipment_sets.py
python .agents/skills/wow-forever/scripts/equipment_sets.py --character '名字-姓氏' --json
```

預設從 `local.md` 取安裝根目錄與主角色的 API 角色 slug。可用 `--root` 指向安裝根目錄或 `_forever_`，用 `--character` 給角色目錄名或「名字 姓氏」。同名時加 `--account '<帳號>' --realm '<伺服器目錄>'`，兩者都填本機目錄名。找不到、同名未排除或存檔無效時，指令會在標準錯誤說明原因並傳回非零狀態。不要改拿其他角色、備份或帳號層的 `ForeverAHDB.scan`。

腳本用 `LuaReader` 唯讀解析 `_forever_/WTF/Account/<帳號>/<伺服器目錄>/<角色>/SavedVariables/ForeverAH.lua` 的 `ForeverAHCharDB.equipmentSets`（schema 1）。只讀表格，不執行存檔。個人資料和輸出留在本機。配裝會變動，每次重讀，勿抄進 `local.md`。

## 取得與驗收

1. 啟用支援套裝快照的 ForeverAH，更新後**完整結束並重開遊戲**。登入目標角色，在[內建裝備管理員](class-macros-and-threat.md#雙天賦換裝)確認已儲存的名稱完全符合「防護」與「神聖」。換了物品要更新對應套裝。讀檔不必輪流穿兩套、切天賦或開拍賣場。
2. 等約 10 秒，銀行有裝備就開銀行等載入完成。可先用 `/dump ForeverAHCharDB.equipmentSets` 核對，再於銀行開著時 `/reload`，或正常登出。若角色檔不存在、只有 `visits` 或仍缺快照，確認完整重啟、插件啟用、角色路徑與檔案修改時間，再做一次。
3. 重跑上方指令。核對角色、`atTaiwan`、`bankOpen`、兩個套名、狀態與遊戲畫面。改一格並儲存後再測，確認 `at` 變新、該格跟著變，另一套仍依自己的連結判讀。用 `--json` 看完整連結及 ID。開發時跑 `python -m unittest discover -s scripts -p test_equipment_sets.py`，只用合成存檔。

## 逐格判讀

- 回答時列出角色、套名、槽位、來源與台灣快照時間。`at` 是插件讀取的 Unix 秒，檔案修改時間只能證明何時寫檔。沿用[私人買點](owner-sync.md#discord-買點通知)的角色資料時限，滿 24 小時標 `stale=true`，僅作歷史參考。即使未滿一天，早於玩家換裝、重附魔或重存套裝的資料也要先更新。
- `sets` 只看「防護」、「神聖」。`setID=0` 有效。只有 `ok`、`partial` 可逐格讀。`pending` 等待確認，`unavailable` 無法核實，`absent` 找不到同名套裝，三者都不能推斷穿了什麼。缺資料或格式矛盾時，工具會將對應套裝或格子標成 `unavailable`。永遠不拿 `lastKnown` 補本次快照。
- 槽位是 1 至 19，JSON 物件的鍵為字串，如 `sets["神聖"].slots["16"]`。11、12 戒指與 13、14 飾品分開保留，同 ID 也要逐格核對。16 主手、17 副手、18 遠程／聖契。兩套分開看武器與聖契。`sameLinkSlots` 列出同格同連結，提示可能共用，例如同一面盾。相同連結不足以推算物品件數。

| 格子狀態 | 可用資訊 |
| --- | --- |
| `verified` | 依完整 `link`、`itemID`、`source`（身上 `equipped`、背包 `bag`、銀行 `bank`）、`enchantID`、`suffixID`、`variantKey` 判斷。只有明確的 `enchantID=0` 表示未附魔。 |
| `ignored`、`empty` | 前者刻意略過，不能補實穿裝。後者指定空格。兩者都不能推論庫存。 |
| `missing` | 位置不明，銀行關閉時也可能發生，勿判定已出售或需要重買。 |
| `unavailable`、`pending` | 前者無法核對，`bankClosed` 需開銀行重讀。後者仍在載入。和 `missing` 一樣，`reportedItemID` 只供追查，附魔和詞綴未知。 |

## 比裝、附魔與採購

- **已存配裝**依該套已核實的格子比。詞綴看完整連結與 `variantKey`，保留正負 `suffixID`。即使第 7 欄是 0，仍可能有 `bonusIDs`。用[離線引擎](class-gear-stats.md#離線引擎)的 `score 物品ID/bonus1.bonus2` 比同級、同專精分數，別把 suffix 當 bonus。引擎無法還原該詞綴時，列出未核實項，不套用底名分數。查[附魔](class-gear-stats.md#聖騎士附魔)先區分已附的效果 ID、施法 ID 和材料 ID，算替換淨增。確定共用的物品只規劃一次，列兩系取捨。
- **上次實穿**查 [Syndicator](syndicator-inventory.md) 的 `equipped` 與軍械庫，核對兩邊時間。單格來源在身上不能證明穿了整套或啟用哪個天賦。套裝缺資料時可另報實穿與庫存，標明另一套仍未知。
- **最佳持有裝**沿用[拍賣裝比較](class-gear-stats.md#按角色天賦比較拍賣裝)和[私人採購助手](owner-sync.md#私人採購助手)的身上、背包、銀行與信箱。套裝是對物品的引用，不加進庫存，不改 AH 基準。戒指與飾品核對唯一限制，再比最佳兩件中較弱的一件。只贏已存配裝時先列免費換裝。若快照比庫存新且兩者衝突，先查證持有狀態，避免重買。
