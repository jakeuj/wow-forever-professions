# 站主存檔上線（私人 MCP）

手機 Gemini 透過 Reader 的 MCP 查詢。公開價格取自官方行情；站主在遊戲寫檔後執行 `owner_sync.py`，私人 MCP 才能比對該份插件存檔與官方資料。來源、有效時間與部署入口見[系統架構](../../../../ARCHITECTURE.md)。

## 推送

1. 在台灣 PvP 部落拍賣場依[取得完整行情](profession-addon-workflow.md#取得完整行情)更新無限副本手冊的價階快照與拍賣小幫手的價格資料。等兩邊都完成後，輸入 `/reload` 或登出，讓下一步讀到本次存檔。
2. 執行 `python3 '<skill-dir>/scripts/owner_sync.py'`。它印出各部分的存檔時間、件數與大小；`--dry-run --out <檔案>` 只建不傳，`--no-gear` 略過裝備分析。
3. 看最後一行：`已上傳` 完成；`Worker 保留了較新的 …` 表示那部分 KV 裡比這次推的新，例如另一台電腦剛推過。

`status` 看 Worker 現在存的時間，`status --delete` 刪掉整份快照；沒刪也會在最後一次推送 30 天後到期。

**這台 Mac 自動推送。** `owner_sync.py autosync install` 裝一個 LaunchAgent，監看各帳號的 `SavedVariables` 資料夾。遊戲 `/reload` 或登出寫檔後，它等 20 秒讓各插件寫完，再執行一次推送，最多一分鐘一次。紀錄寫在 `~/Library/Logs/wow-forever-owner-sync.log`。`autosync status` 看狀態、監看的資料夾與最後幾行紀錄，`autosync uninstall` 移除。第一次推送若跳出鑰匙圈存取提示（`wow-forever-owner-sync`），請按「永遠允許」。Windows 可啟用下方的排程，或用 `owner_sync.py push --fast` 手動同步。

推送內容與各部分時間：

| 部分 | 來源 | 時間 |
| --- | --- | --- |
| `scan` | ForeverAH 或無限副本手冊最近一份完整部落快照（`auctionator_prices.latest_scan_with_source`）。ForeverAH 另帶歷史低價、指定價與分解摘要 | ForeverAH 用 `scan.at`。無限副本手冊使用快照的 `completedAt` 或 `t` |
| `auctionator` | 拍賣小幫手最近一次完整掃描（`last_full_scan`、`load_price_db`）：當天有件數的物品的最低價與件數；`gr:<物品>:<序號>` 照 `Data_Forever/Suffixes.lua` 換成 bonus ID 另外存。件數是當天看過最多，早上賣掉的晚上還在：同一趟有無限副本手冊快照時，刪掉快照沒列的並取快照件數（隨機屬性取兩者較小，詞綴仍可能已賣掉），沒有時 `mode` 註明可能含已賣掉的 | 掃描開始時間 |
| `syndicator` | Syndicator 所有角色：等級（身上裝備連結）、金錢、身上、背包、銀行（`bankTabs` 併入）、信箱。`places` 依物品 ID 列可交易的那幾疊在哪：`bags`、`bank`（銀行本體）、`bankBag1`…（第 N 個銀行背包）、`mail`（附信件到期的 Unix 秒）、`auctions`（自己的拍賣掛單） | `Syndicator.lua` 存檔時間 |
| `gear` | `auction_gear.analyze()` 對主角色（local.md 的 API 角色 slug）該職業每個專精的結果：角色用 Syndicator，掛單照 `auto` 取本機掃描與拍賣 API 較新的一份。掃描較新時，隨機屬性裝備能從掃描確認哪些後綴仍在架上的就用掃描，其餘改取 API（詞綴分得出來），`listings.label` 寫出各幾種。拍賣 API 只抓一次；抓不到時沿用掃描，`listings.label` 註明詞綴可能已賣掉。每件附 `search`，是拍賣場要搜的原名 | 掛單與角色兩者較新的時間 |

Publisher 逐部分比較時間，保留較新的資料。同一角色的裝備分析先比 `characterData.at`，角色存檔相同才比 `listings.at`，避免另一台電腦用新掛價重算時帶回舊等級。舊格式缺少來源時間時沿用 `gear.at`。Syndicator 的時間是整個檔案的存檔時間，其他角色的內容是它上次登入時的樣子，回答小號的庫存時一併說明。

拍賣小幫手存檔缺少或無法讀取時，同步程式會用官方拍賣 API 搭配 Syndicator 重算裝備。若只更新了庫存，`get_gear_upgrades` 在存檔等級高於分析等級時會提示重算，練功快訊也會略過等級不符的裝備評分。用 `owner_sync.py status` 核對「裝備升級」的角色資料時間，再用有最新存檔的電腦執行 `owner_sync.py`。

### Windows 自動同步

在 repo 根目錄使用 `python .agents/skills/wow-forever/scripts/owner_sync.py autosync install`，以目前登入者建立 `WowForeverOwnerSync` 工作排程。用 `autosync status` 檢查狀態和最後同步時間，`autosync uninstall` 停用並移除。每 8 秒看一次關鍵檔案時間，寫完 20 秒再執行，成功或失敗後至少隔一分鐘才再試。紀錄只寫狀態。更新監看腳本後重跑 install。

優先使用已有的 `WOW_FOREVER_OWNER_PUSH_TOKEN`。這台 Windows 另有專用的 `WINDOWS_SYNC_TOKEN`，本機只在使用者設定目錄以 DPAPI 形式保留 `owner-win.xml`。僅可上傳私人摘要和查買點狀態、預覽。完整讀取、刪除存檔、管理整點報告仍需站主權杖。不可將憑證寫入 repo、網址或對話。

`push --fast` 更新掃描、現有庫存摘要和滿級候選，不呼叫角色 API 或逐件抓提示框。完整 `push` 另更新舊版評分及角色 API。60 級評分需要已套信箱修補的插件及 uv 或 Python 的 lupa。先執行 `auction_score60.py check`，再用 `owner_sync.py push --fast --dry-run` 檢查版本和候選數。存檔更新落後時，先查銀行、信箱上次開啟、插件掃描與 /reload 時間。裝備與 AH 的時間各自獨立。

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

2. 用 Node.js 匯入 [`guild/worker/owner.mjs`](../../../../guild/worker/owner.mjs) 的 `validOwnerSnapshot` 與 `mergeOwnerSnapshot`，從管線或暫存檔讀入快照。先驗證兩份快照，再從 `guild/worker/wrangler.publish.toml` 讀取 `vars.DISCORD_PRICE_WATCH`，先與已部署版本核對，再用 `mergeOwnerSnapshot(雲端, 本機, 追蹤陣列)` 取得 `merged` 和 `kept`。沿用 Publisher 的逐項時間比較，保留雲端較新或本機缺少的部分，練等星號收藏也比較時間。滿級坦補的 `favorites` 則依合併後的角色庫存重建。若各部分已相同，回報雲端已有資料即可。否則驗證合併結果，確認大小符合 `OWNER_MAX_BYTES` 後用 UTF-8 寫到 `$mergedSnapshotPath`。
3. 讀取、合併和寫入接續執行，避開其他電腦同時推送。用 `--path` 上傳合併檔，沿用 30 天有效期。

   ```powershell
   npx wrangler kv key put owner-snapshot @kvTarget --path $mergedSnapshotPath --ttl 2592000
   if ($LASTEXITCODE -ne 0) { throw '雲端快照寫入失敗' }
   ```

4. 用相同的 `kv key get` 讀回並以 JSON 比對合併結果。遇到 KV 還回傳舊值時，每隔約 10 秒重讀，最多等約兩分鐘。讀回相符才回報已驗證，並列上傳時間、更新項目及沿用的雲端資料時間。若看到另一份更新或等不到預期結果，回報狀態，重新比對前先暫停覆寫。結束後清理這次的快照暫存檔。[Cloudflare KV 讀寫與同步時間](https://developers.cloudflare.com/kv/concepts/how-kv-works/)

## 私人採購助手

主角色滿級後優先用下列指令，從 repo 根目錄執行。本機直接查 Reader，使用私人唯讀 MCP 憑證，Windows 也可使用已配置的 Muse 或 Grok 本機唯讀連接器。追加 `--json` 看完整欄位。

```sh
python .agents/skills/wow-forever/scripts/buy_advice.py signals
python .agents/skills/wow-forever/scripts/buy_advice.py advice
python .agents/skills/wow-forever/scripts/buy_advice.py bis60 --spec prot
python .agents/skills/wow-forever/scripts/buy_advice.py bis60 --spec holy --sort gold
python .agents/skills/wow-forever/scripts/buy_advice.py prices 18511 18405 279258=2 10280/12754 --json
```

| 需求 | MCP 與判讀 |
|---|---|
| 現在能買什麼 | `get_my_buy_signals` 顯示符合門檻的升級與指定品，`since` 接 ISO 時間。要看 Discord 是否真的有送，用 `discord-buy-status`。 |
| 值得買或等代工 | `get_my_buy_advice` 合併坦補的同件物品，含價格、成本、替代品和評分，單位銅。用 `limit` 可取最多 100 筆。 |
| 重現插件 | `get_gear_upgrades` 加 `mode=bis60`，可選 `spec=prot` 或 `holy`、`slot`、`sort=gold`、`maxCopper`。每個部位選最大提升或每金提升。 |
| 批次比價 | `get_item_prices` 的 `shopping`、`check_buy_list` 的 `shopping`。數量按實際價階買足。精確詞綴用前者的 items 內物件 `query` 加 `bonus`。已知整批工錢才傳 `feeCopper`。 |

- 先報 `at`（每項行情）、`inventoryAt`（庫存）、`historyAt`（官方統計），轉台灣時間。官方有貨小時才算七天統計。歷史低價是 `historyFrom` 起記錄過的最低一口掛價，附 `recordDate`。本機掃描可以比歷史新。詞綴分開累積，無紀錄不借底名最低價。
- `craft.subtotal` 是可計算的備料費，`afterStock` 扣主角現有材料，`total`、`payable` 才含已知工錢。核對 `missing`、`stationUnknown`、`estimated` 和 `materials` 後才下結論。未知配方不等於無法製造。
- 依本機 Forever Leveling BiS 的 Tooltip 判斷身上、背包、銀行、信箱的最佳持有裝，排除唯一重複。分數與每金提升之外，列出 `cheaper` 及 `better` 的價差。防護查 `actual` 實穿和 `bestOwned` 最佳持有的防禦估計，包含套裝和可辨識附魔。面板實測優先，兩個基準分開，勿將上次截圖當現況。資料不齊時標示。
- 取不到私人 MCP 時用本機完整存檔和 [AH 推薦](auction-market.md#ah-推薦)交叉查價。若索引落後或插件更新，重驗 60 級修補並重新同步。禁止把角色名、金幣或私人庫存貼到公開網站。

## MCP 回傳

取得私人唯讀授權後，原有工具會多回傳來源欄位，並提供以下私人工具。

- **價格**（`get_item_prices`、`check_buy_list`、`check_price_alerts`、`get_item_trend` 的即時價階）：逐項用三小時內最新、且讀得到這項的來源。無限副本手冊和拍賣小幫手相隔 30 分鐘內算同一次造訪，先用手冊的價階，手冊沒讀到的才用拍賣小幫手。每項附 `source`（`api`／`scan`／`auctionator`）；`sources`（`check_price_alerts` 是 `sourcesTaipei`）列出所有來源的時間，超過三小時的標 `used: false`。`depthUnknown: true` 表示只有最低價與總件數，買滿試算按最低價估。拍賣小幫手掃到的隨機屬性裝備，在 `randomSuffixes` 依 bonus ID 列最低價，詞綴可能已賣掉。
- **等級**（`get_character_professions` 查站主自己的角色）：取 API 與 Syndicator 較高的等級，`levelSources` 列兩邊等級與時間。專業點數只有 API 有。
- **`get_my_inventory`**：Syndicator 的身上、背包、銀行、信箱，依 `character`、`item` 篩選；兩個都不給時只列件數。
- **`get_gear_upgrades` 未指定 mode 時** 回傳推送時算好的裝備升級。60 級聖騎士同步防護 `prot` 和神聖 `holy`，未滿級時同步懲戒 `ret` 和防護。神聖採單手配盾或副手，兩套各自取身上、包包、銀行和信箱內的最佳持有裝。這是單件比較，實穿裝查 `get_my_inventory`。依各專精的 `weightsSource` 核對[評分來源與特效](class-gear-stats.md#forever-leveling-bis-等級評分)。官方 API 比計算用的掛單新時，每項附 `apiNow`（目前官方最低價與件數，`listed: false` 是已下架）。更新價格不會重算裝備分數。隨機屬性裝備的 API 價階不分詞綴，`apiNow` 為 null，以計算時的掛單為準。

- **`get_my_ah_brief`**：主角色採買。滿級坦補用 `category: "星號"` 查尚缺的指定品項、用途、數量與單價上限，`favorites.source` 為 `price-watch` 時以庫存時間為準。遊戲內 Auction Star 仍保留原清單。練等可依用途、令狀地區與今天已交的令狀 ID 篩選，預設回傳最多五筆採買與限價。同步另存 Auction Star 收藏、角色專業（含副專業的已學配方）、已完成任務，各自保留來源時間。未同步收藏時 `favoritesAt` 為 null，已掃過的空清單回傳時間和零筆。詳見[練功採買](leveling-ah.md)。

回答時照工具給的 `source` 與時間寫出用了哪份資料。

問「手機為什麼還是昨天的」時，先確認當次可用的工具。私人 `get_my_ah_brief` 回傳 `sources` 與 `inventoryAt`、`gearAt`、`favoritesAt`、`professionsAt`、`questsAt`，只列問題涉及的來源並轉成台灣時間。庫存落後時確認該角色開過銀行或信箱，再寫檔、推送；星號落後時先開 AH；專業與任務看角色 API 的更新時間。只有公開工具時可查行情或開[手機指南](https://jakeuj.com/wow-forever-professions/mobile/)。

問「會通知我嗎」時，先查 `get_my_buy_signals`。另查固定物品到價用 `check_price_alerts`，個人採買用 `get_my_ah_brief`。這兩個工具在呼叫時回報結果。站主自己的 Discord 買點另由 Publisher 自動檢查。手機 App 與背景通知的驗證情形見[維護與驗證紀錄](../../../../ARCHITECTURE.md#維護與驗證紀錄)。

## Discord 買點通知

獨立買點由 `DISCORD_BUY_SIGNALS = true` 控制。私人存檔、官方統計更新及排程都會重查，與整點共用原私人 Webhook。只推有提升的坦補裝備和仍缺的指定品。手動上限優先，其餘採七天有貨價格 P25，至少 3 個有貨日和 12 個有貨小時。降防照發並附警告。角色資料滿 24 小時、行情滿 3 小時或詞綴無法確認時暫停對應通知。雙專精合併，同價去重，降價或確認斷貨後重新上架可再發。無法確認 Discord 是否收到時避免自動重送。

`DISCORD_HOURLY_ONLY = true` 維持舊版推播關閉。整點報告保留一則，每小時靜音改寫，凌晨也照常更新。初次建立或原訊息被刪除時會靜音發出一則。報告列官方快照時間與預計下一份快照、常用品最低單價與件數、指定價、主動 AH 建議（最多 8 列），以及已學配方的製造利潤。行情到了、同一輪走勢還沒到時先等，快照過 15 分鐘仍沒走勢就照發不含建議的版本。KV 寫入後若還讀到舊值，每分鐘重讀一次，最多五次（`hourlyPending`）。只有內容有變時才改寫，存檔同步後也會檢查是否需要更新。

整點報告使用三小時內的台區 PvP 部落官方價階檢查附魔拆解。單件回本率須達 100%，每件預期淨利嚴格大於 1 金，最低一口價嚴格小於 5 金。淨利按材料最低掛價扣 5% 與買價計算，按每件淨利由高到低最多列 10 種，並附該價在售件數。拆解可獨立於角色庫存與七天走勢試算。

Publisher 的 [`DISCORD_PRICE_WATCH`](../../../../guild/worker/wrangler.publish.toml) 是指定價來源。追蹤陣列同時供整點報告與 60 級坦補的私人關注清單使用。練等時沿用遊戲內星號。更新追蹤項目後先部署 Publisher，再推送快照，核對私人 MCP 的星號與整點預覽。只改雲端關注清單時，保留遊戲存檔原樣。

- 核對防護、神聖兩套的最佳持有裝與已交任務，刪除過渡裝、已買成品及用完的整組代工材料。考慮[第二名](class-gear-stats.md#花大錢前先比第二名)與套裝效果。兩套共用的裝備只追一次。上限以設定檔為準。
- 滿級同步時用主角身上、包包、銀行、信箱扣除已持有數量。蠻皮護甲片先追握石護手一片，`applyTo` 指定目標裝備，`enchant` 指定完成效果。已貼或不再持有目標裝備時就停止提醒。胸腿換好後再評估。分身材料另查庫存。
- 整點報告用三小時內的台區 PvP 部落官方價階，含上限且有貨時標為「已到價」。舊遊戲掃描也依目前追蹤項目與上限過濾。`DISCORD_HOURLY_EXCLUDE_IDS` 可額外排除不想在自動建議或舊掃描看到的物品。

代工材料加上 `quantity`（需求量），整點報告按單價由低到高加總限價內掛單，最多取需求量，列出可買件數與小計。「已到價」也可能只夠買一部分。例如顯示 3/5，表示上限內還差 2 個。追蹤列不會自動截斷，整則報告上限 2000 字，增加品項前先估算長度。行情過期或價階不明時只列需求量與狀態。

查指定價用唯讀的 `discord-hourly-preview` 核對快照、價位、該價件數與狀態。增刪追蹤品項或調整上限後，重新部署 Publisher 才會生效。個人收藏的手動查價依[星號收藏](auction-market.md#auction-star-星號收藏)。

### 主動買賣建議

每小時行情收集另把同一輪的價格與掛量摘要送給 Publisher，供私人 Discord 比對。用 `discord-hourly-preview` 可唯讀查看當輪內容。行情報價與走勢需要屬於同一輪、在三小時內。個人庫存與裝備以 24 小時為限，更新後執行 `owner_sync.py` 同步可交易庫存。

練等時找懲戒與防護升級。滿級坦補改看指定價裝備，常用品列極效治療藥水、極效法力藥水與強效防禦藥劑。另列團本一晚耗材、鍛造路線缺料與可出售的多餘庫存。團本物資預設按奧妮克希亞、防護及一晚用量試算，可在 Publisher 的 `[vars]` 指定 `DISCORD_RAID_PLAN = { preset = "onyxia", role = "tank", at = "2026-12-10T20:00:00+08:00" }`。自選場次時間填在 `at`，`preset` 可填 `onyxia` 或 `hyjal`，`role` 可填 `tank` 或 `damage`。有指定的場次且已滿級，才會在 72 小時內把確認急漲、供給收縮且有缺口的品項列為提早補貨。自動採買建議整批最多使用可用金 15%。

賣出建議加總存檔裡所有部落角色的可交易庫存，扣掉主角色要留的量。每列後面寫出在哪隻角色的哪裡和各處件數，例如「背包 3、第2個銀行背包 1、拍賣掛單 5」；一週內到期的信件附到期日。銀行和信箱是各角色上次打開時的內容。買入仍只看主角色的庫存與金幣。

**已學配方製造利潤。** 行情收集那一輪用完整價階，照 `craft_profit.py` 的算法算配方庫每個配方的淨利，保留淨利 ≥ 1 金、材料買得到且成品有掛單的，連同走勢一起送到 Publisher。整點報告用存檔的 `professions.skills[*].known`（主角色）篩出已學的，最多列 3 項：成品、一口價（件數）、材料、淨利、7 天低～高。掛單 2 件以下或 7 天內 25% 以上時間低於成本的不列，只寫幾項未列。材料以 AH 現價計，不扣手上的庫存。

整點報告區分可處理品項、近期低價試算的分解觀察和適合等待的價格變動。分解收益按材料掛價估算，材料缺成交證據時列觀察。主動建議由 `DISCORD_MARKET_ALERTS` 控制。NPC 價差以 Battle.net 物品資料的售價確認，收集程序每輪最多查 24 個低價候選。

從已下載的 `auction-data` 目錄回放，可執行 `node scripts/collect-alert-trends.mjs --data <資料路徑>`。帶 `--hour <官方小時序號>` 可重播指定一輪，純回放只輸出摘要；加 `--depth <價階檔>`（`collect-auctions.py --depth-out` 寫的，或把 Reader 的 `/market-depth.json` 存成檔）會一起算製造利潤。部署順序是 Publisher 後接行情收集 workflow，再查狀態及整點報告預覽。

### 練功補貨

練等期間啟用主動買賣建議時，Publisher 從[練功採買清單](leveling-ah.md#懲戒練功藥劑)的 `buy` 與 `watch` 取有缺口的藥劑。主角須達使用等級且庫存須新於 24 小時。力量、敏捷、護甲與食人妖之血沿用練功採買的同類庫存門檻與補貨數量。治療藥水按「救急」類目標計算。

有缺口時，用三小時內的同輪官方價階與走勢判斷。單價須同時低於或等於近期低價基準及中位價的八成，該價須有貨且買得起。主動建議用近七日的日中位價計算低價基準（第 25 百分位）和中位價，至少需要五個有效日及 24 個有效小時。單輪跳價或確認仍在下跌的品項先觀察。

問某瓶是否值得補貨時，先查 `get_my_ah_brief` 或本機練功採買的 `need`，再用 `discord-hourly-preview` 查整點報告會怎麼列。

### 判讀通知狀態

在 repo 根目錄執行 `python3 .agents/skills/wow-forever/scripts/owner_sync.py discord-status`。`hourlyOnly: true` 僅描述舊流程，舊的 `lastCheck`、`priceWatch` 和 `budgetUsed` 屬於先前即時買點的紀錄。

- **整點報告**。看 `hourly.result`、`hourly.at`（上次改寫，UTC）、`hourly.snapshotAt`（用的官方快照）與 `hourly.messageId`。`waitingSince` 表示那份快照的走勢還沒到。內容沒變時不改寫，`at` 會停在上次有變化的時間。Discord 顯示的訊息日期是首次發送日，是否更新看內文的「官方快照」時間。本機沒有推播憑證時，請玩家貼訊息標頭來核對。
- **抓行情時間**。`discord-status` 的 `collection` 是 AuctionClock：`snapshotAt` 上一份快照、`expectedAt` 下一份預計可讀的時間、`alarm` 下一次動作、`attempt` 重試次數、`result`（`waiting`、`dispatched`、`dispatch_failed`、`gave_up`）。見[系統架構](../../../../ARCHITECTURE.md)的行情段。
- **電腦缺推送憑證**。`discord-status` 需要推送憑證。只有 Wrangler 登入時，先用 `npx wrangler deployments status --config guild/worker/wrangler.publish.toml` 確認新版本占 100%。這只證明設定已上線，訊息是否改寫要另外看 Discord 或 Worker 紀錄，回報時分開寫。

初次串接時，在 Discord 指定頻道建立 Webhook，在 repo 根目錄執行 `npx wrangler secret put DISCORD_WEBHOOK_URL --config guild/worker/wrangler.publish.toml`，於提示貼上網址。部署 Publisher 後，以站主的推送憑證執行下列指令。

| `owner_sync.py` 子命令 | 作用 |
| --- | --- |
| `discord-buy-status` | 看 enabled、checked、result 和 lastSent。sent 表示 Discord 已收件，無法由此得知手機是否響鈴。 |
| `discord-buy-preview` | 只預覽目前達標品項，不發訊息，包含已通知過的品項。 |
| `discord-hourly-preview` | 唯讀印出此刻的整點報告內容。 |
| `discord-hourly` | 立刻改寫整點報告（內容沒變也改寫）；還沒有那則訊息時靜音新發。舊名 `discord-daily`、`discord-daily-preview` 仍可用。 |

只更新整點報告時，舊指令 `discord-test`、`discord-confirm-test` 和 `discord-check` 只回傳狀態。只停買點請將 `DISCORD_BUY_SIGNALS` 設為 false 再部署 Publisher。移除 Webhook 會連同整點報告一起停用。

## Muse 唯讀連接器

在 Muse 建立自訂連接器，網址填 `https://dawnblade-guild-data.jakeuj.workers.dev/mcp`，使用 Streamable HTTP。只在 Muse 的安全憑證表單輸入 Reader 專屬的 `MUSE_MCP_KEY`，每次請求帶 `Authorization: Bearer <金鑰>`。不要把值貼進網址、對話或程式碼。這把金鑰不能管理存檔或 Discord。

`tools/list` 應列出五個公開工具與 `get_my_inventory`、`get_gear_upgrades`、`get_my_ah_brief`、`get_my_buy_advice`、`get_my_buy_signals`。若只看到五個工具，檢查連接器是否有送出 Bearer 標頭。Muse 與 Grok 只開放 `guild/worker/mcp.mjs` 的 `connectorNames` 清單，新增工具時另行評估。

要單獨撤銷 Muse，在 repo 根目錄執行 `npx wrangler secret delete MUSE_MCP_KEY --config guild/worker/wrangler.toml`。完成後確認舊金鑰只能列出公開工具，保留 Gemini 的 `OWNER_MCP_KEY`。

## Grok 唯讀連接器

在 [Grok 連接器](https://grok.com/connectors) 新增自訂 MCP，伺服器網址為 `https://dawnblade-guild-data.jakeuj.workers.dev/mcp`。用 Grok 專屬的 `GROK_MCP_KEY`。若選用 Bearer Token 驗證，只填金鑰。若使用自訂標頭，名稱填 `Authorization`，值填 `Bearer <金鑰>`。金鑰只填入連接器的憑證欄位，勿放進網址或對話。

用 `tools/list` 確認與 Muse 相同的十個唯讀工具。要單獨撤銷 Grok，在 repo 根目錄執行 `npx wrangler secret delete GROK_MCP_KEY --config guild/worker/wrangler.toml`。確認 Grok 舊金鑰只能看到五個公開工具，Muse 與 Gemini 的授權各自保留。

## 隱私

快照只存在 KV 的 `owner-snapshot`，公開路徑沒有任何一段：Reader 的 `/mcp` 不帶金鑰時，工具與輸出和原本相同。私人網址 `…/mcp/<OWNER_MCP_KEY>` 本身就是鑰匙，只貼在 Gemini 的連接器設定，不寫進 repo、頁面或對話紀錄；外流時重設 `OWNER_MCP_KEY`。支援自訂標頭的客戶端改用 `/mcp` 加 `Authorization: Bearer <OWNER_MCP_KEY>`。

`OWNER_PUSH_TOKEN` 存在 Publisher 和站主本機，用於管理私人快照與 Discord 通知。`OWNER_MCP_KEY` 存在 Reader 和 Gemini，提供私人唯讀查詢。macOS 由 `owner_sync.py setup` 產生並存進鑰匙圈（service `wow-forever-owner-sync`，帳號 `push`、`mcp`），`mcp-url` 把私人網址複製到剪貼簿。其他系統設環境變數 `WOW_FOREVER_OWNER_PUSH_TOKEN`、`WOW_FOREVER_OWNER_MCP_KEY`。local.md 只記鑰匙圈位置。
