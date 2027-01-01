# 黎明之劍公會｜魔獸世界：永恆

[玩家工具](https://jakeuj.com/wow-forever-professions/) · [最新消息](https://jakeuj.com/wow-forever-professions/news/) · [公會介紹](https://jakeuj.com/wow-forever-professions/guild/) · [專業與傳承分配規劃](https://jakeuj.com/wow-forever-professions/professions/) · [製造升級總覽](https://jakeuj.com/wow-forever-professions/crafting-leveling/) · [部落拍賣行情](https://jakeuj.com/wow-forever-professions/market/)

《黎明之劍》是《魔獸世界：永恆》亞服 PvP 部落公會，歡迎新手、回鍋與老手。首頁提供行情、製造練等、軍械庫與團本備戰等玩家工具，另可查閱[防騎坦克巨集](https://jakeuj.com/wow-forever-professions/paladin-tank/)。

## 維護地圖

手機查價、看裝備與找攻略可從[手機查價與攻略](https://jakeuj.com/wow-forever-professions/mobile/)開始。[系統架構與優化建議](ARCHITECTURE.md)整理 Battle.net、插件存檔、GitHub、Cloudflare、MCP 與各個 AI 客戶端的資料來源、時效及維護入口。

站主的私人 Discord 保留一則每小時靜音更新的 AH 整點報告，列出官方快照時間、常用品掛價、主動買賣建議（每項寫在哪隻角色的哪裡）與已學配方淨利 ≥ 1 金的成品。坦補有升級或指定品到價時另送私人買點，價格不變不重發。[遊戲外採購助手](.agents/skills/wow-forever/references/owner-sync.md#私人採購助手)支援手機 MCP、本機指令與 Windows 自動同步。串接和查更新結果見 [Discord 整點報告](.agents/skills/wow-forever/references/owner-sync.md#discord-買點通知)。

網站使用靜態 HTML、CSS 和 ES modules，由 GitHub Pages 直接發布。各功能的程式與樣式放在自己的目錄，共用版面、導覽與控制項定義於 `style.css`。

| 功能 | 維護入口 |
| --- | --- |
| 玩家工具首頁 | `index.html` 提供工具入口、最新消息和部落拍賣急漲摘要。`guild/legacy-links.mjs` 處理舊首頁錨點。 |
| 最新消息 | `news/editorial.mjs` 維護官網公告和熱修，台灣維護從 `news-data` 分支讀取。 |
| 公會介紹 | `guild/index.html` 維護招募文案、公告與公開聯絡人，複製互動在 `guild/home.mjs`。 |
| 公會資料 | `guild/overview.mjs` 顯示概況，`professions/artisans/` 提供配方搜尋。`scripts/collect_guild.py` 建立快照，`guild/worker/` 發布與讀取。`guild/worker/mcp.mjs` 是 MCP 端點（伺服器名稱 `dawnblade-wow-forever`，顯示名稱「黎明之劍」），`owner.mjs` 收發站主的私人存檔。 |
| 軍械庫與練等匯入 | `guild/worker/armory.mjs` 讀角色資料，`players/players.mjs` 提供匯入操作，`crafting-leveling/state.mjs` 管理練等計畫。端點規則見 [Battle.net API（永恆）](.agents/skills/wow-forever/references/battlenet-api.md#角色與公會)。 |
| 專業與傳承 | `professions/` 內的 `data.mjs` 定義方案、配對及點數規則，`planner.mjs` 控制切換與分享，`milestones.mjs` 讀寫進度。 |
| 六項製造升級 | `crafting-leveling/planner.mjs` 控制網頁試算，`auto-search.mjs` 搜尋自動路線。Python 建置入口為 `scripts/build-crafting-leveling.py`，各模組和產物見[練等來源與產物](#練等來源與產物)。 |
| 行情與採購 | `market/model.mjs` 合併官方與掃描快照、計算漲跌及排序，`market/market.js` 處理載入與頁面互動。批量採購、分解價差與急漲使用各自的頁面入口。購物清單由 `endgame/ah-copy.js` 匯整。跨陣營價差由 `scripts/collect-cross-faction.py` 收集官方快照，`cross-faction/cross-faction.mjs` 顯示排名。木箱貢獻頁的木箱與填法在 `waylaid/data.mjs`，`waylaid/optimizer.mjs` 依價位算最便宜的組合，用 `node --test scripts/waylaid.test.mjs` 驗證。近期急漲由 `market/risers.mjs` 和技能查詢共用。行情規則可用 `node --test scripts/market*.test.mjs` 驗證。 |
| 團本攻略與備戰 | `raid/index.html` 是攻略與附魔清單，`raid/model.mjs` 定義首晚物資預設，`raid/raid.mjs` 負責編輯、分享與估價。查證依[團本開荒與備戰](.agents/skills/wow-forever/references/raid-preparation.md)。 |
| 聖騎士防護與神聖 BiS | [攻略頁](guides/paladin/bis/index.html)依 Forever Leveling BiS 團本 T1 維護裝備、首領和取得步驟。兩系各 17 件。[改版對照](guides/paladin/bis/index.html#changes)的 `data-set-total` 和[團本前整套](guides/paladin/bis/index.html#preraid-sets)的 `#preraid-gear` 供 `bis_engine.py check` 核對四套總分與裝備，`#preraid-gear` 的來源小字、[可代工裝備](guides/paladin/bis/index.html#preraid-craft)與[魂鑄四階段](guides/paladin/bis/index.html#soulforge)手動維護。`data-pre` 標記[不必親自打 T1 的 6 件](guides/paladin/bis/?pre=1#gear)。[防騎缺魔](guides/paladin/bis/index.html#mana)的估算表與配點手動維護，算法在[技能](.agents/skills/wow-forever/references/class-gear-stats.md#防騎缺魔)。[聖契與代工](guides/paladin/bis/index.html#paladin-librams)列用途與工作台。`bis.js` 依物品 ID 保存進度，[補裝表](guides/paladin/bis/index.html#tier-crafting)的 `data-raid-id` 對應團本版，[過渡裝表](guides/paladin/bis/index.html#budget)列拍賣場可買的品項與 58、60 級評分，[真幣兌換表](guides/paladin/bis/index.html#coin-shop)列兌換品的 60 級分數與替代品，[防騎 440 試算](guides/paladin/bis/index.html#defense)用面板和換下的點數計入亡骨 2 件效果，並列耐力、血量與護甲增減，與 T1 勾選分開。[苟馬克鍛造試算](guides/paladin/bis/index.html#gormak)用表內數值合計防禦、點數和材料，附魔與套裝填淨差，依[六張設計圖](.agents/skills/wow-forever/references/endgame-crafting.md#苟馬克的鍛造設計圖)核對。[附魔順序](guides/paladin/bis/index.html#enchants)分防護、神聖與頭腿秘藥列 60 級分數與材料，`data-enchant` 供 `bis_engine.py check` 核對。核對[第一階段配裝](.agents/skills/wow-forever/references/class-gear-stats.md#聖騎士坦補第一階段配裝)與 [T1 製造限制](.agents/skills/wow-forever/references/endgame-crafting.md#t1-製造限制與取得方式)。 [傳承點數](guides/paladin/bis/index.html#legacy)依[技能的天賦表](.agents/skills/wow-forever/references/professions-and-legacy.md#傳承天賦表)手動維護。 |
| 聖騎士 60 級單刷 | [單刷頁](guides/paladin/solo/index.html)手動維護路線、收益與有日期的生命精華價格。查證與換算依[聖騎士 60 級單刷](.agents/skills/wow-forever/references/paladin-solo-farming.md)。 |
| 鍛造武器大師 | [武器大師比較](professions/weaponsmithing/index.html#weaponsmithing)收錄專屬與共通武器、聖騎三系選擇和貢獻點圖紙。在 `professions/weaponsmithing/index.html` 維護[武器成本](professions/weaponsmithing/index.html#weapon-costs)與[大師圖紙價格](professions/weaponsmithing/index.html#weapon-plan-prices)的靜態資料，`endgame/weapon-costs.mjs` 讀台區 PvP 部落價階更新掛單。查證依[武器大師與聖騎選擇](.agents/skills/wow-forever/references/endgame-crafting.md#武器大師與聖騎選擇)。 |
| 防騎坦克巨集 | `paladin-tank/index.html` 是巨集與仇恨插件的內容來源，`paladin-tank.js` 只處理複製按鈕。技能名稱與實測狀態同步 [職業巨集與仇恨顯示](.agents/skills/wow-forever/references/class-macros-and-threat.md)。 |

新增工具時沿用目錄下的 `index.html` 和站內相對連結。分享網址、錨點與瀏覽器儲存鍵都屬於既有介面，變更時先驗證舊資料與連結。

## 採買、軍械庫與團本工具

[裝備歷史行情與代工試算表](market/gear/)提供聖騎士防護、神聖與魂鑄前置的掛價、走勢和代工比較。`market/gear/model.mjs` 維護品項，依 `auction-data` 的逐時快照計算近期低價，搭配 `market/quotes.mjs` 的價階與 `crafting-leveling/auto-recipes.json` 的配方及商人報價。`?item=22383` 選取物品，`?items=22383.18510` 限定公開品項，`?item=279262` 開長青盾牌試算。`?spec=craft` 只列製造裝。備料費含一座營地工作台，成品對應的工作台 ID 記在 `gear` 最後一欄，查證依[營地工作台](.agents/skills/wow-forever/references/market-recipe-value.md#營地工作台)。進度及試算值依物品 ID 留在瀏覽器，測試用 `node --test scripts/market-gear.test.mjs`。

[懲戒聖騎練功採買](guides/paladin/supplies/)依 40～60 級、用途與交付地圖列出當前價階、近七天低點及實際可買數量。網站採用瀏覽器收藏。私人 MCP 的 `get_my_ah_brief` 另計主角色星號、庫存、已學圖紙、已交任務與裝備。見[技能查詢與資料維護](.agents/skills/wow-forever/references/leveling-ah.md)。

練等裝備的使用淨成本按 AH 一口價減去商人回收價。網站、本機與手機查詢共用 `market/data.json` 的 `vendorSellCopper`（單位為銅）。重建目錄時依當前永恆物品表及已核對的官方或永恆提示框補價，`vendorSellBuild` 記錄回收價採用的客戶端版本。

懲戒練等也會坦或補副本時，可用[聖騎三系共用裝備](guides/paladin/#shared-gear)比對肩甲、護手與雙手武器的詞綴，決定哪些值得買、哪些留現有裝備就夠。

- 行情頁的批量估價、六項製造的互動試算、配方利潤和團本採買共用 `market-depth.json`。現有拍賣排程把同一輪台區 PvP 部落 113 號價階送到公會 Publisher，Reader 自 KV 提供三小時內的快照。維護端也可在完整站主掃描後跑 `python scripts/build-crafting-leveling.py --root <遊戲目錄> --scan-depth-out market/scan-depth.json`，提供三小時內的同市場備援。
- 路線資料以 `python scripts/build-crafting-leveling.py --addon-zip <DungeonsForever ZIP>` 重建。現有繁中候選路線來自 [DungeonsForever 2.1.118](https://www.curseforge.com/wow/addons/dungeonsforever/files/9696731) 與 repo 的已核對路線修訂。SHA 或版本以發佈包為準，更新後重新驗證六項製造與中途起算。
- 自動選路預設 90% 達標機率，每次試算重新抓取可用價階，依庫存與學習條件搜尋。要更新完整自動配方庫，在上面的 ZIP 指令加上 `--auto-professions alchemy blacksmithing enchanting engineering leatherworking tailoring`。角色等級用於核對配方和升階條件，留空時仍可使用已學配方及已具備的技能階級。
- 配方目錄由公會排程以 `recipes` 模式收集官方六項製造配方，免登入訪客可瀏覽；官方目錄暫時失效時頁面提供已核對的練等配方。收藏、角色分工、勾選和已學配方存在瀏覽器。
- 配方目錄依 ID 收錄，名稱依繁中配方名、繁中成品名和英文配方名補足。練等建置使用已核對的官方材料與固定產量，產量區間另外顯示。重新核對後可用 `python scripts/build-crafting-leveling.py --battle-net-audit <本機核對報告>` 更新建置資料，再重建練等配方庫。
- 軍械庫可匯入角色的已學配方、目前技能和技能上限，練等計畫按角色與專業保存在瀏覽器。更換自動選路配方庫後，將 Reader 的 `recipes.json` 存在本機，再執行 `python scripts/build-crafting-leveling.py --battle-net-catalog <本機快照路徑>` 重建配方 ID 對照。
- 正式發布順序為 Publisher、Reader、資料排程、Pages。Publisher 沿用 `PUBLISH_TOKEN`。每小時拍賣排程使用現有 GitHub Secrets 向 Battle.net 取得應用程式 token，透過有認證的 Publisher 放進私人 KV，三小時後到期。Reader 只在伺服器端使用 token，也可選擇設定 `BLIZZARD_CLIENT_ID` 和 `BLIZZARD_CLIENT_SECRET` 直接授權。執行 `guild-collect.yml` 的 `refresh` 初始化撤下清單及配方，執行 `auction-collect.yml` 取得新價階。於正式 Pages 開放入口前驗證 Workers 的 `/market-depth.json`、`/recipes.json` 與角色查詢。

### 近期急漲

[近期急漲](market/risers/)比較亞服 PvP 部落最新與前一天同時段的官方掛單。材料與消耗品採最便宜 20 件均價，單件掛單採最低一口價，單輪跳價另有清單。頁面沿用現有的 `auctions.json` 與 `hourly/*.jsonl`，接近區塊時才載入小時資料。口徑與命令見[技能的近期急漲](.agents/skills/wow-forever/references/auction-market.md#近期急漲)。

### 分解價差排行

[分解價差排行](market/disenchant/) 以同一份部落價階估算材料價值，預設按拍賣出售扣 5%，也可切換材料自用。材料單價取最低一口價與近七天部落每小時最低價中位數的較低者，避免單張高價掛單撐高估值；中位數由 `auction-data` 分支的 `auctions.json` 計算，該材料近七天有掛單的小時數不到 24 時按現價估；讀不到該檔時全部按現價估，並在狀態列註明。每種分解結果的機率依該組 Auctionator 權重總和換算，單件回本率計入打平或超過最低一口價的結果。點「拆解明細」可看各種材料、數量、機率與損益。預設依每件期望價差排序並顯示正價差，可同時篩選裝備品質、一口價上限、最低回本率與最低期望價差。回本率門檻以表格顯示的小數一位為準。件數只取最低一口價的在售量，缺少材料價時略過該裝備。

更新目錄時，使用同一永恆 build 的繁中 `Item.csv`、`ItemSparse.csv`（可用行情建置的 Wago 快取）、[阿莫比物品目錄](https://wowamobi.com/api/market/items)的 JSON 及安裝的 Auctionator 目錄。本版採用 build `1.60.1.71139`、Auctionator 357。客戶端資料優先，阿莫比補齊伺服器下發的裝備。各材料的機率、數量與精華換價規則取自插件永恆版載入的 Classic 分解模組。

```sh
python3 scripts/build-disenchant-catalog.py --tables <客戶端CSV目錄> --amobi <阿莫比JSON> --addon <Auctionator目錄>
node --test scripts/disenchant.test.mjs
```

## 最新消息與首頁摘要

- 精選公告及熱修維護於 `news/editorial.mjs`，使用原文發布時間和官方網址。同一篇熱修更新時直接修改原項目。
- `Refresh Taiwan maintenance notices` 每六小時從台灣官方論壇查詢並核對永恆維護公告。首次成功執行時會建立 `news-data` 分支。論壇請求失敗會保留已發布的清單。
- `Collect Horde auction prices` 產出 `auction-data` 分支的 `home-risers.json`，使用完整急漲工具的可堆疊物品排名。首頁依官方快照時間判斷三小時效期。

## 公會招募

公會介紹頁以工坊招生橫幅與劍徽呈現「篝火旁還有位置」，主入口是 Discord，也提供巴哈招生文及遊戲內聯絡方式。公開聯絡人與開場訊息以 `guild/index.html` 為準。角色名稱、已公開的 BattleTag 與開場訊息可分別複製。停用 JavaScript 時仍可閱讀和選取文字。 [巴哈招生文](https://forum.gamer.com.tw/C.php?bsn=5219&snA=681451)

## 公會概況與工匠名冊

[公會概況](https://jakeuj.com/wow-forever-professions/guild/#overview) 統計永恆台區全公會的角色、職業與等級。[公會工匠名冊](https://jakeuj.com/wow-forever-professions/professions/artisans/) 以配方 ID 關聯角色已學的六項製造配方，用繁中或原文搜尋。[資料使用與撤下](https://jakeuj.com/wow-forever-professions/guild/data-policy/) 說明公開欄位、資料來源與聯絡方式。

首頁公會區的「查公會工匠」直達名冊。名冊網址可帶 `profession`（專業 ID）與 `q`（配方關鍵字），例如 [查會附魔灼熱武器的工匠](https://jakeuj.com/wow-forever-professions/professions/artisans/?profession=333&q=%E7%81%BC%E7%86%B1)。選擇專業或確認關鍵字後，可複製網址分享。

`.github/workflows/guild-collect.yml` 每天台灣時間約 07:20 更新，也可手動執行 `refresh`。它復用 `BLIZZARD_CLIENT_ID` 和 `BLIZZARD_CLIENT_SECRET`，透過 `DAWNBLADE_PUBLISH_URL` repository variable 及 `DAWNBLADE_PUBLISH_TOKEN` secret 發布至公會的 Workers KV。公開 Reader 和需要憑證的 Publisher 共用該 namespace。Publisher 的 Cloudflare secret 為 `PUBLISH_TOKEN`，與 GitHub Actions 的值相同。兩支 Worker 的設定分別在 `guild/worker/wrangler.toml` 和 `guild/worker/wrangler.publish.toml`，變更後各自用 `wrangler deploy --config` 發布。

Publisher 的 cron trigger 在缺少目標快照時啟動拍賣收集（見 `guild/worker/dispatch.mjs`），需要 Cloudflare secret `GITHUB_DISPATCH_TOKEN`。到 GitHub 的 Settings → Developer settings → Fine-grained tokens 建立 token，Repository access 只選本 repo，Actions 權限設為 Read and write。在 `guild/worker` 執行 `npx wrangler secret put GITHUB_DISPATCH_TOKEN --config wrangler.publish.toml`，在提示時貼上。用 `npx wrangler tail --config wrangler.publish.toml` 看每輪的目標時間、KV 快照時間與是否啟動 Actions。token 缺少、過期或 workflow 被停用時，cron 事件會記錄錯誤。也可從 GitHub Actions 手動執行收集。

站主的本機存檔另走私人路線，流程與工具回傳見[站主存檔上線](.agents/skills/wow-forever/references/owner-sync.md)。技能的 `scripts/owner_sync.py` 把 Syndicator、拍賣小幫手與無限副本手冊的存檔 PUT 到 Publisher 的 `/owner-snapshot.json`，寫進 KV 的 `owner-snapshot`，最後一次推送 30 天後到期。Reader 的 `/mcp` 接受 `Authorization: Bearer <金鑰>`。Gemini 用 `OWNER_MCP_KEY`，Muse 用 [`MUSE_MCP_KEY`](.agents/skills/wow-forever/references/owner-sync.md#muse-唯讀連接器)，Grok 用 [`GROK_MCP_KEY`](.agents/skills/wow-forever/references/owner-sync.md#grok-唯讀連接器)。未提供有效金鑰時只列公開工具。僅 Gemini 相容路徑 `/mcp/<OWNER_MCP_KEY>` 接受網址內的金鑰，錯誤路徑回 404。設定時在 Mac 執行 `python3 .agents/skills/wow-forever/scripts/owner_sync.py setup`，它在鑰匙圈建立兩把隨機金鑰（service `wow-forever-owner-sync`），再印出在 `guild/worker` 執行的兩行指令：用 `security find-generic-password … -w` 接 `npx wrangler secret put OWNER_PUSH_TOKEN --config wrangler.publish.toml` 和 `npx wrangler secret put OWNER_MCP_KEY --config wrangler.toml`，值不會出現在畫面上。接著重新部署兩支 Worker，用 `owner_sync.py mcp-url` 把私人網址複製到剪貼簿，再貼進 Gemini 的自訂 MCP 連接器。網址本身就是鑰匙。外流時先用 `security delete-generic-password -s wow-forever-owner-sync -a mcp` 刪掉舊的，再執行 setup 與 secret 指令。

每份快照於擷取七天後過期。部分角色端點錯誤會讓當次名冊標註資料不完整。公會、名冊或靜態資料取用失敗時，未產出的快照沿用上一份至原定到期。查看 Actions 執行摘要可確認發布筆數，公開快照可從 `guild/data-source.mjs` 定義的來源檢查。

撤下角色時，以角色 slug 查 Battle.net 角色資料的 `id`，在 GitHub Actions secret `DAWNBLADE_EXCLUDED_CHARACTER_IDS` 維護整份 JSON 整數陣列。保留先前排除的 ID，加入新項目後手動執行 `apply-exclusions`。這會先更新現有快照並保留原本的到期時間，後續排程也會套用排除名單。KV 跨區讀取可能需要約一分鐘才同步。 [Cloudflare KV 快取行為](https://developers.cloudflare.com/kv/api/read-key-value-pairs/)

## 專業與傳承分配規劃

面向《魔獸世界：永恆》玩家的台灣繁體中文專業規劃頁。預設推薦「雙採集主號＋雙製造小號」：法師裁縫／附魔、獵人製皮／煉金、戰士鍛造／工程，搭配德魯伊採草／剝皮與盜賊採礦。三位製造工匠集中六項製造，五種職業涵蓋九項專業；盜賊第二格可彈性保留。

四版方案依序為：01 雙製造小號（`crafting`，預設）、02 雙採集後轉製造（`gathering`）、03 直接全專業分工（`balanced`）、04 聖騎士多路線（`paladin`）。包含九項專業覆蓋檢查、六項製造傳承里程碑記錄，以及可複製的分配表與方案連結。舊首頁上的 `#plan=...`、`#plans`、`#legacy`、`#principles`、`#sources` 會轉到專業頁，保留網址參數。舊 `/#guild`、`/#about`、`/#announcements`、`/#overview`、`/#join` 轉至公會頁的對應錨點。

聖騎士方案提供五條可切換、可複製分享的路線：

- [A 保留採礦／鍛造](https://jakeuj.com/wow-forever-professions/professions/#plan=paladin&route=keep)：四位製造角色，小號集中其餘製造；原本 `#plan=paladin` 連結也預設開啟這條。
- [B 主角鍛造／工程](https://jakeuj.com/wow-forever-professions/professions/#plan=paladin&route=crafting)：聖騎士與法師、獵人共三位雙製造工匠，盜賊供礦。
- [C 主角採礦／剝皮](https://jakeuj.com/wow-forever-professions/professions/#plan=paladin&route=gathering)：三位小號製造，戰士接手鍛造／工程、德魯伊供草藥。
- [D 術士接布甲](https://jakeuj.com/wow-forever-professions/professions/#plan=paladin&route=warlock)：聖騎士保留採礦／鍛造，術士裁縫／附魔，法師草藥／煉金（轉化軍團鋼供鍛造），獵人剝皮／製皮，盜賊工程；五位角色都有製造。
- [E 術士附魔煉金](https://jakeuj.com/wow-forever-professions/professions/#plan=paladin&route=warlock-alchemy)：與 D 只交換術士的裁縫與法師的煉金。術士附魔／煉金，拆鍛造綠裝並供應轉化軍團鋼；法師草藥／裁縫，草藥寄給術士。

五條路線都是五種不同職業、九項專業全覆蓋、18 點製造傳承上限，另列主角專業調整、材料流向與適合情境。

網站為純 HTML／CSS／JavaScript，不需安裝相依套件。進度以 `wow-forever-professions:milestones:v1` 保存在使用者瀏覽器。查證日期為 2026-11-11；規則與搭配依據列在網站中。

## 拍賣行情、採購與練等

- [部落拍賣行情](https://jakeuj.com/wow-forever-professions/market/)提供物品搜尋、最低一口價、24 小時漲跌、七天走勢與收藏。批量採購、分解價差、近期急漲與木箱貢獻試算各有入口。
- [專業與製造](https://jakeuj.com/wow-forever-professions/professions/)集中六項製造試算、配方估價、鍛造與煉金路線、武器大師比較。釣魚烹飪、聖騎配裝、練功採買、團本及手機工具從[攻略](https://jakeuj.com/wow-forever-professions/guides/)進入。
- [站主筆記](https://jakeuj.com/wow-forever-professions/notes/)由全站頁尾開啟。聖騎鐵匠採買、煉金採買、配方期貨、插件設定、手機同步和有日期的市場快照在 `notes/`。
- [跨陣營價差](https://jakeuj.com/wow-forever-professions/notes/cross-faction/) 由 `cross-faction-collect.yml` 每天台灣時間約 07:17 收集聯盟、部落與中立的官方拍賣快照，發布至 `cross-faction-data` 的 `cross-faction.json`。可手動執行同一支 workflow，並在 Actions 摘要查看三邊快照時間與排名筆數。收集失敗時沿用上次發布的資料。
- 公開工具與通用攻略的正式網址列入 `sitemap.xml`。站主筆記、軍械庫、工匠名冊與日期限定的團本頁使用 `noindex`。

- 純靜態 HTML，沿用 `style.css`，各頁共用 `endgame/endgame.css`；所有連結為相對路徑。
- 物品名稱以 `<span data-ah="遊戲內完整名稱">` 標記，`endgame/ah-copy.js` 會把它們變成點一下就複製的按鈕，方便貼到拍賣場搜尋；剪貼簿被拒時改為選取文字。沒有 JavaScript 時仍是一般文字。
- 頁面寫了觸發價的物品另加 `data-ah-buy-below="金額"`。技能的 `scripts/auction_brief.py` 據此比對部落現價（官方 API 與本機完整掃描取較新的），先列出現在該買或該賣的幾項，見[行情快訊](.agents/skills/wow-forever/references/auction-market.md#行情快訊現在該買賣什麼)。
- 標了 `data-ah-list="清單名稱"` 的區塊可匯出這頁的拍賣小幫手購物清單。站主筆記目錄可合併各頁與行情收藏。公開行情可將訪客自己的收藏匯出為「行情-收藏」或把插件清單匯入收藏。名稱加引號做完全比對，套裝前綴加 `data-ah-prefix`，標示 `.is-skip` 的列略過。
- 個人採購筆記的價格與角色進度是手動更新的快照，更新時同步頁面上的日期。武器成本表優先讀三小時內的價階，資料不完整時列缺料，讀不到新價階或停用 JavaScript 時保留有日期的歷史快照。
- 行情頁讀 `market/data.json`。在遊戲內完整掃描後輸入 `/reload`，再執行 `python3 scripts/build-market-data.py`。程式優先選 `PvP Horde` 資料庫，無限副本手冊的完整快照與拍賣小幫手的掃描相隔 30 分鐘內時，採用快照的最低價與在售量。舊資料保留給收藏與分享，直到再次掃到前顯示為歷史掛單。名稱、分類與圖示取自遊戲資料表和 Wowhead。
- 官方拍賣價由 `.github/workflows/auction-collect.yml` 執行 `scripts/collect-auctions.py`，把亞服 PvP 部落拍賣場（TW 區 113 號）單件掛單及 `/commodities` 的最低單價與上架件數寫進 `auction-data` 分支的 `auctions.json`。兩個端點都取得同一小時的資料才更新。最近 7 天逐小時，更早每天留一個最低價，共保留 90 天。行情頁從 `raw.githubusercontent.com` 讀這個檔，讀不到或比掃描舊 3 小時以上就改用掃描價格。憑證放在 repo Secrets 的 `BLIZZARD_CLIENT_ID`、`BLIZZARD_CLIENT_SECRET`。手動執行 `auction-probe.yml` 可重新確認部落拍賣場編號。要看某段期間的漲跌或直接取各價位件數，用技能的 `scripts/auction_changes.py`。 [官方拍賣 API 每小時資料](.agents/skills/wow-forever/references/auction-market.md#官方拍賣-api-每小時資料)
  - Publisher Worker 的 `AuctionClock` 在上一份快照時間加 60 分 45 秒派工，沒拿到就重試；:12、:27、:42、:57 的 cron 只在新快照逾時 15 分鐘時補派。價階落後時，Actions 帶上次成功發布的 `Last-Modified` 發出 `If-Modified-Since`。Battle.net 回 304 就跳過價階和歷史寫入。KV 無有效快照時，Actions 改用一般 GET 補建。設定與檢查見 [公會概況與工匠名冊](#公會概況與工匠名冊) 的 Worker 段落。
  - Gemini 排程可每輪呼叫一次 `check_price_alerts`，傳入最多 50 組 `{itemId, maxUnitPriceCopper}`。例如瑟銀錠 16 銀是 `{"items":[{"itemId":12359,"maxUnitPriceCopper":1600}]}`。只有 `match` 需要通知，可直接使用工具回傳的價格、門檻內件數及最低三檔 `[單價, 件數]`。Gemini 排每小時 :48 可沿用預設 `snapshotHour: "current"`，若要查上一小時則傳 `"previous"`。預設省略未命中價格，需要時傳 `includeNonMatches: true`。經站主私人網址呼叫時，價格工具改用官方 API 與站主上傳掃描中較新的一份，並附各來源時間，見[站主存檔上線](.agents/skills/wow-forever/references/owner-sync.md)。
  - 每小時件數：同一個 run 另把能堆疊物品的 `[最低單價, 上架件數, 最便宜 20 件均價]` 追加到 `auction-data` 分支的 `hourly/<台灣日期>.jsonl`（一行一次快照，約 20 KB；保留 56 天，格式見 `collect-auctions.py` 開頭）。行情頁不讀這些檔。累積一兩週後用技能的 `scripts/auction_hours.py` 比較各台灣時段（`--weekday` 比星期）的價格與件數，見[時段與星期的價格](.agents/skills/wow-forever/references/auction-market.md#時段與星期的價格)。
- 官方 API 涵蓋率：手動執行的 `.github/workflows/api-probe.yml` 跑技能的 `scripts/forever_api_coverage.py`，把官方 Retail／Classic 文件列出的每個端點換成永恆路徑呼叫一次，結果寫進 Step Summary 與 `api-probe` artifact。選填的 repo Secret `FOREVER_PROBE_CHARACTER`（`名字-姓氏`）供角色端點取樣，輸出時會遮掉。操作見 [端點實測與探測](.agents/skills/wow-forever/references/battlenet-api-coverage.md)，個別查詢與憑證設定見 [本機查詢工具](.agents/skills/wow-forever/references/battlenet-local-tools.md)。
- 練等頁的 HTML 是路線與價格的快照；`leveling/leveling.js` 開頁時讀 `market/data.json`（依物品 ID），重算單價、小計、佔比、階段合計與設計圖價，所以重建行情資料後材料費會跟著更新。分頁或頁面的 `data-lv-snapshot` 比行情資料新時，保留 HTML 的價格。路線本身要重排時，執行技能的 `scripts/leveling_route.py --from 225 --to 300 --mining 250 --products disenchant --live --json > route.json`，再跑 `python3 scripts/build-leveling-page.py route.json` 填好頁面的路線、材料與設計圖表（第二個分頁用 `--mining 230` 的結果加 `--prefix de-`；標記外的說明文字手改）。路線會扣掉拍賣場買掉的件數，不夠就換配方或自製中間材料。

## 六項製造升級總覽

[`crafting-leveling/`](https://jakeuj.com/wow-forever-professions/crafting-leveling/) 可從玩家工具首頁或專業頁的「我的製造里程碑」進入。各列是從技能 1 起步的累計金額，優先順序按各階段的追加支出估算。六項都練到 150 的總預算合併共用材料，再按同一批在售量報價。編排路線時優先比較配方來源與當次在售量。

確認無限副本手冊的專業模組已啟用，依[取得完整行情](.agents/skills/wow-forever/references/profession-addon-workflow.md)第 2 步在台灣 PvP 部落拍賣場取得它的完整掃描快照，再在遊戲內輸入 `/reload`。用實際安裝位置取代範例路徑：

```powershell
python scripts/build-crafting-leveling.py --root 'C:/Games/World of Warcraft'
```

重建會讀 `Auctionator.lua` 旁的 `DungeonsForeverProf.lua`，使用它保存的各價位件數。需要指定存檔時加 `--file '<Auctionator.lua 路徑>'`。資料不完整或市場不符時會留下上一份頁面。加入 `--check` 可驗證已產生的 HTML 是否與輸入一致。路線資料依本機無限副本手冊的繁中資料表與 `scripts/crafting-leveling-routes.json` 中已核對的替代段落，估價與排序會一併產生。

也可用 `--auction-snapshot <JSON 路徑>` 改讀官方價位階梯。快照帶 `region: "tw"`、`ruleset: 1`、`house: 113`、含時區的 `updatedAt`，以及以物品 ID 為鍵、以 `[單價（銅）, 件數]` 陣列為值的 `depth`。價位須取同一輪官方單件掛單與 `/commodities`。

### 練等來源與產物

以下參數接在 `python scripts/build-crafting-leveling.py` 後。重建時使用已核對的插件版本與市場資料。

| 要改的行為 | 來源 | 產物與驗證 |
| --- | --- | --- |
| 練等頁版面與費用呈現 | `scripts/crafting-leveling.html`、`scripts/crafting_leveling/render.py` | `--root <遊戲目錄>` 產生 `crafting-leveling/index.html`，同組輸入加 `--check` 比對。 |
| 配方來源 | `scripts/crafting_leveling/sources.py` 讀插件與已核對資料，`catalog.py` 編排瀏覽器目錄。設計圖與圖樣的學習技能以 `scripts/crafting-leveling-routes.json` 的 `formulaSkills` 為準，核對方式見[官方 API](.agents/skills/wow-forever/references/battlenet-api.md#設計圖學習技能核對)。 | `--addon-zip <ZIP>` 產生 `crafting-leveling/routes.json`。加 `--auto-professions alchemy blacksmithing enchanting engineering leatherworking tailoring` 產生 `crafting-leveling/auto-recipes.json`。跑 Python 與 Node 測試驗證資料與試算。 |
| 固定路線與估價 | `scripts/crafting_leveling/routes.py` 計算固定路線與估價，修訂資料在 `scripts/crafting-leveling-routes.json`。 | `--root <遊戲目錄>` 重建 HTML，路線有更新時以 `--addon-zip <ZIP>` 同步固定路線目錄。 |
| 官方配方欄位與軍械庫 ID 對照 | `scripts/crafting_leveling/catalog.py` 管理目錄、欄位核對與 ID 對照；`sources.py` 載入已核對欄位。 | `--battle-net-audit <核對報告>` 產生 `scripts/battle-net-leveling-data.json`。重建自動配方庫後，以 `--battle-net-catalog <官方配方快照>` 產生 `crafting-leveling/battle-net-recipe-map.json`，跑兩套測試驗證核對與角色匯入。 |
| 掃描價階備援 | `scripts/crafting_leveling/sources.py` 驗證同輪部落完整掃描。 | `--root <遊戲目錄> --scan-depth-out market/scan-depth.json` 匯出備援，核對市場、掃描時間及價階件數。 |

## 專案技能

共用的 [wow-forever 技能](.agents/skills/wow-forever/SKILL.md) 位於 `.agents/skills/wow-forever`，包含永恆玩法、插件查證、專業與傳承規劃、網站及公會招生維護、官方 API 與公開資料來源參考，以及唯讀插件盤點工具。

Codex 直接讀 `.agents/skills`；Claude Code 讀 `.claude/skills/wow-forever`，那是指向同一個資料夾的符號連結，兩邊用的是同一份技能。Windows 要先開啟「開發人員模式」，再於 repo 內執行 `git config core.symlinks true` 與 `git checkout -- .claude/skills/wow-forever`，連結才會還原；否則它只是一個寫著路徑的文字檔，Claude Code 讀不到技能。

技能文件使用 repo 相對路徑與通用佔位符。個人角色、帳號目錄、私人 BattleTag、本機絕對路徑與憑證留在操作環境；agent 需要時讀家目錄的 `.config/wow-forever/local.md`（每台電腦各一份，不提交，格式見技能的 `references/local.example.md`）。公開公會聯絡方式統一參照既有招生內容。

## 永恆拍賣買點插件

ForeverAH 的程式、安裝、測試及發佈由 [wow-forever-ah](https://github.com/jakeuj/wow-forever-ah) 私人 repo 維護。此站發布插件使用的歷史基準與分解表，站主同步讀取插件掃描並提供給私人查詢及 Discord。 [ForeverAH 資料介面](ARCHITECTURE.md#foreverah-資料介面)

## 本機預覽

在專案目錄執行：

```sh
python -m http.server 8765 --bind 127.0.0.1
```

開啟 `http://127.0.0.1:8765/`。ES modules 需經 HTTP 提供。

## 驗證

```sh
node --test scripts/*.test.mjs
python -m unittest discover -s scripts
```

Python 測試用到 `unittest` 的 `enterContext`，需要 Python 3.11 以上；3.10 會有 7 項報 `AttributeError`。

專業頁的分享圖可用 `scripts/make-social-card.py` 重建，需要 Python、Pillow 與 Windows 微軟正黑體。公會介紹的分享圖 `assets/social-guild-v2.jpg` 由工坊招生橫幅縮放為 1200 × 675（舊版營火橫幅與 `assets/social-guild.jpg` 留存相容）。工具首頁分享圖 `assets/social-tools.jpg` 以 `assets/guild-professions-1280.webp` 縮製為 1200 × 675。

在桌機與 360px 手機檢查首頁、導覽、獨立工具與頁尾站主筆記。驗證收藏分享、里程碑保存、剪貼簿與手動備援、購物清單匯入匯出、帶入物品的批量採購，以及停用 JavaScript 後的招募與攻略。發布前核對 sitemap 與各頁 canonical。若同一批調整 Discord 通知網址，Pages 上線並確認目的地後再更新 Publisher。

## 發布

GitHub Pages 使用 `main` 分支根目錄發布。所有站內資源使用相對路徑，支援 `/wow-forever-professions/` 專案路徑。

多台電腦或其他 agent session 都可能直接推送 `main`，所以推送前先 `git fetch`，遠端有新 commit 時先 rebase 再推。同一個資料夾也可能同時有別的 session 在工作：提交時只 `git add` 自己改的檔案；推送前用 `git log origin/main..HEAD` 看有沒有別人還沒推的 commit，有的話先問站主要不要一起推，因為推送 `main` 會連它們一起上線。

這是非官方社群規劃工具，與 Blizzard Entertainment 無隸屬關係。
