# 站主存檔上線（私人 MCP）

手機 Gemini 透過 Reader 的 MCP 查詢。公開價格取自官方行情；站主在遊戲寫檔後執行 `owner_sync.py`，私人 MCP 才能比對該份插件存檔與官方資料。來源、有效時間與部署入口見[系統架構](../../../../ARCHITECTURE.md)。

## 推送

1. 在台灣 PvP 部落拍賣場依[取得完整行情](profession-addon-workflow.md#取得完整行情)更新無限副本手冊的價階快照與拍賣小幫手的價格資料。等兩邊都完成後，輸入 `/reload` 或登出，讓下一步讀到本次存檔。
2. 執行 `python3 '<skill-dir>/scripts/owner_sync.py'`。它印出各部分的存檔時間、件數與大小；`--dry-run --out <檔案>` 只建不傳，`--no-gear` 略過裝備分析。
3. 看最後一行：`已上傳` 完成；`Worker 保留了較新的 …` 表示那部分 KV 裡比這次推的新，例如另一台電腦剛推過。

`status` 看 Worker 現在存的時間，`status --delete` 刪掉整份快照；沒刪也會在最後一次推送 30 天後到期。

推送內容與各部分時間：

| 部分 | 來源 | 時間 |
| --- | --- | --- |
| `scan` | 無限副本手冊的部落完整快照（`auctionator_prices.latest_scan`）：各物品價階，加上沒讀到價階的 ID | 快照欄位 `t`。2.2.1（格式 v4）記錄完成時間 `completedAt` |
| `auctionator` | 拍賣小幫手最近一次完整掃描（`last_full_scan`、`load_price_db`）：當天有件數的物品的最低價與件數；`gr:<物品>:<序號>` 照 `Data_Forever/Suffixes.lua` 換成 bonus ID 另外存。件數是當天看過最多，早上賣掉的晚上還在：同一趟有無限副本手冊快照時，刪掉快照沒列的並取快照件數（隨機屬性取兩者較小，詞綴仍可能已賣掉），沒有時 `mode` 註明可能含已賣掉的 | 掃描開始時間 |
| `syndicator` | Syndicator 所有角色：等級（身上裝備連結）、金錢、身上、背包、銀行（`bankTabs` 併入）、信箱 | `Syndicator.lua` 存檔時間 |
| `gear` | `auction_gear.analyze()` 對主角色（local.md 的 API 角色 slug）該職業每個專精的結果：角色用 Syndicator，掛單照 `auto` 取本機掃描與拍賣 API 較新的一份。掃描較新時，隨機屬性裝備能從掃描確認哪些後綴仍在架上的就用掃描，其餘改取 API（詞綴分得出來），`listings.label` 寫出各幾種。拍賣 API 只抓一次；抓不到時沿用掃描，`listings.label` 註明詞綴可能已賣掉。每件附 `search`，是拍賣場要搜的原名 | 掛單與角色兩者較新的時間 |

Publisher 逐部分比時間，推來的比 KV 裡舊就保留舊的，所以家裡電腦的舊存檔不會蓋掉公司剛推的。Syndicator 的時間是整個檔案的存檔時間，其他角色的內容是它上次登入時的樣子；回答小號的庫存時一併說明。

## MCP 回傳

經私人網址呼叫時，原有工具多了來源欄位，另有以下私人工具：

- **價格**（`get_item_prices`、`check_buy_list`、`check_price_alerts`、`get_item_trend` 的即時價階）：逐項用三小時內最新、且讀得到這項的來源。無限副本手冊和拍賣小幫手相隔 30 分鐘內算同一次造訪，先用手冊的價階，手冊沒讀到的才用拍賣小幫手。每項附 `source`（`api`／`scan`／`auctionator`）；`sources`（`check_price_alerts` 是 `sourcesTaipei`）列出所有來源的時間，超過三小時的標 `used: false`。`depthUnknown: true` 表示只有最低價與總件數，買滿試算按最低價估。拍賣小幫手掃到的隨機屬性裝備，在 `randomSuffixes` 依 bonus ID 列最低價，詞綴可能已賣掉。
- **等級**（`get_character_professions` 查站主自己的角色）：取 API 與 Syndicator 較高的等級，`levelSources` 列兩邊等級與時間。專業點數只有 API 有。
- **`get_my_inventory`**：Syndicator 的身上、背包、銀行、信箱，依 `character`、`item` 篩選；兩個都不給時只列件數。
- **`get_gear_upgrades`**：推送時算好的裝備升級。官方 API 比計算用的掛單新時，每項附 `apiNow`（目前官方最低價與件數，`listed: false` 是已下架）；隨機屬性裝備的 API 價階不分詞綴，`apiNow` 為 null，以計算時的掛單為準。

- **`get_my_ah_brief`**：主角色練功採買。可依用途、令狀地區與今天已交的令狀 ID 篩選，預設回傳最多五筆採買與限價。同步另存 Auction Star 收藏、角色專業（含副專業的已學配方）、已完成任務，各自保留來源時間。未同步收藏時 `favoritesAt` 為 null，已掃過的空清單回傳時間和零筆。詳見[練功採買](leveling-ah.md)。

回答時照工具給的 `source` 與時間寫出用了哪份資料。

問「手機為什麼還是昨天的」時，先確認當次可用的工具。私人 `get_my_ah_brief` 回傳 `sources` 與 `inventoryAt`、`gearAt`、`favoritesAt`、`professionsAt`、`questsAt`，只列問題涉及的來源並轉成台灣時間。庫存落後時確認該角色開過銀行或信箱，再寫檔、推送；星號落後時先開 AH；專業與任務看角色 API 的更新時間。只有公開工具時可查行情或開[手機指南](https://jakeuj.com/wow-forever-professions/mobile/)。

問「會通知我嗎」時，固定物品到價用 `check_price_alerts`，個人採買用 `get_my_ah_brief`。這兩個工具在呼叫時回報結果。站主自己的 Discord 買點另由 Publisher 自動檢查。手機 App 與背景通知的驗證情形見[維護與驗證紀錄](../../../../ARCHITECTURE.md#維護與驗證紀錄)。

## Discord 買點通知

每天台灣時間 10:00 有一份固定 AH 日報，即時買點另計、每天最多兩則。日報列出這輪實際讀到的官方快照時間、磁石等常用品的最低單價與件數，並說明個人買點或暫緩建議的原因。問「日報有沒有寄」時，用 `discord-status` 看 `daily.day`（台灣日期）、`daily.at`（嘗試時間）、`daily.result`（收件結果）。`sent` 表示 Discord 已回覆訊息編號，`delivery_unknown` 表示保留本日紀錄以免重複；`daily` 為空表示尚無日報投遞紀錄。`lastCheck` 與 `budgetUsed` 屬於即時買點。

日報和每次買點檢查都使用三小時內的台區 PvP 部落官方價階檢查附魔拆解。單件回本率須達 100%，每件預期淨利嚴格大於 1 金，最低一口價嚴格小於 5 金。淨利按材料最低掛價扣 5% 與買價計算，按每件淨利由高到低最多列 10 種，並附該價在售件數。拆解可獨立於角色庫存與七天走勢試算，即時推播和個人買點共用每天兩則的額度。`discord-status` 的 `disenchant.at` 和 `disenchant.matches` 分別記錄上次檢查採用的快照與符合條件的品項數。

指定價提醒由 Publisher 的 `DISCORD_PRICE_WATCH` 設定一項物品。熱情聖契（23203）的上限為 75 金（750000 銅），台區 PvP 部落官方最低一口價到 75 金或更低且有在售件數時符合。它使用三小時內的官方快照，獨立於角色等級、庫存與星號收藏。日報會列當前價與上限，觸發時與其他即時買點合併，共用每天兩則額度。持續到價只提醒一次，回漲超過上限或確認缺貨後再到價才重新提醒。

查指定價用 `discord-status` 的 `priceWatch` 核對上次採用的快照、價位、該價件數與狀態。要確認目前看到的行情，可用唯讀的 `discord-daily-preview`。新增或調整上限後，重新部署 Publisher 才會生效。個人收藏的手動查價依[星號收藏](auction-market.md#auction-star-星號收藏)。

### 主動買賣建議

每小時行情收集另把同一輪的價格與掛量摘要送給 Publisher，供私人 Discord 比對。用 `discord-status` 的 `recommendations.at`、`matches` 與 `top` 確認實際讀到的時間、即時命中數與判讀理由，`discord-daily-preview` 可唯讀看當輪內容。行情報價與走勢需要屬於同一輪、在三小時內。個人庫存與裝備以 24 小時為限，更新後執行 `owner_sync.py` 同步可交易庫存。

自動找懲戒與防護升級、團本一晚耗材、鍛造路線缺料與可出售的多餘庫存。星號收藏可供個人查價。團本物資預設按奧妮克希亞、防護及一晚用量試算，可在 Publisher 的 `[vars]` 指定 `DISCORD_RAID_PLAN = { preset = "onyxia", role = "tank", at = "2026-12-10T20:00:00+08:00" }`。自選場次時間填在 `at`，`preset` 可填 `onyxia` 或 `hyjal`，`role` 可填 `tank` 或 `damage`。有指定的場次且已滿級，才會在 72 小時內把確認急漲、供給收縮且有缺口的品項列為提早補貨。自動採買建議整批最多使用可用金 15%。

即時通知仍合併在每天兩則內。同一訊號經過兩輪有效快照確認離開條件後，才會在再次命中時提醒。日報區分可處理品項、近期低價試算的分解觀察和適合等待的價格變動。分解收益按材料掛價估算，材料缺成交證據時列觀察。新模式由 `DISCORD_MARKET_ALERTS` 控制。NPC 價差以 Battle.net 物品資料的售價確認，收集程序每輪最多查 24 個低價候選。

從已下載的 `auction-data` 目錄回放，可執行 `node scripts/collect-alert-trends.mjs --data <資料路徑>`。帶 `--hour <官方小時序號>` 可重播指定一輪，純回放只輸出摘要。部署順序是 Publisher 後接行情收集 workflow，再查狀態及日報預覽。

### 判讀通知狀態

在 repo 根目錄執行 `python3 .agents/skills/wow-forever/scripts/owner_sync.py discord-status`。看 `test` 確認是否啟用、`lastCheck` 看上次判斷、`budgetUsed` 看當天已使用或保留的買點額度。日期按台灣時間切換，時間戳是 UTC。若 `result` 為 `stale_or_missing_data`，用 `sources` 比對行情、歷史與庫存的時間。價階與歷史須在三小時內、庫存在 24 小時內，裝備升級另看角色裝備資料是否在 24 小時內。

回答「今天怎麼沒收到」時先做唯讀查詢。若玩家沒指明哪種通知，一併報告日報與即時買點。

- **10 點日報**。先比對 `daily.day` 與今天的台灣日期。日期是昨天或 `daily` 為空，代表今天還沒有投遞紀錄；10:00 前屬於尚未到排程時間。日期相符才引用 `daily.result`，並將 `daily.at` 轉為台灣時間。沒有買點或庫存過期時仍會寄日報。明確拒收時，10 點當小時的例行檢查會再嘗試。
- **即時買點**。將 `lastCheck` 轉成台灣時間，依下表解讀 `result`，並報 `budgetUsed`。手機 Gemini 可用私人 `get_my_ah_brief` 複查目前機會；投遞與額度要以頻道訊息或相應的站主狀態欄位核對。
- **日報行情**。09:41 是近期觀測到的快照時間，引用時以報告列出的官方時間為準。要看現在的報告內容，可用唯讀的 `discord-daily-preview`；要核對早上寄出的原文，查看該日 Discord 訊息。

| 上次檢查結果 | 怎麼回答 |
| --- | --- |
| `market_trends_pending` | 已有官方價階，等待同一輪的走勢摘要。指定價仍會照常判斷。 |
| `no_new_match` | 這輪沒有新的買點。已提醒且仍持續低價的物品也會得到這個結果。 |
| `daily_limit` | 有新買點，但當天兩則額度已用完或保留。隔天重新比價。 |
| `data_unavailable`、`older_snapshot` | 本輪無法取得採買資料，或收到的快照比已處理的舊。以後續更新為準。 |
| `sent`、`delivery_unknown` | 前者表示 Discord 已確認收件，後者保留額度以免重送。要判斷手機是否顯示通知，需看頻道與手機設定。 |

初次串接時，在 Discord 指定頻道建立 Webhook，在 repo 根目錄執行 `npx wrangler secret put DISCORD_WEBHOOK_URL --config guild/worker/wrangler.publish.toml`，於提示貼上網址。部署 Publisher 後，以站主的推送憑證執行下列指令。

| `owner_sync.py` 子命令 | 作用 |
| --- | --- |
| `discord-test` | 傳第一則測試。收到 Discord 訊息編號後開始檢查買點。測試獨立計數，已送達或送達未明時重跑都會保留原結果。 |
| `discord-confirm-test` | 當狀態是 `delivery_unknown` 且站主已在指定頻道看到測試訊息時，記錄人工確認並啟用排程。此操作不發訊息。 |
| `discord-check` | 立即重算一次，有新買點就會真的發送。同輪合併，每個台灣日最多兩則，持續命中只提醒一次。 |
| `discord-daily-preview` | 唯讀預覽此刻的日報內容。 |
| `discord-daily` | 補送本日報告到指定頻道。已送達或收件未明時，保留原紀錄。 |

令狀需在 Publisher 的 `[vars]` 設定 `DISCORD_WRIT_ZONE`（繁中地圖名）與 `DISCORD_WRIT_MAX_PER_100_COPPER`（每 100 聲望最多付幾銅），重新部署後生效。兩欄留空時，令狀仍可透過 Gemini 主動查詢。若要停用 Discord 推播，執行 `npx wrangler secret delete DISCORD_WEBHOOK_URL --config guild/worker/wrangler.publish.toml`。

## 隱私

快照只存在 KV 的 `owner-snapshot`，公開路徑沒有任何一段：Reader 的 `/mcp` 不帶金鑰時，工具與輸出和原本相同。私人網址 `…/mcp/<OWNER_MCP_KEY>` 本身就是鑰匙，只貼在 Gemini 的連接器設定，不寫進 repo、頁面或對話紀錄；外流時重設 `OWNER_MCP_KEY`。支援自訂標頭的客戶端改用 `/mcp` 加 `Authorization: Bearer <OWNER_MCP_KEY>`。

`OWNER_PUSH_TOKEN` 存在 Publisher 和站主本機，用於管理私人快照與 Discord 通知。`OWNER_MCP_KEY` 存在 Reader 和 Gemini，提供私人唯讀查詢。macOS 由 `owner_sync.py setup` 產生並存進鑰匙圈（service `wow-forever-owner-sync`，帳號 `push`、`mcp`），`mcp-url` 把私人網址複製到剪貼簿。其他系統設環境變數 `WOW_FOREVER_OWNER_PUSH_TOKEN`、`WOW_FOREVER_OWNER_MCP_KEY`。local.md 只記鑰匙圈位置。
