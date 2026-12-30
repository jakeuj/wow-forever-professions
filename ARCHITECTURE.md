# WoW Forever 手機情報架構

出門時想知道「磁石值得補嗎？」，需要兩個時間。台區 PvP 部落目前有人賣多少，看最近一次拍賣快照；自己是否缺貨，看角色上次把背包、銀行和信箱存檔的時間。以下按實際資料流說明手機如何取得兩個答案。玩家入口在[手機查價與攻略](https://jakeuj.com/wow-forever-professions/mobile/)，私人查詢另見[同步筆記](https://jakeuj.com/wow-forever-professions/notes/mobile/)，程式與頁面索引見 [README 維護地圖](README.md#維護地圖)。

## 行情、手機查詢與 Discord 通知的資料流

```mermaid
flowchart TD
    B["Battle.net 永恆 API"] -->|"行情、公會、配方"| A["GitHub Actions 收集器"]
    P["Cloudflare Publisher"] -->|"檢查目標小時，缺價階才觸發"| A
    A -->|"公開快照"| P
    A -->|"行情歷史"| H["GitHub · auction-data"]
    A -.->|"同輪價量與既有歷史"| T["Actions · 每小時走勢摘要"]
    T -.->|"認證上傳"| P
    W["WoW 插件"] -->|"重新載入或登出"| S["本機 SavedVariables"]
    S --> O["本機 owner_sync.py"]
    B -->|"專業、已完成任務與裝備分析所需資料"| O
    O -->|"認證上傳"| P
    P --> K["Workers KV · 公開快照與私人紀錄分鍵儲存"]
    P -.-> J["Workers KV · 私人走勢摘要"]
    K --> R["Cloudflare Reader"]
    B -->|"軍械庫查詢"| R
    H --> R
    G["GitHub · main"] -->|"網站、工具與靜態資料"| F["GitHub Pages"]
    G -->|"物品目錄"| R
    H -->|"價格走勢"| F
    R -->|"公開價階、公會與軍械庫"| F
    R -->|"公開或私人唯讀 MCP"| M["Gemini 連接器"]
    M --> Q["手機 Gemini ＋線上 skill"]
    P -->|"收到快照或定時檢查"| D["DiscordAlerts · Durable Object"]
    K -->|"官方價階、站主庫存與裝備"| D
    H -->|"七天掛價"| D
    J -.->|"同輪走勢，用於主動買賣建議"| D
    D -->|"靜音改寫整點報告，另送買點通知"| C["指定的私人 Discord 頻道"]
    F --> V["手機瀏覽器"]
    G -->|"專案 wow-forever skill"| L["本機 Codex、Claude Code、Antigravity"]
    S --> L
```

虛線是同輪走勢與製造利潤摘要，由行情收集送給 Publisher。

**行情與歷史。** 官方快照每小時換一批，同一週分鐘數固定，每週四維護後跳一次。Publisher 的 Durable Object `AuctionClock` 在價階寫入後，排在該快照時間加 60 分 45 秒派 Actions 去抓；還沒出就每 2 分鐘重試，十次後每 10 分鐘，逾時 3 小時停手。:12、:27、:42、:57 的 cron 是備援，只在新快照逾時 15 分鐘時派工，並在 alarm 遺失時補排。Actions 取得台區 PvP 部落 113 號單件掛單與可堆疊商品，同輪資料才發布。價階記每個單價有幾件，歷史記最低掛價，用於估算相對低點。公會概況、工匠與配方另由每日台灣時間 07:20 的排程收集，實際完成時間看快照。[排程](guild/worker/collect-clock.mjs) · [備援](guild/worker/dispatch.mjs) · [拍賣收集](.github/workflows/auction-collect.yml) · [公會收集](.github/workflows/guild-collect.yml) · [永恆 API 實測](.agents/skills/wow-forever/references/battlenet-api.md)

**採購與坦補評分。** 同輪的 [採購統計](scripts/shopping_history.py) 用官方逐時快照重算七天最低、中位數與 P25。物品和詞綴的累積最低掛價保留在資料分支的 `shopping-history.json`，跨過 90 天也保留。精確詞綴自開始記錄後累積。價階、統計、配方與商人單價分別從同輪官方資料及站內配方庫準備好，Reader 與 Publisher 共用 [採購判斷](guild/worker/shopping.mjs) 和 KV 的 `market-shopping`。缺失的詞綴價格不得用底名價代替。

**遊戲外的推薦購買。** 本機載入已安裝的 Forever Leveling BiS，用 `Tooltip.ItemVerdict` 與角色設定在 60 級比較身上、背包、銀行與信箱。只上傳符合提升條件的索引和必要的私人摘要。後續新掛單即使未出現在上次的推薦清單，仍能在雲端重新排序。遊戲寫檔後 Windows 使用者排程及 macOS LaunchAgent 會同步存檔。原始 Lua、權杖和私人索引均不隨公開資料發布。[安裝、停用及本機查詢](.agents/skills/wow-forever/references/owner-sync.md#私人採購助手)

**主動買賣的走勢摘要。** 同一個 Actions 工作流程用新一輪行情與既有逐時掛價、掛量生成摘要，經認證寫入 KV 的 `market-alert-trends` 鍵。同一步也用完整價階算配方庫每個配方的製造淨利，淨利 ≥ 1 金的一起送出。Discord 比對價階與摘要的官方時間，兩者須屬同一輪且在三小時內。[走勢收集](scripts/collect-alert-trends.mjs) · [製造利潤](market/craft-profit.mjs) · [Publisher](guild/worker/publish.mjs) · [買賣判斷](market/alert-recommendations.mjs)

**公開與私人讀取。** GitHub Pages 由 `main` 根目錄發布。訪客開行情頁後，瀏覽器讀公開快照及歷史，網站星號留在該瀏覽器。Reader 的公開路由提供行情、公會資料與角色軍械庫。私人 MCP 驗證成功才可讀站主快照；寫入快照另用 Publisher 憑證。手機離開家中網路或遊戲電腦關機後，公開收集照常運作，私人查詢沿用雲端尚有效的最後存檔。[Reader](guild/worker/index.mjs) · [私人存取與逐段合併](guild/worker/owner.mjs) · [GitHub 行情歷史](https://github.com/jakeuj/wow-forever-professions/tree/auction-data)

**公開攻略與計算工具。** 練等路線從版本固定的插件資料、已核對的官方配方與人工修訂建置。釣魚、任務及職業攻略另外註明遊戲版本與查證來源。Pages 讀這些產物，再按需要取行情估價或從軍械庫匯入配方。維護時依「要改路線、改物品資料、還是只換價格」選對建置入口。[練等來源與產物](README.md#練等來源與產物) · [玩法與物品資料來源](.agents/skills/wow-forever/references/public-data-sources.md)

### ForeverAH 資料介面

[wow-forever-ah](https://github.com/jakeuj/wow-forever-ah) 維護 ForeverAH 插件與安裝器。本 repo 發布歷史基準與分解表，也負責讀取插件寫出的掃描。

| 方向 | 目前格式與讀取行為 |
| --- | --- |
| 網站 → 插件歷史行情 | 拍賣收集從 `auctions.json` 產出 `auction-data` 分支的 `forever-ah-history.json`。使用 `schema: 1`、`market: {region: "tw", ruleset: 1, house: 113}`（台服 PvP 部落）、`at`（Unix 秒）及以物品 ID 為鍵的 `medians`、`day`、`low` 銅幣單價表，分別記錄七天中位數、近一天中位數和七天低檔價。 [歷史基準建置](scripts/build-forever-ah-history.mjs) · [發布流程](.github/workflows/auction-collect.yml) |
| 網站 → 插件分解表 | `main` 的 `market/disenchant.json` 提供 `conversions`（次級到強效精華 ID）、`yields`（每個結果依序記權重、件數、材料 ID）及 `gear`（物品 ID、名稱、品質、從 0 起算的 `yields` 索引）。安裝器驗證兩份 JSON 後寫入 `History.lua`，下載或驗證失敗時沿用上次有效檔。登入或 `/reload` 載入更新。 [分解表建置與驗證](README.md#分解價差排行) · [分解表來源與授權](.agents/skills/wow-forever/references/auction-market.md#分解表來源與替代資料) |
| 插件 → 站主同步 | 遊戲重載或登出把最近一次完整掃描寫入 `SavedVariables/ForeverAH.lua` 的 `ForeverAHDB.scan`。使用相同的 `schema` 和 `market`，`at` 是掃描時間（Unix 秒），`depths` 以物品 ID 儲存由低到高的 `[單價銅, 件數]`。可選的 `summary` 含 `historyAt`（Unix 秒）及 `deals`、`watch`、`disenchant`（各最多三筆）。每筆共有 `id`、`price` 和 `count`，依序另帶 `median`、`limit` 或 `profit`，分解另含 `evidence`。 [存檔解析](.agents/skills/wow-forever/scripts/auctionator_prices.py) |

站主同步略過市場、版本或價階無效的掃描，在 ForeverAH 與無限副本手冊的完整掃描中取較新的一份，同時間優先用 ForeverAH。摘要無法使用時仍可同步有效價階。同步會把時間轉成 ISO 8601，並標記 ForeverAH 的來源，再由 Publisher 按各段觀測時間更新私人快照。私人 MCP 讀取快照，Discord 整點報告只採用三小時內且摘要有效的 ForeverAH 掃描。 [站主存檔同步](.agents/skills/wow-forever/references/owner-sync.md#推送) · [Worker 驗證](guild/worker/owner.mjs)

變更資料格式時，先讓安裝器、插件或站主同步的讀取端兼容新舊格式，再更新對應的寫入端。驗收時，用插件 README 的離線安裝參數帶入兩份網站資料，並用站主同步測試核對掃描價階、來源、摘要與異市場拒絕行為。 [ForeverAH 安裝與測試](https://github.com/jakeuj/wow-forever-ah#readme) · [站主同步測試](scripts/test_owner_sync.py)

### 資料多久以前的？

手機顯示台灣時間。遊戲掃描、檔案寫入、API 的 `Last-Modified` 與整份上傳的 `pushedAt` 各有意義；傳上一份舊檔案，觀測時間仍是原來那一次。

| 資料 | 時間代表什麼 | 何時更新、過期後如何使用 |
| --- | --- | --- |
| 官方價階與七天走勢 | 價階的 `updatedAt` 源自該輪行情；歷史只取實際收到的快照 | 官方價階有效三小時。價格歷史近七天逐小時、更早逐日，保留 90 天。缺可信價階時，練功採買僅供追蹤。 |
| Discord 私人走勢摘要 | `updatedAt` 取官方行情時間，與價階對到同一分鐘 | 每輪有新行情時產生，有效三小時。價階先到時，主動建議等同輪摘要，指定價仍可依價階檢查。 |
| DungeonsForever、Auctionator 完整掃描 | 各自記錄開始掃描的時間；手冊有逐檔件數，Auctionator 可能只有最低價與當天看過的件數 | 進部落 AH 完整掃描、寫檔並推送。私人價格工具逐項挑三小時內可用來源。同趟造訪優先取手冊價階；只有最低價時標記 `depthUnknown`。 |
| 遊戲 AH 星號 | Auction Star 快取的最後掃描時間；另記寫檔時間判斷同次掃描的變更 | 用該角色打開 AH 讓插件取得收藏，`/reload` 或登出後推送。`favoritesAt` 有時間且筆數為零表示已讀到空清單，缺時間表示尚無可用紀錄。 |
| 裝備、背包、銀行、信箱 | `inventoryAt` 是 Syndicator 整份存檔時間。每個角色、銀行與信箱各有最後造訪時機 | 登入對應角色，打開要更新的銀行或信箱，寫檔後推送。裝備升級另看計算所用的角色與掛單時間。 |
| 個人專業、已學圖紙、已完成任務 | 私人快照的 `professionsAt`、`questsAt` 各取角色 API 回傳的 `Last-Modified` | 執行本機同步時擷取。剛學或剛交的內容可能要等官方更新；查公開角色的專業也可直接走軍械庫。 |
| 公會名冊、工匠、配方目錄 | `fetchedAt` 與 `expiresAt` 是該份資料的收集和到期時間 | 每日收集，快照有效七天；其中一項取得失敗，既有快照沿用到原到期時間。 |
| 私人快照整體 | `pushedAt` 是上次推送時間，Publisher 逐段保留較新資料 | 最後推送 30 天後雲端快照到期。這是保存期限；判斷能否採買仍看各段來源。 |

在 repo 根目錄執行以下指令即可核對「遊戲 → 本機 → 雲端」。第一行唯讀，第二行將已寫入磁碟的資料送到私人 KV。跨電腦使用時也可在第一行看出雲端是否已有較新的存檔。[同步方式與金鑰設定](.agents/skills/wow-forever/references/owner-sync.md) · [Syndicator 記錄時機](.agents/skills/wow-forever/references/syndicator-inventory.md)

```sh
python3 .agents/skills/wow-forever/scripts/owner_sync.py status
python3 .agents/skills/wow-forever/scripts/owner_sync.py
```

### 本機與手機的技能

| 使用環境 | 指令與工具從哪裡來 | 如何更新 |
| --- | --- | --- |
| 本機 Codex、Claude Code、Antigravity | 在此 repo 開啟專案。Codex 與 Antigravity 可探索 `.agents/skills/wow-forever/`，Claude 的 `.claude/skills/wow-forever` 連到同一目錄；本機腳本能查遊戲檔案、API 與網站資料 | 維護一份專案技能。共用的使用者層 skills 另有其目錄。角色與安裝位置由 repo 外的個人設定提供。[專案技能](.agents/skills/wow-forever/SKILL.md) · [Antigravity 探索路徑](https://antigravity.google/docs/skills) |
| 手機 Gemini | 線上 skill 保存繁中問法、工具選擇與回答格式。自訂連接器把查詢送到 Reader，授權範圍決定可見資料 | 在 Gemini 網頁版設定連接器；要更新 skill 的檔案，在網頁版重新匯入。此部署的來源為本機私人設定目錄中的 `gemini-skill/SKILL.md`，匯入包為 `wow-forever-ah-skill.zip`。推送 repo 和重打包後，仍須更新 Gemini 帳戶內的那份。[Gemini 技能](https://support.google.com/gemini/answer/17094296) · [自訂連接器與適用帳戶](https://support.google.com/gemini/answer/17209137) |

站主在本機用 `owner_sync.py mcp-url` 取得私人連接器網址，將它填入自己帳戶的連接器設定。公開 Pages 只取公開資料，個人連接器網址與寫入憑證各自留在私人設定。Google 對自訂連接器列有帳戶、地區與語言條件；手機端是否開通以該帳戶設定及實際呼叫結果為準。

### 手機能問哪些工具？

| 存取 | MCP 工具 | 例子 |
| --- | --- | --- |
| 公開 | `get_item_prices`、`get_item_trend` | 一組磁石照掛單買要花多少？最近七天算便宜嗎？ |
| 公開 | `check_buy_list`、`check_price_alerts` | 這張採買清單買得齊嗎？指定物品有幾件在我給的上限內？ |
| 公開 | `get_character_professions` | 指定台服角色的鍛造技能多少？已學哪些配方？ |
| 私人追加 | `get_my_inventory` | 上次存檔時，秘銀外殼放在背包、銀行還是信箱？ |
| 私人追加 | `get_gear_upgrades` | 傳入 `mode=bis60`，坦補各部位最大提升多少？ |
| 私人追加 | `get_my_buy_advice`、`get_my_buy_signals` | 哪些升級到價了？有更便宜的次選嗎？ |
| 私人追加 | `get_my_ah_brief` | 哪些消耗品需要補？星號哪些太貴？去菲拉斯適合接哪張令狀？ |

**磁石值得補嗎？** Gemini 透過私人連接器呼叫 `get_my_ah_brief`，有需要再用 `get_my_inventory` 看位置。Reader 取最新可用價階、七天掛價與主角色庫存，用與網站共用的估價程式計算。已有足量時先回「庫存已足」。有缺額且價格合適時，回答應列可買數量、總價、單價上限、行情及庫存的台灣時間。低點以七天第 25 百分位估算，至少需三個有貨日及十二個有貨小時。裝備分數是估值，隨機詞綴與任務替代品仍須核對。在 repo 根目錄也可執行 `python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --json` 對照本機結果。[工具定義](guild/worker/mcp.mjs) · [採買規則](.agents/skills/wow-forever/references/leveling-ah.md)

## 手機情報優化順序

手機可以在 Gemini 主動查價，站主也能在指定的 Discord 頻道查看整點報告。各來源的新鮮度與自動同步仍有以下改善空間。

1. **先看得出資料落後在哪裡。** 建議新增唯讀私人 MCP 工具 `get_my_data_status`，列出行情、庫存、裝備、星號、專業與任務的來源時間，以及各自可做的更新動作。本機在偵測存檔寫完後合併短時間內的變更，僅於相關資料變動時排一次同步。失敗可重試，跨機器沿用逐段保留新檔的規則。驗收用兩台電腦先後推送，並讓手機在電腦關機後再查一次。
2. **收新快照就重算買賣建議。** Publisher 在收到官方價階、同輪走勢摘要、私人存檔或每 15 分鐘排程時檢查。主動模式從可穿的裝備、團本耗材、鍛造缺料與可交易庫存找機會，即使星號清單為空也會評估。用近期掛價、掛量與時段變化區分短期震盪和連續漲跌，再判斷要買、提早補貨、先賣一部分或觀望。個人判斷採用 24 小時內的庫存與裝備。指定價追蹤依官方價階判斷，原始黑鑽石為 20 金以內，聖劍成品須低於 500 金。整點報告排除生命精華與熱情聖契。固定品項也可隨時用 `check_price_alerts` 查價。[買賣判斷](market/alert-recommendations.mjs)
3. **Discord 整點報告和私人買點。** 正式 Publisher 設定 `DISCORD_HOURLY_ONLY = true`，透過同一組 Webhook 改寫原訊息。手機可開報告裡的行情頁複查，也可以直接問 Gemini。[Discord 維護指令](.agents/skills/wow-forever/references/owner-sync.md#discord-買點通知) · [Discord Webhook](https://docs.discord.com/developers/resources/webhook)

`DISCORD_BUY_SIGNALS = true` 另外啟用私人買點。官方行情、本機快照和排程共用同一個 DiscordAlerts Durable Object，按物品及詞綴合併專精並去重。指定上限優先，其餘用 P25，樣本至少三個有貨日及十二個有貨小時。防護降低防禦仍提示。維持同價不重發，進一步降價或確認缺貨後重新到價才重發。可用 `discord-buy-preview` 模擬和 `discord-buy-status` 驗收，關閉此開關不影響整點報告。

整點報告取代原本 10:00 的日報：每份新快照與同輪走勢到齊後，Publisher 改寫頻道裡同一則訊息（第一則以靜音旗標發出，之後只改寫，手機不響）。報告以官方快照標記時間與預計下一份，列常用品最低單價、指定價、主動買賣建議與已學配方淨利 ≥ 1 金的成品。賣出建議加總各部落角色的可交易庫存，逐項寫出在哪隻角色的哪裡。私人存檔同步後也會改寫；內容沒變就不動。走勢逾時 15 分鐘未到時照發不含建議的版本，行情無法讀取或角色庫存過期時寫出缺少的資料。這台 Mac 可用 `owner_sync.py autosync install` 在每次 `/reload` 後自動同步存檔。

| 下一批值得做的工具 | 已可重用 | 還需要什麼、適合放哪裡 |
| --- | --- | --- |
| 「我今晚去菲拉斯，能一起辦哪些事？」 | 令狀地區、等級、已交任務、採礦與釣魚資料 | 補可核對的交付點、前置和採集區。Pages 顯示通用地圖路線，私人 MCP 按玩家指定地區與進度刪減。 |
| 「下一個副本有哪些前置，哪件任務獎勵值得拿？」 | 已完成任務、裝備估分、本機任務獎勵查詢 | 補永恆版部落任務鏈、入口及獎勵選項對照。以公開副本清單配私人進度比對。[任務獎勵查詢](.agents/skills/wow-forever/scripts/quest_rewards.py) |
| 「我還缺哪些鍛造圖紙，跟誰學或請誰做？」 | 私人已學配方、公開工匠名冊、商人基準價及配方目錄 | 補齊各圖紙的取得條件、圖紙物品與學會配方的 ID 對照。Pages 查來源與代工，私人 MCP 再扣已學項目。[工匠名冊](https://jakeuj.com/wow-forever-professions/professions/artisans/) |

## 維護與驗證紀錄

| 常見情境 | 手機查詢怎麼答 | 整點報告的預期行為 |
| --- | --- | --- |
| 行情新，銀行還是昨天的 | 報兩個時間，列出舊庫存與當前單價 | 列當前價與過期庫存狀態 |
| 電腦關機 | 查雲端行情及最後存檔，說明各來源時間 | 繼續用雲端行情更新 |
| 遊戲星號還沒同步 | 提示開 AH、寫檔並推送，其他商品仍可直接查名 | 主動模式仍會依行情與庫存評估推薦 |
| 官方價階先到，走勢尚未更新 | 仍可查當前價階 | 主動建議等同輪摘要，指定價照常檢查 |
| 同個裝備連續兩輪都便宜 | 兩次查詢都可報最新掛價 | 在原訊息顯示新一輪的結果 |
| 這輪庫存已足或售價過高 | 回「這輪可以等」，指定品項可查等待價 | 依本輪資料列可處理或宜觀望的品項 |

| 驗證層 | 最近一次驗證狀態（台灣時間） | 如何重驗 |
| --- | --- | --- |
| 正式 Reader 與私人 MCP | 已驗證。公開 `tools/list` 列五個工具，私人列十個。私人 `get_my_ah_brief` 的星號查詢成功，含分開的庫存、星號與行情時間 | 對正式 Reader 執行公開與私人唯讀呼叫，各比對工具清單。私人回應只在私人環境檢查。 |
| 手機網頁入口 | 公開工具收在手機查價與攻略，Gemini 問法與同步步驟收在站主筆記 | 從攻略開查價指南，從頁尾站主筆記開同步步驟。核對問法複製與剪貼簿手動備援。 |
| 手機 Gemini App | 待帳戶實機確認 | 要求 Gemini 查磁石庫存與存檔時間，確認實際使用「黎明之劍」的私人工具。只回公開現價，就先檢查連接器帳戶與授權。 |
| Discord 單則更新 | 保留靜音更新的整點報告。額外私人買點以獨立狀態記錄。 | 用 `owner_sync.py discord-status` 核對 `hourlyOnly` 和 `hourly.messageId`。 |
| 主動買賣建議與指定價 | 整點報告列出主動建議及指定價。賣出列寫出角色與存放位置。 | 用 `discord-hourly-preview` 核對行情與報告內容。 |
| 整點報告與依快照抓行情 | 2026-12-03 18:49 首次靜音發出，18:51 依 18:47 快照與 18:36 存檔改寫同一則，含已學配方淨利。`AuctionClock` 已排 19:48:07 派工，alarm 實際派工待下一輪確認 | `discord-status` 的 `hourly`（`messageId`、`snapshotAt`、`at`）與 `collection`（`snapshotAt`、`expectedAt`、`result`），對照頻道裡的「部落 AH 整點報告」。 |
| Windows 自動同步與買點 | 已驗證遊戲寫檔後自動同步，正式 Discord 收件成功，重送相同快照不重複通知。 | 查 `autosync status` 和 `discord-buy-status`，比對 checked、result 及 lastSent。 |
| 這台 Mac 自動同步存檔 | 2026-12-03 18:52 安裝 LaunchAgent，以 `launchctl kickstart` 手動觸發一次，推送成功（exit 0）。遊戲內 `/reload` 觸發待實機確認 | `owner_sync.py autosync status` 看執行次數與最後幾行紀錄，再對照 `discord-status` 的 `hourly.inventoryAt`。 |

改工具時先同步 Worker 的工具清單與手機 skill；改價格時效時一起核對網站、MCP 與此表。Pages、Reader、Publisher 有各自的發布入口。[部署方式與驗證指令](README.md#驗證)
