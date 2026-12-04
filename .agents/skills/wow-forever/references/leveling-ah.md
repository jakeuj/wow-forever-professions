# 懲戒聖騎練功採買

問主角色練等採買、星號低點、木箱、順路令狀或任務備料，用以下入口。未指定用途的「AH 推薦？」還要查[分解轉賣](auction-market.md#ah-推薦)。預設採用 local.md 的主角色、TW PvP 部落與目前等級。庫存盤點包含該角色身上、背包、銀行和信箱。輸入遊戲內的星號清單靠 Auction Star 1.2.0，在 AH 開啟後用 /reload 或登出存檔。

    python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --json
    python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --category 星號 --json
    python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --category 令狀 --zone 菲拉斯 --json

本機每次查詢會讀官方與插件快照、角色 API、裝備、原生星號和七天部落掛單。手機 Gemini 的私人 MCP 呼叫 `get_my_ah_brief`。兩者與網站的「練功採買」共用估價模組。網站可選等級和瀏覽器收藏。已交過的令狀可傳 `doneWrits` 或本機 `--done-writs`，值為令狀物品 ID。

回覆「再看一次 AH」時，沿用玩家在這個練等階段指定的主副天賦。若是主懲戒、副防護，裝備按[懲戒練等兼坦的採買順序](class-gear-stats.md#懲戒練等兼坦的採買順序)核對實穿裝與現有庫存，再決定哪些值得花金。

先核對 `buy` 和 `watch`，依下方整批價差判斷哪些值得買。回覆列實際件數、總價、單價上限和來源時間，附搜尋名及 Auctionator 匯入字串。木箱和令狀方案各自計算一份；現金支出扣自有物，木箱再扣退費換算每百點成本。可交易庫存另有出售價值。當兩份方案會共用同一批材料，不要將兩者加總當成可同時成交。報價老於三小時或缺價階時，工具只供追蹤。`training` 只列角色 API 尚未學會的訓練師配方（熔煉瑟銀、磁石），API 可能落後一兩天，轉述前看 `professionsAt`。

腳本用過去七天真實快照的第 25 百分位當近期低價基準，至少要有三個有貨日、十二個有貨小時才會自動列買點。價格不含成交資訊；稀有單件且價格幾乎沒變時先觀望。自製單價按完整原料價階計，不把原料視為免費。料理是十五分鐘一份，一般先補一小時；同類有庫存、已學圖紙、已完成任務，都優先排除。裝備以攻強當量粗估；預設提升至少 2 點與現有同部位的 5%，一次用金最多為當前餘額 15%，遠期任務單批以 5% 為限。

## 整批價差

歷史低價基準用來篩選買點。即使 `buy` 為空，仍要從 `watch` 找用途已確定且有缺口的自用材料。先扣庫存，以最新價階算出這次要買的數量、現付總價，以及比同數量按近期基準購買多花多少。最低價不夠買足時，用 `auction_changes.py --live --ids <物品 ID>` 補查各檔件數。

整批差額相對於用途與預算很小，而且站主確定要備齊時，直接建議補足缺口。等價值得省的金額較大、近期會自然取得足量，或用途仍未確定時，再建議等或分批買。站主指定的上限、預算及轉賣打平價照原條件判斷。採買數量有調整時，按實際建議數量重組[搜尋名稱與 Auctionator 匯入行](auction-market.md#可複製名稱與購物清單)。

例如 2026-12-04，坐騎任務需要 40 塊符文布，庫存 15 塊。最低一口價 4 銀 98 銅有 189 塊，雖然比近期基準每塊高 5 銅，補齊 25 塊也只多花 1 銀 25 銅，現付 1 金 24 銀 50 銅。確定要備齊就買 25 塊。

## 資料維護

資料維護入口為 `market/leveling-guide.mjs`。料理增益、藥劑使用門檻與圖紙優先對永恆版物品 tooltip、官方配方 ID、商人物品購入價。礦工磁石需銅錠與劣質的石頭各一，與力量祝福互斥。任務備料用部落任務 ID、角色已完成任務和實際交貨數量核對。[磁石](https://theforeverera.com/zh-tw/items/279960/) · [荒蕪之地碼錶系列](https://questing.wiki/wow-forever/quests/713/) · [安戈洛 A-Me 01](https://questing.wiki/wow-forever/quests/4244/) · [部落坐騎任務 97179](https://everlookdb.com/quest/97179/collection-of-goods)
