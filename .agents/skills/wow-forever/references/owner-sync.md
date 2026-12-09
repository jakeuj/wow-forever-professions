# 站主存檔上線（私人 MCP）

手機 Gemini 透過 Reader 的 MCP 查詢。公開價格取自官方行情；站主在遊戲寫檔後執行 `owner_sync.py`，私人 MCP 才能比對該份插件存檔與官方資料。來源、有效時間與部署入口見[系統架構](../../../../ARCHITECTURE.md)。

## 推送

1. 在台灣 PvP 部落拍賣場依[取得完整行情](profession-addon-workflow.md#取得完整行情)更新無限副本手冊的價階快照與拍賣小幫手的價格資料。等兩邊都完成後，輸入 `/reload` 或登出，讓下一步讀到本次存檔。
2. 執行 `python3 '<skill-dir>/scripts/owner_sync.py'`。它印出各部分的存檔時間、件數與大小；`--dry-run --out <檔案>` 只建不傳，`--no-gear` 略過裝備分析。
3. 看最後一行：`已上傳` 完成；`Worker 保留了較新的 …` 表示那部分 KV 裡比這次推的新，例如另一台電腦剛推過。

`status` 看 Worker 現在存的時間，`status --delete` 刪掉整份快照；沒刪也會在最後一次推送 30 天後到期。

**這台 Mac 自動推送。** `owner_sync.py autosync install` 裝一個 LaunchAgent，監看各帳號的 `SavedVariables` 資料夾。遊戲 `/reload` 或登出寫檔後，它等 20 秒讓各插件寫完，再執行一次推送，最多一分鐘一次。紀錄寫在 `~/Library/Logs/wow-forever-owner-sync.log`。`autosync status` 看狀態、監看的資料夾與最後幾行紀錄，`autosync uninstall` 移除。第一次推送若跳出鑰匙圈存取提示（`wow-forever-owner-sync`），請按「永遠允許」。Windows 仍在 `/reload` 後手動執行。

推送內容與各部分時間：

| 部分 | 來源 | 時間 |
| --- | --- | --- |
| `scan` | ForeverAH 或無限副本手冊最近一份完整部落快照（`auctionator_prices.latest_scan_with_source`）。ForeverAH 另帶歷史低價、指定價與分解摘要 | ForeverAH 用 `scan.at`。無限副本手冊使用快照的 `completedAt` 或 `t` |
| `auctionator` | 拍賣小幫手最近一次完整掃描（`last_full_scan`、`load_price_db`）：當天有件數的物品的最低價與件數；`gr:<物品>:<序號>` 照 `Data_Forever/Suffixes.lua` 換成 bonus ID 另外存。件數是當天看過最多，早上賣掉的晚上還在：同一趟有無限副本手冊快照時，刪掉快照沒列的並取快照件數（隨機屬性取兩者較小，詞綴仍可能已賣掉），沒有時 `mode` 註明可能含已賣掉的 | 掃描開始時間 |
| `syndicator` | Syndicator 所有角色：等級（身上裝備連結）、金錢、身上、背包、銀行（`bankTabs` 併入）、信箱。`places` 依物品 ID 列可交易的那幾疊在哪：`bags`、`bank`（銀行本體）、`bankBag1`…（第 N 個銀行背包）、`mail`（附信件到期的 Unix 秒）、`auctions`（自己的拍賣掛單） | `Syndicator.lua` 存檔時間 |
| `gear` | `auction_gear.analyze()` 對主角色（local.md 的 API 角色 slug）該職業每個專精的結果：角色用 Syndicator，掛單照 `auto` 取本機掃描與拍賣 API 較新的一份。掃描較新時，隨機屬性裝備能從掃描確認哪些後綴仍在架上的就用掃描，其餘改取 API（詞綴分得出來），`listings.label` 寫出各幾種。拍賣 API 只抓一次；抓不到時沿用掃描，`listings.label` 註明詞綴可能已賣掉。每件附 `search`，是拍賣場要搜的原名 | 掛單與角色兩者較新的時間 |

Publisher 逐部分比時間，推來的比 KV 裡舊就保留舊的，所以家裡電腦的舊存檔不會蓋掉公司剛推的。Syndicator 的時間是整個檔案的存檔時間，其他角色的內容是它上次登入時的樣子；回答小號的庫存時一併說明。

### Windows 用 Wrangler 備援

Windows 有 `WOW_FOREVER_OWNER_PUSH_TOKEN` 時走 Publisher。腳本回報 `no OWNER_PUSH_TOKEN`，且 Wrangler 已登入公會的 Cloudflare 帳號並有 Workers KV 讀寫權限時，才用下面的方式直接更新私人快照。Discord 會在下一次既有排程讀取這份資料。

1. 在 repo 根目錄用下面的命令建本機快照並讀遠端。`$localSnapshotPath` 與 `$mergedSnapshotPath` 指向 repo 外、目前使用者可讀寫的暫存檔。把 Wrangler 的讀取結果接到變數或檔案，回報時只列時間、件數和更新的部分。若遠端讀取失敗或現有快照格式不符，停止寫入並回報原因。

   ```powershell
   $env:PYTHONIOENCODING = 'utf-8'
   python .agents/skills/wow-forever/scripts/owner_sync.py push --dry-run --out $localSnapshotPath
   if ($LASTEXITCODE -ne 0) { throw '本機快照建置失敗' }
   $kvTarget = @('--config', 'guild/worker/wrangler.publish.toml', '--binding', 'SNAPSHOTS', '--remote')
   $cloudSnapshotJson = & npx wrangler kv key get owner-snapshot @kvTarget --text
   if ($LASTEXITCODE -ne 0) { throw '雲端快照讀取失敗' }
   ```

2. 用 Node.js 匯入 [`guild/worker/owner.mjs`](../../../../guild/worker/owner.mjs) 的 `validOwnerSnapshot` 與 `mergeOwnerSnapshot`，從管線或暫存檔讀入快照。先驗證兩份快照，再用 `mergeOwnerSnapshot(雲端, 本機)` 取得 `merged` 和 `kept`。沿用 Publisher 的逐項時間比較，保留雲端較新或本機缺少的部分，星號收藏也套用原有的時間規則。若各部分已相同，回報雲端已有資料即可。否則驗證合併結果，確認大小符合 `OWNER_MAX_BYTES` 後用 UTF-8 寫到 `$mergedSnapshotPath`。
3. 讀取、合併和寫入接續執行，避開其他電腦同時推送。用 `--path` 上傳合併檔，沿用 30 天有效期。

   ```powershell
   npx wrangler kv key put owner-snapshot @kvTarget --path $mergedSnapshotPath --ttl 2592000
   if ($LASTEXITCODE -ne 0) { throw '雲端快照寫入失敗' }
   ```

4. 用相同的 `kv key get` 讀回並以 JSON 比對合併結果。遇到 KV 還回傳舊值時，每隔約 10 秒重讀，最多等約兩分鐘。讀回相符才回報已驗證，並列上傳時間、更新項目及沿用的雲端資料時間。若看到另一份更新或等不到預期結果，回報狀態，重新比對前先暫停覆寫。結束後清理這次的快照暫存檔。[Cloudflare KV 讀寫與同步時間](https://developers.cloudflare.com/kv/concepts/how-kv-works/)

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

整點報告每小時改寫指定頻道裡的同一則訊息，不響，凌晨也照常更新。第一則以靜音旗標發出，之後改寫同一則；訊息被刪時再靜音新發一則，建議把它釘選。它列官方快照時間與預計下一份快照、常用品最低單價與件數、指定價、主動 AH 建議（最多 8 列），以及已學配方的製造利潤。行情到了、同一輪走勢還沒到時先等，快照過 15 分鐘仍沒走勢就照發不含建議的版本。KV 寫入後，別處約一分鐘內可能還讀到舊值，所以新快照或走勢寫入時，若讀到的還是舊的，就每分鐘重讀一次，最多五次（`hourlyPending`）。內容沒變不會改寫；存檔同步後會立刻改寫。整點報告不占即時買點的額度。2026-12-03 起取代每天 10:00 的日報。即時買點仍會響，每天最多兩則。

整點報告和每次買點檢查都使用三小時內的台區 PvP 部落官方價階檢查附魔拆解。單件回本率須達 100%，每件預期淨利嚴格大於 1 金，最低一口價嚴格小於 5 金。淨利按材料最低掛價扣 5% 與買價計算，按每件淨利由高到低最多列 10 種，並附該價在售件數。拆解可獨立於角色庫存與七天走勢試算，即時推播和個人買點共用每天兩則的額度。`discord-status` 的 `disenchant.at` 和 `disenchant.matches` 分別記錄上次檢查採用的快照與符合條件的品項數。

指定價提醒由 Publisher 的 `DISCORD_PRICE_WATCH` 設定一項物品。熱情聖契（23203）的上限為 75 金（750000 銅），台區 PvP 部落官方最低一口價到 75 金或更低且有在售件數時符合。它使用三小時內的官方快照，獨立於角色等級、庫存與星號收藏。整點報告會列當前價與上限，觸發時與其他即時買點合併，共用每天兩則額度。持續到價只提醒一次，回漲超過上限或確認缺貨後再到價才重新提醒。

查指定價用 `discord-status` 的 `priceWatch` 核對上次採用的快照、價位、該價件數與狀態。要確認目前看到的行情，可用唯讀的 `discord-hourly-preview`。新增或調整上限後，重新部署 Publisher 才會生效。個人收藏的手動查價依[星號收藏](auction-market.md#auction-star-星號收藏)。

### 主動買賣建議

每小時行情收集另把同一輪的價格與掛量摘要送給 Publisher，供私人 Discord 比對。用 `discord-status` 的 `recommendations.at`、`matches` 與 `top` 確認實際讀到的時間、即時命中數與判讀理由，`discord-hourly-preview` 可唯讀看當輪內容。行情報價與走勢需要屬於同一輪、在三小時內。個人庫存與裝備以 24 小時為限，更新後執行 `owner_sync.py` 同步可交易庫存。

自動找懲戒與防護升級、團本一晚耗材、鍛造路線缺料與可出售的多餘庫存。星號收藏可供個人查價。團本物資預設按奧妮克希亞、防護及一晚用量試算，可在 Publisher 的 `[vars]` 指定 `DISCORD_RAID_PLAN = { preset = "onyxia", role = "tank", at = "2026-12-10T20:00:00+08:00" }`。自選場次時間填在 `at`，`preset` 可填 `onyxia` 或 `hyjal`，`role` 可填 `tank` 或 `damage`。有指定的場次且已滿級，才會在 72 小時內把確認急漲、供給收縮且有缺口的品項列為提早補貨。自動採買建議整批最多使用可用金 15%。

賣出建議加總存檔裡所有部落角色的可交易庫存，扣掉主角色要留的量。每列後面寫出在哪隻角色的哪裡和各處件數，例如「背包 3、第2個銀行背包 1、拍賣掛單 5」；一週內到期的信件附到期日。銀行和信箱是各角色上次打開時的內容。買入仍只看主角色的庫存與金幣。

**已學配方製造利潤。** 行情收集那一輪用完整價階，照 `craft_profit.py` 的算法算配方庫每個配方的淨利，保留淨利 ≥ 1 金、材料買得到且成品有掛單的，連同走勢一起送到 Publisher。整點報告用存檔的 `professions.skills[*].known`（主角色）篩出已學的，最多列 3 項：成品、一口價（件數）、材料、淨利、7 天低～高。掛單 2 件以下或 7 天內 25% 以上時間低於成本的不列，只寫幾項未列。材料以 AH 現價計，不扣手上的庫存。

即時通知仍合併在每天兩則內。同一訊號經過兩輪有效快照確認離開條件後，才會在再次命中時提醒。整點報告區分可處理品項、近期低價試算的分解觀察和適合等待的價格變動。分解收益按材料掛價估算，材料缺成交證據時列觀察。新模式由 `DISCORD_MARKET_ALERTS` 控制。NPC 價差以 Battle.net 物品資料的售價確認，收集程序每輪最多查 24 個低價候選。

從已下載的 `auction-data` 目錄回放，可執行 `node scripts/collect-alert-trends.mjs --data <資料路徑>`。帶 `--hour <官方小時序號>` 可重播指定一輪，純回放只輸出摘要；加 `--depth <價階檔>`（`collect-auctions.py --depth-out` 寫的，或把 Reader 的 `/market-depth.json` 存成檔）會一起算製造利潤。部署順序是 Publisher 後接行情收集 workflow，再查狀態及整點報告預覽。

### 練功補貨

啟用主動買賣建議時，Publisher 從[練功採買清單](leveling-ah.md#懲戒練功藥劑)的 `buy` 與 `watch` 取有缺口的藥劑。主角須達使用等級且庫存須新於 24 小時。力量、敏捷、護甲與食人妖之血沿用練功採買的同類庫存門檻與補貨數量。治療藥水按「救急」類目標計算。

有缺口時，用三小時內的同輪官方價階與走勢判斷。單價須同時低於或等於近期低價基準及中位價的八成，該價須有貨且買得起。主動建議用近七日的日中位價計算低價基準（第 25 百分位）和中位價，至少需要五個有效日及 24 個有效小時。單輪跳價或確認仍在下跌的品項先觀察。即時補貨與其他買點共用每日兩則額度。

問某瓶是否會提醒時，先查 `get_my_ah_brief` 或本機練功採買的 `need`，再用 `discord-hourly-preview` 或 `discord-status` 查 Publisher 的行情與結果。實際投遞依下節核對。

### 判讀通知狀態

在 repo 根目錄執行 `python3 .agents/skills/wow-forever/scripts/owner_sync.py discord-status`。看 `test` 確認是否啟用、`lastCheck` 看上次判斷、`budgetUsed` 看當天已使用或保留的買點額度。日期按台灣時間切換，時間戳是 UTC。若 `result` 為 `stale_or_missing_data`，用 `sources` 比對行情、歷史與庫存的時間。價階與歷史須在三小時內、庫存在 24 小時內，裝備升級另看角色裝備資料是否在 24 小時內。

回答「今天怎麼沒收到」時先做唯讀查詢。若玩家沒指明哪種通知，一併報告整點報告與即時買點。

- **整點報告**。看 `hourly.result`、`hourly.at`（上次改寫，UTC）、`hourly.snapshotAt`（用的官方快照）與 `hourly.messageId`。`waitingSince` 表示那份快照的走勢還沒到。內容沒變時不改寫，`at` 會停在上次有變化的時間。
- **即時買點**。將 `lastCheck` 轉成台灣時間，依下表解讀 `result`，並報 `budgetUsed`。手機 Gemini 可用私人 `get_my_ah_brief` 複查目前機會；投遞與額度要以頻道訊息或相應的站主狀態欄位核對。
- **抓行情時間**。`discord-status` 的 `collection` 是 AuctionClock：`snapshotAt` 上一份快照、`expectedAt` 下一份預計可讀的時間、`alarm` 下一次動作、`attempt` 重試次數、`result`（`waiting`、`dispatched`、`dispatch_failed`、`gave_up`）。見[系統架構](../../../../ARCHITECTURE.md)的行情段。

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
| `discord-hourly-preview` | 唯讀印出此刻的整點報告內容。 |
| `discord-hourly` | 立刻改寫整點報告（內容沒變也改寫）；還沒有那則訊息時靜音新發。舊名 `discord-daily`、`discord-daily-preview` 仍可用。 |

令狀需在 Publisher 的 `[vars]` 設定 `DISCORD_WRIT_ZONE`（繁中地圖名）與 `DISCORD_WRIT_MAX_PER_100_COPPER`（每 100 聲望最多付幾銅），重新部署後生效。兩欄留空時，令狀仍可透過 Gemini 主動查詢。若要停用 Discord 推播，執行 `npx wrangler secret delete DISCORD_WEBHOOK_URL --config guild/worker/wrangler.publish.toml`。

## 隱私

快照只存在 KV 的 `owner-snapshot`，公開路徑沒有任何一段：Reader 的 `/mcp` 不帶金鑰時，工具與輸出和原本相同。私人網址 `…/mcp/<OWNER_MCP_KEY>` 本身就是鑰匙，只貼在 Gemini 的連接器設定，不寫進 repo、頁面或對話紀錄；外流時重設 `OWNER_MCP_KEY`。支援自訂標頭的客戶端改用 `/mcp` 加 `Authorization: Bearer <OWNER_MCP_KEY>`。

`OWNER_PUSH_TOKEN` 存在 Publisher 和站主本機，用於管理私人快照與 Discord 通知。`OWNER_MCP_KEY` 存在 Reader 和 Gemini，提供私人唯讀查詢。macOS 由 `owner_sync.py setup` 產生並存進鑰匙圈（service `wow-forever-owner-sync`，帳號 `push`、`mcp`），`mcp-url` 把私人網址複製到剪貼簿。其他系統設環境變數 `WOW_FOREVER_OWNER_PUSH_TOKEN`、`WOW_FOREVER_OWNER_MCP_KEY`。local.md 只記鑰匙圈位置。
