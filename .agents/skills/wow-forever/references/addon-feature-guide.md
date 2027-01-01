# 12 款永恆插件功能指南

查證日：2026-11-11（台灣）。依 [CurseForge WoW](https://www.curseforge.com/wow) 入口，核對作者專案、具體發佈檔及套件內容。以下版本是查證快照，安裝／更新時重新核對 Forever 檔案。

查證範圍為套件 `.toc`、語系及必要實作；首輪 12 款以 DungeonJournal 同版本原始碼與其餘 11 款的發佈 ZIP 查證。後續補充的插件各有查證日期。這些證據支持「宣告相容／具有語系資料」，不代表已安裝或在遊戲內測試，也不保證每段翻譯完整或符合台服用語。

第 1～10 節就是「魔獸世界指南」頻道 2026-11-10 影片 [〈魔兽无限必装！10款实用插件，升级少跑腿，打本更顺手！〉](https://www.youtube.com/watch?v=W3MG6GnhCho)介紹的 10 款，順序與影片相同；使用者提到這支影片時從這裡回答。影片說明欄只有 1～10 的介紹，沒有推薦程度排名。**其中優先推薦 [Shortest Path Forever 的跨海航線弧線](#跨海航線弧線推薦)**：游標移到碼頭，就能在大地圖看出船或飛船通往哪裡。2026-11-25 只重新核對這一款，其餘 9 款仍是 2026-11-11 的快照。

DungeonsForever 與 Auctionator 的補充線索來自夏一可的 [〈只需2個插件，專業沖點不費腦，也不浪費一分錢！〉](https://www.youtube.com/watch?v=HmOf69erYRw)。以下操作依作者發佈套件查證，不作影片逐字轉述；遊戲版本與插件自身版本分開辨識。

## 專案與發佈快照

以下各檔案頁均列出 **Forever、1.60.1、Release**。多分支共用 ZIP 仍須核對 Forever；首頁的 Main File 可能是 Retail。

| 插件／作者專案 | 專案 ID | 已核對檔案 | 上傳日期 |
| --- | --- | --- | --- |
| [GnomeLevelUp](https://www.curseforge.com/wow/addons/gnomelevelup)／Captain_British | `1723473` | [v1.6.1，9532877](https://www.curseforge.com/wow/addons/gnomelevelup/files/9532877) | 2026-11-09 |
| [RestedXP Guide](https://www.curseforge.com/wow/addons/restedxp-guide)／RestedXP | `486246` | [v4.11.35，9514096](https://www.curseforge.com/wow/addons/restedxp-guide/files/9514096) | 2026-11-08 |
| [Shortest Path Forever](https://www.curseforge.com/wow/addons/shortest-path-forever)／cjber | `1708599` | [v1.45.8-forever，9804915](https://www.curseforge.com/wow/addons/shortest-path-forever/files/9804915) | 2026-11-25 |
| [Waypoint UI](https://www.curseforge.com/wow/addons/waypointui)／AdaptiveX | `1275146` | [1.7.5，9449968](https://www.curseforge.com/wow/addons/waypointui/files/9449968) | 2026-11-05 |
| [Baganator](https://www.curseforge.com/wow/addons/baganator)／plusmouse | `914482` | [846，9512960](https://www.curseforge.com/wow/addons/baganator/files/9512960) | 2026-11-08 |
| [Platynator](https://www.curseforge.com/wow/addons/platynator)／plusmouse | `1361299` | [544，9551652](https://www.curseforge.com/wow/addons/platynator/files/9551652) | 2026-11-11 |
| [Immersion](https://www.curseforge.com/wow/addons/immersion)／MunkDev | `257550` | [1.4.61，8961775](https://www.curseforge.com/wow/addons/immersion/files/8961775) | 2026-09-24 |
| [Leatrix Plus](https://www.curseforge.com/wow/addons/leatrix-plus)／Leatrix | `94855` | [1.60.29-forever，9471872](https://www.curseforge.com/wow/addons/leatrix-plus/files/9471872) | 2026-11-06 |
| [Leatrix Maps](https://www.curseforge.com/wow/addons/leatrix-maps)／Leatrix | `298842` | [1.60.28-forever，9467345](https://www.curseforge.com/wow/addons/leatrix-maps/files/9467345) | 2026-11-06 |
| [DungeonJournal](https://www.curseforge.com/wow/addons/dungeonjournal)／ExehnTV | `1707971` | [ForeverDungeonJournal 2.0.1，9547760](https://www.curseforge.com/wow/addons/dungeonjournal/files/9547760) | 2026-11-10 |
| [DungeonsForever 無限副本手冊](https://www.curseforge.com/wow/addons/dungeonsforever)／yuanyuande（圓圓） | `1709577` | [DungeonsForever2.1.87.zip，9550141](https://www.curseforge.com/wow/addons/dungeonsforever/files/9550141) | 2026-11-10 |
| [Auctionator](https://www.curseforge.com/wow/addons/auctionator)／plusmouse | `6124` | [345，9548985](https://www.curseforge.com/wow/addons/auctionator/files/9548985) | 2026-11-10 |
| [CraftProfit Forever](https://www.curseforge.com/wow/addons/craftprofit-forever)／vystery | `1739431` | [CraftProfit 0.5.14，9764132](https://www.curseforge.com/wow/addons/craftprofit-forever/files/9764132) | 2026-11-23 |

`.toc` 細節：Shortest Path 的發佈檔有 `-forever` 後綴，`.toc` 版本沒有（2026-11-11 核對 `v1.30.2`）；Leatrix 兩款同理。Waypoint UI 的 `WaypointUI.toc` 列 Retail Interface，包內 **`WaypointUI_Camelot.toc` 才列 `16001`**，因此只讀預設 `.toc` 會誤判。以上其餘目標 `.toc` 均列有 `16001`。

## 1. GnomeLevelUp：升級提示與可學技能

- 顯示升級前後的屬性數值、尚未向訓練師學習的技能圖示／提示／價格，以及未學武器熟練。另有單級耗時、歷史紀錄、主題與動畫；Classic Mode 可減少華麗效果。這是技能學習提醒與升級回饋，沒有提供任務路線或自動學技能。
- `/glu test` 預覽；`/glu options` 設定。1.4.0 起內附 Forever 職業技能目錄，基本功能不再要求逐一掃描訓練師。技能資料異常時才依作者流程使用 `/glu cleartraining`，再拜訪訓練師重建快取。
- `Locals.lua` 具有 `RegisterLocaleBuilder("zhTW", ...)` 與台服字型路徑。作者說明除法文／西班牙文外採機器翻譯；發佈紀錄在 1.5.7 修正聖騎士技能快取、1.6 修正中文方框與語系偵測，查聖騎士技能提醒問題時有參考價值。

## 2. RestedXP Guide：依步驟練等的任務指南

- 按指南安排接任務、完成與回報順序，配合目標箭頭、步驟視窗、目標選取／標記巨集及練等時間統計。可選自動接交任務，也可製作／匯入指南。`/rxp` 或 `/rxpg` 開啟介面。
- **免費插件引擎與完整指南內容分開判斷。** 本次 ZIP 含 Forever 起始區與約 20 級前後的章節，例如部落 `Horde-01-14_Undead.lua`、`Horde-12-22_Barrens.lua`，另有 dungeon 路線；這些檔名不保證所有角色都會剛好在相同等級結束。完整路線有付費方案；[作者 11/3 公告](https://community.restedxp.com/forever-guides-update-major-update/) 提供已購指南下載與商店入口。本次商店停在候位頁，未查證即時價格與完整付費涵蓋範圍。
- `RXPGuides.toc` 將 Questie、RXPGuides_Themes 列為 OptionalDeps。Questie 可補任務位置資料，並非此版宣告的必要前置。選指南時核對 **Forever／陣營／種族／職業及已完成任務**；角色種族／職業組合依永恆規則確認。
- 有 `locale/zhTW.lua` 與本地化 NPC 名稱資料；介面翻譯和每套指南步驟的翻譯覆蓋率分別查證。與 Polestar 同屬任務路線候選，通常擇一跟隨；和 Leatrix Plus 的自動接交重疊。

## 3. Shortest Path Forever：交通與步行路線規劃

2026-11-25（台灣）依[作者專案](https://www.curseforge.com/wow/addons/shortest-path-forever)與[作者原始碼 v1.45.8](https://github.com/cjber/shortest-path-forever/tree/v1.45.8) 重新核對，尚未在遊戲內實測。更新很頻繁，當天 CurseForge 下載數約 259 萬。

### 跨海航線弧線（推薦）

想一眼看懂「這個碼頭能坐到哪裡」時首推這款：**把世界地圖縮到艾澤拉斯全圖，游標移到碼頭或飛船塔圖示上，就會畫出連到對岸的弧線**，同時列出各班船的目的地、抵達與出發時間。

- 弧線平常不顯示，游標指到碼頭才畫，移開就消失；一座碼頭有幾條航線就畫幾條。跨大陸航線只在全圖畫成弧線，放大到大陸或區域時改畫實際航行路徑到地圖邊緣（`UI/Strokes.lua` 的 `OverviewCrossing`）。影片 0:19 同時出現多條弧線，0:23 為單一航線。
- **排好行程後也會畫**：Shift 點目的地，它挑好要搭的船或飛船，路線裡的跨海段用同一套弧線畫在全圖上。只想查航線用游標指，要它帶路才 Shift 點。
- 相近的碼頭在縮小時合併成一個圖示，提示框依位置分列各碼頭。在碼頭圖示上按左鍵會把地圖切到對岸並閃一下位置；有多個目的地時先出選單。
- **看不到弧線時**：先確認地圖已縮到全圖，再到 `/path` 的「地圖標記」頁確認「顯示 Shortest Path 標記」「在世界地圖上顯示航線」「顯示船隻與飛艇」都有勾。世界地圖的篩選選單也能切換同樣的圖層。
- 另一陣營營運的航線預設隱藏，要看勾「顯示另一陣營的航線」。作者說明任何陣營都能搭，但不代表對方的港口安全。
- 班次要先有紀錄：自己搭過一次該航線才會倒數，搭之前顯示還沒看到過；v1.45.8 的班次只存在自己帳號，不會傳給其他玩家。弧線不需要紀錄，裝好就有。
- Leatrix Maps 也標交通點，但不會畫航線或選路；其他能選船的候選（Travelcraft、Forever Maps、Mapzeroth、Vamoose's Slipstream）的專案頁都沒提到跨海弧線，只要這個效果就裝 Shortest Path Forever。

### 其他功能與安裝

- 從地圖目的地或任務規劃行程，綜合步行、已知飛行點、船、飛船、升降梯、地鐵、傳送門與可用傳送能力；步行路線會繞障礙並隨移動重算。顯示分段指示、時間／距離、地圖路線及交通班次。副本內目的地會導向入口，不能視為副本內攻略。
- `/path` 開設定，`/spfnear` 查附近商人／訓練師等服務；Shift 點世界地圖或小地圖設定目的地，任務選單可選「規劃旅程」，`/way [區域] x y [標題]` 也可以（被其他插件占用時用 `/path way`）。世界地圖上右鍵點行程標記可清除。支援 RestedXP／Guidelime／Zygor／Dugi 的目前目標，不必為這項整合另裝 TomTom。
- **不必另裝 ForeverCore**：1.43.6（2026-11-20）起核心內嵌在套件裡，舊的 ForeverCore 留著或移除都可以；更早的版本才需要另裝。名稱相近的 [Forever Core UI，專案 `1743753`](https://www.curseforge.com/wow/addons/forever-core) 是 Patzlinger 的另一套 UI，與它無關。
- `.toc` 列 `Interface: 16001`，沒有必要相依；`OptionalDeps` 含 QuestieDB、TweaksForever、RXPGuides、Guidelime、GatherMate2、ForeverCore 等。附近 NPC／商人物品查詢使用已安裝的 QuestieDB，不能把這項資料需求說成所有導航功能都必須裝 Questie。
- 有 `Locales/zhTW.lua`，主要為機器翻譯（[1.19.0 語系公告](https://www.curseforge.com/wow/addons/shortest-path-forever/files/9209169)），飛船在介面上譯為「飛艇」。已自帶方向箭頭與地圖路線；是否再加 Waypoint UI 依想要的世界空間標記決定。

## 4. Waypoint UI：世界空間的目標標記

- 將任務、地圖釘與 POI 顯示為畫面內的 Waypoint／Pinpoint，Navigator 提供即時方向提示；可調顏色、大小、透明度與文字。定位重點是「目標在哪裡與往哪個方向」，交通規劃則搭配路線提供者。
- [1.7.2](https://www.curseforge.com/wow/addons/waypointui/files/8928030) 起加入 Forever；[1.7.4](https://www.curseforge.com/wow/addons/waypointui/files/9264236) 加入 RestedXP 整合，1.7.5 加入更多地圖釘與追蹤設定。不要依搜尋引擎殘留的舊 Retail 摘要誤判無 Forever 支援。
- 包內 `Locales/zhTW.lua` 有繁中翻譯。此版 `.toc` 未宣告額外必要插件；和 Shortest Path、RestedXP 的箭頭可能在視覺上重疊，依目前整合設定保留需要的顯示。

## 5. Baganator：背包分類、整理與搜尋

- 背包／銀行可選整合單一視窗或分類版面，支援排序、忽略指定格、物品名稱／類型等搜尋條件，以及物品圖示角落資訊。另可查已記錄的其他角色庫存；這部分與 BagSync／Account Overview 有交集。
- **必須搭配 [Syndicator，專案 `988370`](https://www.curseforge.com/wow/addons/syndicator)**，作者說明 CurseForge 會自動安裝。即使 846 的 `.toc` 寫 `OptionalDeps: Syndicator, Masque`，`Core/Initialize.lua` 在缺少 Syndicator 時仍提示安裝並中止；因此不能僅靠 OptionalDeps 誤稱 Syndicator 可省略。Masque 是可選外觀整合。
- `/baganator` 或 `/bgr`；`Locales.lua` 具有繁中詞條。Syndicator 是庫存資料層，不是另一套背包外觀。共用專案頁列出的虛空倉庫、帳號銀行等功能，依遊戲分支實際提供的系統判斷，不能全套套用 Forever。
- 與 AnoUI 等整合 UI 的背包模組擇一接管外觀；跨角色查庫存表示檢視快取，不代表能遠端取出物品。846 發佈有 Forever 銀行排序修正。

### Syndicator：讓 agent 讀得到背包

讀取、刷新和核對角色背包、銀行與信箱，見 [Syndicator 跨角色庫存](syndicator-inventory.md)。

## 6. Platynator：可直接套用樣式的姓名板

- 內建多套樣式並可匯入配置；設計器支援拖曳元素與即時預覽。提供血條、施法條、可打斷提示、仇恨／單位狀態顏色及任務目標標示。`/platy` 開啟，Designer 分頁調整版面；此版無額外必要插件宣告。
- `Locales.lua` 含繁中詞條，包內有 `Display/CastBar.lua` 實作。作者的效能比較屬作者測試，不直接轉述成所有電腦都最快。
- 它與 Plater 是不同專案，不共用配置。和 Plater、Threat Plates 或整合 UI 姓名板擇一作主要顯示；「開箱即用」指有預設樣式，不等於適合每種坦／補／輸出需求。

## 7. Immersion：任務與 NPC 對話介面

- 取代任務／閒聊視窗，以角色頭像與分段對話呈現文字。可按鍵繼續、接任務、選對話，並自訂快捷鍵或用數字鍵選選項；不提供練等路線或任務位置資料庫。
- `/immersion` 開啟設定；1.4.61 已改用原生設定面板。`OptionalDeps: ConsolePort` 只表示可選控制器整合，沒有宣告 ConsolePort 為必要前置。
- 有 `Locale/zhTW.lua`；任務正文仍取自遊戲或相關內容來源。閱讀劇情時，先檢查 RestedXP、Polestar、Leatrix Plus 或整合 UI 的自動接交設定，以免對話在讀完前被推進。

## 8. Leatrix Plus：可分項啟用的便利功能

- 自動賣灰色垃圾、修理、接交任務；另有聊天複製／過濾、音效管理、小地圖與提示框等工具。依需求勾選，先與整合 UI 已有模組比較；`/ltp` 開設定。
- 使用本表的 **1.60.x-forever** 檔案。作者共用說明混合多版本功能，不能將 Retail 的每個選項視為 Forever 都有。
- `Leatrix_Plus_Locale.lua` 的 `GameLocale == "zhTW"` 區段包含繁中翻譯；`.toc` 僅列 ElvUI 為 OptionalDeps，基本功能不需要 Leatrix Maps。與 RestedXP／Polestar 的接交任務、其他插件的賣垃圾／修理挑一套負責。

## 9. Leatrix Maps：世界地圖與副本地圖

- 顯示未探索區域、角色／游標座標、地城入口及交通點，可移動／縮放地圖、保留縮放程度並調整戰場地圖。這些地圖資訊不能直接視為自動選出最快交通路線，也不會替角色完成探索。
- `/ltm` 開設定。Forever [1.60.27 起的發佈紀錄](https://www.curseforge.com/wow/addons/leatrix-maps/files/9467345) 已加入副本地圖，含入口／首領位置；副本地圖與 DungeonJournal 的任務前置／掉落資料仍有分工，不能只把它描述成取消地圖迷霧。
- `Leatrix_Maps_Locale.lua` 有 `GameLocale == "zhTW"` 翻譯區段；`.toc` 僅列 ElvUI 為 OptionalDeps。Leatrix Plus 是獨立插件，部分進階整合才需要兩者搭配；並非地圖基本功能的必要前置。

## 10. DungeonJournal：地城任務、入口與掉落手冊

- 遊戲內查首領掉落、地城相關任務與獎勵，點任務可定位地圖；查證的 2.0.1 原始碼另有 `QuestChains.lua`、`DungeonEntrances.lua`、`DungeonRoutes.lua` 與地圖標記，支援行前查詢及部分路線說明。資料會隨官方更動補正，不能以「無限副本手冊」推論所有地城與掉落已完整。
- `/dj` 開手冊，`/dj minimap` 恢復小地圖按鈕；[2.0.1 發佈說明](https://www.curseforge.com/wow/addons/dungeonjournal/files/9547760) 另有 `/dj tracker` 恢復地城追蹤器，以及多處掉落／任務修正，並明列尚待補齊的內容。
- 插件目錄為 `_forever_/Interface/AddOns/ForeverDungeonJournal`，`.toc` 為 `Interface: 16001`、`Version: 2.0.1`，沒有宣告額外必要插件。目錄名與 CurseForge 顯示名稱不同，後續盤點需包含 `ForeverDungeonJournal`。
- `Localization/Locale_zhTW.lua` 與 `Content_zhTW.lua` 分別提供繁中介面／內容，`.toc` 確實列入載入清單；語系解析器依 `zhTW` 客戶端選繁中，可用 `/dj lang zhtw`、`/dj lang auto` 切換。檔案註明由簡中轉換並調整台服詞彙，缺詞回退英文；不能保證所有新增內容均已人工校對。
- 與 AtlasLoot 有掉落查詢交集，與 GearInsight／ForeverDungeons 有地城指南交集。是否取代需比較目標副本、永恆新增內容及所需 BiS／其他資料；地城手冊不取代 DBM 的戰鬥計時與警告。

## 11. DungeonsForever：地城、探索與專業手冊

2026-11-12（台灣）重新核對 [作者專案](https://www.curseforge.com/wow/addons/dungeonsforever)、[發佈檔 9550141](https://www.curseforge.com/wow/addons/dungeonsforever/files/9550141) 與該 ZIP，仍為上表的 2.1.87。該檔同列 Forever／Retail、遊戲版本 `1.60.1`／`12.1.7`，沒有 changelog；介紹文字與套件功能不完全同步，依目標分支的實際載入清單判斷。

- `/df` 或小地圖按鈕開啟。提供地城總覽、首領掉落、任務前置與接交位置、入口地圖標記及部分入口路線；營地與商人也有可點選的位置資料。Forever 另有專業概覽、配方、採集、衝等、傳承與營地資訊，探索模組含書籍追蹤與睡袋任務等內容。手冊資料與導航標記不等於自動完成任務或戰鬥警告。
- **套件模組要分別辨識。** 2.1.87 ZIP 除 `DungeonsForever` 主體外，內含 `DungeonsForeverProf`（專業）、`DungeonsForeverExplore`（探索）、`DungeonsForeverClass`（職業）、`DungeonsForeverGear`（裝備／BiS）、`DungeonsForeverFaction`（聲望）、`DungeonsForeverPvP`、`DungeonsForeverSpell`（技能書）與 `DF_CNLocale`。前述功能子模組均依賴主體，按需載入且可分別停用；`DF_CNLocale` 是供非中文客戶端強制中文的開關，繁中客戶端依原生語系載入。
- **探索與收藏需啟用 `DungeonsForeverExplore`＋主體。** 書籍頁提供陣營篩選、進度與位置標記，另有睡袋任務步驟、法師研究說明及坐騎／寵物／玩具等收藏資料。此版 `Core/ExploreUI.lua` 與繁中 `Data_Explore.lua` 的獎勵畫面包含 10／20／25 本三檔，比專案介紹只提 10／20 本更完整；回答獎勵或研究玩法時仍須核對當前官方規則，包內部分說明保留測試服註記。
- 專業功能需啟用 **`DungeonsForeverProf`＋主體**。專業模組提供固定攻略、材料清單、步驟追蹤與自動成本路線，能比較採購、自製與配方依賴。路線從 2.2.1 起使用手冊自己的掃描，購物清單可交由 Auctionator 匯入，見[專業衝等操作](profession-addon-workflow.md)。
- 2.1.87 發佈包的主體 `.toc` 列 `Version: 2.1.87`、Interface 含 `16001`，只有 EllesmereUI 為 OptionalDeps。包內專業模組列 `2.0.3`、技能書模組列 `2.0.4`，核對安裝情況以同一發佈包為準。套件已內嵌 LibDBIcon／LibDataBroker。[Relations 頁](https://www.curseforge.com/wow/addons/dungeonsforever/relations/dependencies) 的 Embedded Library 可對照包內元件。
- **繁中證據**：主體 `Locales/zhTW.lua` 檢查 `GetLocale() == "zhTW"`；`.toc` 以 `[AllowLoadTextLocale zhTW]` 載入繁中介面與 `Core/Data/zhTW/` 地城／專業資料。專業模組另載 `Data_ProfRecipes.lua`、`Data_ProfLeveling.lua`，探索模組另載 `Data_Explore.lua` 及收藏等繁中資料。專案頁仍只寫英文／簡中，這份套件已包含繁中檔案；翻譯品質、字型及所有頁面完整度尚未遊戲內實測。
- **設定儲存層級**：主體與子模組以 `SavedVariables` 宣告 `DungeonsForeverDB`、`DungeonsForeverExploreDB` 等帳號層資料；探索模組再用 `角色名-伺服器` 索引書籍進度（`ExploreUI.lua` 的 `CharKey()`／`Found()`）。備份或排查進度時讀對應的帳號層設定檔，不能把「按角色保存進度」當成 `SavedVariablesPerCharacter`，也不能把不同角色的收書紀錄混用。
- **相近名稱不是別名**：本款是 yuanyuande 的 `DungeonsForever`（`1709577`）；[ForeverDungeons](https://www.curseforge.com/wow/addons/foreverdungeons) 是 rakfunk_ 的另一專案（`1715833`），整合於遊戲的尋求組隊視窗；DungeonJournal 則是 ExehnTV 的 `1707971`，Forever 目錄為 `ForeverDungeonJournal`。與 DungeonJournal／AtlasLoot 比較掉落與任務覆蓋，與 GearInsight 比較專業、職業及 BiS 模組；依實際需要選用，不能因名稱相近就推論已裝或可全面取代。地城手冊仍不取代 DBM。

### 拍賣場成品與圖樣估價

以 2026-12-07 台服畫面及 2.2.34 發佈包核對，配方頁的欄位有遊戲畫面佐證，成品提示框的設定與行為依 `SettingsUI.lua`、`TipLines.lua` 和 `ProfTooltips.lua` 查證。 [2.2.34 發佈包](https://www.curseforge.com/wow/addons/dungeonsforever/files/10109287)

- **配方頁**。`/df` → 專業 → 選專業 → 配方，搜尋成品可看材料、製作成本、拍賣參考價與差價。製作成本按各項材料參考單價乘用量加總，有商人價時取較便宜的來源。差價是成品拍賣參考價減材料費，買圖樣及代工另計。成本前出現 `≈` 時，先查缺價材料再比價。
- **成品提示框**。右上齒輪 → 功能 → 提示框 → 專業，開啟「產物 · 材料 價格」（預設關），取消「只顯示已學專業」（預設開）即可查還沒學會的成品。成品提示會加上材料明細、製造總成本與成品估價。要看圖樣提示中的製造估價，使用同頁的「配方 · 材料 價格」。
- **更新價格**。拍賣場用手冊的「掃描行情」或「讀取快取」。2.2.34 的配方表與製造提示共用手冊掃描的參考單價。圖樣本身的一口價看拍賣搜尋結果中的圖樣列，成品則看成品列。判讀配方價、材料費和代工費見[直接買或收料代工](market-recipe-value.md#直接買或收料代工)。

## 12. Auctionator：行情掃描、購物清單與拍賣交易

- 提供物品提示框拍賣價格、完整掃描、篩選搜尋與歷史、購物清單、上架防低價及壓價掃描／取消；製造介面可顯示材料成本與利潤，搜尋所需材料。共用專案頁含 Retail 等分支功能，實際選項依 Forever 套件判斷；作者特別標明的 Retail 自動掃描行為不能直接當成 Forever 的預設。
- 在拍賣場的 Auctionator 分頁按 **完整掃描（Full Scan）** 更新資料，再到購物清單搜尋材料；確認數量與單價後購買。掃描價是該市場的歷史觀測，不代表當下仍有同價存貨，也不會自動完成採買。`/atr` 或 `/auctionator` 顯示指令說明，`/atr version` 查版本；設定由遊戲設定中的 Auctionator 開啟。
- 345 的 `.toc` 列 `Version: 345`、Interface 含 `16001`，只有 LibAHTab 為 OptionalDeps；`Locales/Manifest.xml` 確實載入 `Locales/zhTW.lua`，含完整掃描、購物清單等繁中詞條。基本買賣／掃描不依賴 DungeonsForever。此版 [發佈說明](https://www.curseforge.com/wow/addons/auctionator/files/9548985) 修正 Forever 製造利潤及壓價百分比；回報利潤異常時先核對版本，再查價格來源。
- 繁中介面叫「拍賣小幫手」，拍賣場下方多出「購買／銷售／取消／拍賣小幫手」分頁，購物清單在「購買」分頁。購物清單的匯入格式、讀完整掃描存檔（`/reload` 或登出後才寫入）與價格資料庫不分陣營拍賣場的限制，見 [market-recipe-value.md](auction-market.md#拍賣小幫手auctionator完整掃描)；以上依 347 版原始碼與 2026-11-18 實測。
- **買可堆疊物品的數量**：打開物品時數量是 1；購物清單的搜尋條件填了數量時，會先帶入那個數字。點某個價格列，會把那列和比它便宜的掛單件數加總成購買數量。暴雪原版介面也是這樣（`AggregateCommoditySearchResultsByMaxPrice`），兩邊都沒有選項能改。只買少量時，直接在數量格輸入，不要點價格列。防呆選項在設定的「購物」頁：「從“購買”標籤頁購買商品時始終輸入兩次數量」（`shopping_always_confirm_commodity_quantity`，預設關），只對 Auctionator 的購買頁有效。以上依 354 版 `Source_ModernAH` 原始碼，2026-11-28 核對；這個設定鍵只在 ModernAH 裡，所以永恆載入的是 ModernAH。
- 搭配 DungeonsForever 時，Auctionator 管理拍賣購物清單並更新自己的物品行情。手冊 2.2.1 起以內建掃描估算專業路線，2.2.34 的配方表與製造提示也讀手冊行情，詳見[拍賣場成品與圖樣估價](#拍賣場成品與圖樣估價)。Baganator／Syndicator 和 BagSync 提供庫存資料。分解估價需另查材料價格及產出假設。

## 13. CraftProfit Forever：專業視窗內的配方利潤排序

2026-11-23 核對 [作者專案](https://www.curseforge.com/wow/addons/craftprofit-forever)、[發佈檔 9764132](https://www.curseforge.com/wow/addons/craftprofit-forever/files/9764132) 與 [作者原始碼](https://github.com/Vystery/CraftProfit)：`CraftProfit.toc` 列 `Interface: 16001`、`Version: 0.5.14`，Auctionator、TradeSkillMaster 只是 OptionalDeps，資料夾為 `CraftProfit`。2026-11-23 站主的 Mac 已安裝，本機 `.toc` 同為 0.5.14，下列算法與存檔格式讀自本機原始碼；遊戲內功能還沒驗證。

- 不開新視窗：內建專業視窗的配方列加上利潤標籤，配方明細多一塊利潤面板，訓練師處標出值得學的配方。`/cf sort` 或專業視窗的「篩選」選單切換按利潤排序（各分類內由高到低），`/cf profit` 只列有賺的配方，`/cf net vendor` 改看賣給商人的淨利，`/cf cut` 設定拍賣手續費。面板的 Shop 可把材料加進它自己的拍賣場購物清單。
- 價格來源用 `/cf source auto|craftprofit|auctionator|tsm` 切換，`/cf scan` 在拍賣場開著時執行內建掃描。作者 README 註明：拍賣小幫手與 TSM 的價格、訓練師標籤都還沒在遊戲內實測，數字可疑時先改回 `/cf source craftprofit`。
- 繁中：原始碼沒有語系檔，`.toc` 也沒有載入任何語系，介面是英文；配方與物品名稱照遊戲客戶端顯示。
- 會對外傳訊：`sendReports` 預設開啟。遊戲擋下動作並點名 CraftProfit 時，紀錄（時間、函式、版本、當時畫面、呼叫堆疊）會密語給作者角色，也會經公會、隊伍裡其他裝了 CraftProfit 的玩家轉送；`/cf report` 會把製作、攜帶與轉送全部關閉。0.5.14 另會從公會與隊伍成員得知有新版，每次登入提示一次，可在選項關閉。
- 和 Auctionator 製造介面的差別：後者也顯示單一配方的成本與利潤，CraftProfit 多了整個專業依利潤排序、訓練師標籤與回本次數。2026-11-22 YouTube 頻道「老吳魔獸」的永恆賺錢專業影片即以 CraftProfit Forever 搭配 Auctionator 示範。
- **算法（`Scanner.lua`、`Calculator.lua`）**，本 repo 腳本可以借用：
  - **深度價**：取最便宜的 20% 在售件數（至少 5、最多 1000 件）照件數加權平均，一張誘餌低價幾乎不影響，整排高價掛單也不會算進去。它的售價預設用最低一口價，`/cf basis market` 才改用深度價。
  - **正常價**：每天記一次深度價、留 14 天，取前 7 天（不含今天）的中位數，要有 3 天資料；今天比正常價低 10% 以上標便宜、高 10% 以上標偏貴。
  - **每日賣出量**：同一物品相隔至少 1 小時的兩次掃描間，件數減少的部分換算成一天；到期與下架也算進去，所以是上限。
  - **淨利**：售價 × 每次產量 − 拍賣抽成（預設 5%）− 製作成本；賣店淨利＝商人收購價 × 產量 − 成本。另算每項材料的「最高能接受價」（超過就不賺）與訓練師配方幾次回本。能自己做的中間材料（礦→錠→零件）在比買便宜時用自製成本，要先開過那個專業視窗。
- **它沒做的**：不排練等路線（不看配方顏色與升級機率），也不算分解價值，所以不能取代 `scripts/leveling_route.py` 或無限副本手冊；本 repo 的路線與快訊目前用最低一口價，可改用上面的深度價。
- **存檔（給 agent 讀）**：帳號層 `SavedVariables/CraftProfit.lua` 的 `CraftProfitDB`（另有角色層 `CraftProfitCharDB`）。`vendor` 是去過的商人賣價（物品 ID → 銅）；`recipeCache` 是客戶端給的配方材料與產量範圍，可拿來核對永恆的實際材料；`learned` 是各角色已學配方；`realms["PvP-Horde"]` 下有 `prices`、`history`（各次掃描的件數，算賣出量用）、`ladders`（價位階梯）、`mv`（深度價）、`daily`（每日深度價）、`purchases`。登出時寫成壓縮格式（`packed = 2`：數字用 36 進位、每串約 150 筆，只留這次或上次用到的物品），解法見 `Core.lua` 的 Compact on-disk format，目前還沒有讀取腳本。2026-11-23 剛裝時檔案是空的，要在拍賣場 `/cf scan`、各專業視窗開過一次才有資料。
- **角色鍵只用名字**：`learned` 與信箱紀錄以「名字-伺服器鍵」區分，不含姓氏；永恆名字相同、姓氏不同的角色會共用一份。站主就有兩隻同名的小號，讀已學配方時不能分出是哪一隻。Mac 上看到的伺服器鍵是 `Unknown`。
- 其他按利潤排序的插件與挑選方式見 [配方利潤排序候選](addon-selection.md#配方利潤排序候選)。

## 14. Forever Market Intelligence

2026-12-04 解包核對 awakengaming 的 FMI 0.8.78（CurseForge 專案 ID `1826764`、檔案 ID `10004541`）。專案頁列 2026-12-03 發布，`FMI/FMI.toc` 列 `Interface: 16001`（Forever 1.60.1）及 `OptionalDeps: Auctionator`。包內介面字串為英文，沒有 `zhTW` 語系檔。功能依發佈包與作者說明核對，台服掃描回報見 [FMI 掃描卡在市場識別](#fmi-掃描卡在市場識別)。 [作者專案](https://www.curseforge.com/wow/addons/forever-market-intelligence) · [檔案 10004541](https://www.curseforge.com/wow/addons/forever-market-intelligence/files/10004541) · [0.8.78 發佈 ZIP](https://edge.forgecdn.net/files/10004/541/FMI-0.8.78.zip)

- **掃描與行情來源**。拍賣場開著時，預設依約 15 分鐘的共用冷卻呼叫 `C_AuctionHouse.ReplicateItems`。`/fmi scan` 可手動掃，`/fmi hub` 看來源與時間。讓 Auctionator 負責掃描時，用 `/fmi auto off` 停掉 FMI 自動掃描，保持 `/fmi capture on` 並以 Auctionator 的「慢速掃描模式」觸發複製掃描。FMI 會讀同一次掃描的逐筆結果。完整掃描保存的摘要包含最低一口價、掛單中位數，以及各變體在最低價以上 0%、5%、10%、25% 以內的累計掛單數與件數。本機趨勢依掃描日期累積。要重建逐價位件數，讀 `FMIDB.scans` 中完整且仍保有逐筆資料的同市場掃描，見[各來源的價階](auction-market.md#拍賣小幫手的價階與功能回報)。
- **Gold Maker 與 Deal Sniper**：Gold Maker 要求兩小時內的完整行情，按預算與風險評估賣庫存、買低轉賣、低於商店收購價買入和製造。拍賣方案還看抽成、押金、售出估計與需求證據。本機全掃提供掛價與供給，缺乏需求證據時，轉賣和製造建議會受限。Deal Sniper 要在拍賣場手動啟用，找到低價會提示，購買要按 `Buy` 與 `Confirm`，中間會重查掛單或報價。要在專業視窗把已學配方逐列按利潤排序，見 [CraftProfit Forever](#13-craftprofit-forever專業視窗內的配方利潤排序)。
- **撿漏與分解。** Deal Sniper 優先用同市場、同物品變體近 14 天各輪最低一口價的中位數，其次用社群行情參考價，再用近期完整快照的掛單中位數。本機累積的歷史供趨勢圖使用，撿漏基準由上述來源提供。缺需求證據的轉賣候選只標 `MAYBE`。0.8.78 的 Gold Maker 和 Deal Sniper 都無內建分解獲利估價。自製流程見 [台服拍賣買點插件](addon-development.md#台服拍賣買點插件)。
- **台服市場與帳本**：行情鍵是區域、伺服器名與角色陣營，主城和中立拍賣場所掃的行情可能進到同一鍵。跨陣營比價改查[分市場官方快照](auction-market.md#跨陣營價差)。`/fmi farm` 可看有效時間、金幣、經驗和掉落估值。交易帳本會讀可驗證的拍賣系統信件，無發票時只接受程式內兩個英文寄件者名稱，台服繁中退件或取消紀錄可能漏記。
- **Companion** 可上傳資料、下載社群行情與更新插件，需 64 位元 Windows 10 或 11 與 WebView2。遊戲內插件可在 macOS 使用本機行情。下載的 `FMI_Data.lua` 在登入或 `/reload` 時載入，行情時效以掃描觀測時間為準。玩家也可用網頁預覽並選擇上傳掃描。 [Companion 說明](https://fmi.therollermethod.com/features/companion) · [手動上傳](https://fmi.therollermethod.com/contribute)
- **0.8.78 的分享預設**依發佈包與官網隱私頁。拍賣掃描、匿名成交活動、打金摘要和配方材料四項預設開啟。從 0.8.76 升級時，匿名成交活動會重設為開啟一次，即使舊版曾關閉。匿名成交活動由 Companion 傳送售出郵件彙總，每個物品變體至少有三位貢獻者回報才採用。逐筆交易證據仍未開放。問新版預設時核對 `FMI.lua` 的 `db()`、`SETTINGS`、`TOGGLES` 及官網隱私頁。只想在本機使用時，在同步前用 `/fmi config` 分別關閉四項，或輸入 `/fmi share off`、`/fmi activity off`、`/fmi farmshare off`、`/fmi recipes off`，再用 `/reload` 寫入設定。先前上傳的資料可用原貢獻者金鑰所在的瀏覽器或 Companion 的 `My uploads` 管理。 [官網隱私頁](https://fmi.therollermethod.com/privacy) · [0.8.76 發佈 ZIP](https://edge.forgecdn.net/files/9971/691/FMI-0.8.76.zip) · [0.8.78 發佈 ZIP](https://edge.forgecdn.net/files/10004/541/FMI-0.8.78.zip)

### FMI 掃描卡在市場識別

2026-12-04 的台服部落畫面顯示 `/ Horde`，按 `Scan now` 時回報 `Waiting for WoW's market identity`。FMI 0.8.78 的 `liveMarket()` 以 `GetNormalizedRealmName()` 或 `GetRealmName()` 取伺服器名。永恆 11 月 20 日熱修後兩者會回傳空字串，當存檔及 Companion 也沒有可用的市場資訊，`startScan()` 就會在呼叫拍賣 API 前停止，`/fmi scan force` 也會走同一檢查。 [熱修後的 API 實測](https://github.com/Spotnick2/TitanLayer/issues/7) · [0.8.78 發佈 ZIP](https://edge.forgecdn.net/files/10004/541/FMI-0.8.78.zip)

可依本節的 Auctionator 複製掃描流程測試。FMI 接收其他插件的掃描事件時會直接建立掃描紀錄，沒有自己的 `startScan()` 檢查。等聊天出現 `Captured another addon's scan`，在 `Loaded prices` 看到行情後再 `/reload` 存檔。伺服器欄仍空白時，將該份行情當成本機觀測。繞過自掃描的流程已查程式碼，台服尚未實測成功。

### FMI 官網與社群行情

- **先核對公開市場**。依日期重開市場選單，比對區域、伺服器規則及陣營，回報掃描時間。2026-12-04 台灣時間約 16:58，物品研究、撿漏、打金排行都只列 `CAMWOW US1 Realm 7 PvE · Horde`，打金排行顯示該市場近 30 天無分享紀錄。若仍無台服 PvP 部落選項，現價改查[台服部落官方快照](auction-market.md#現價用哪個來源)。 [物品研究](https://fmi.therollermethod.com/research) · [撿漏](https://fmi.therollermethod.com/deals) · [打金排行](https://fmi.therollermethod.com/farming)
- **成交證據看資格與樣本**。物品研究選精確變體，例如絲綢 `4306:base`，核對完整快照、價階與歷史樣本數。`Sales Evidence` 顯示 `unknown` 時，將同時出現的 `0` 件回報為缺合格資料。方法頁以同一貢獻者的三份完整掃描估計流動，仍可能將撤單算成售出，也會漏掉兩次掃描間上架後立即賣掉的商品。每日估計至少要有 12 個區間、覆蓋 6 小時並橫跨 12 小時。撿漏榜的 `Moved 24h` 來自 Deal Sniper 的短間隔觀測，空白表示沒有可用估計。 [絲綢研究頁](https://fmi.therollermethod.com/research?market=2&item=4306%3Abase&days=30) · [方法說明](https://fmi.therollermethod.com/methodology) · [資料分享說明](https://fmi.therollermethod.com/privacy#quick-reads)
- **下載查版本與校驗值**。2026-12-04 查到 Addon 0.8.78 與 Companion 0.2.82。官網插件 ZIP 的 SHA-256 與下載頁一致，包內 `.toc` 和三個 Lua 檔與 CurseForge `10004541` 相同。官網標明當時的 Windows 安裝程式尚未做發行者程式碼簽署。安裝或更新前重新讀當版下載頁和版本說明。 [下載與 SHA-256](https://fmi.therollermethod.com/downloads) · [版本說明](https://fmi.therollermethod.com/release-notes)

## Polestar 裝備評分與屬性權重

2026-12-07 依台服繁中介面、Polestar 0.4.4.2 安裝檔與作者文件核對。查目前生效的權重和來源用 `/polestar gear`，查自動模式怎麼判專精用 `/polestar gear spec`。需要重現版本差異時，讀同版的 `Gear/Adjust.lua`、`UI/GearAdjust.lua`、`Gear/PawnStats.lua` 和 `Gear/Pawn.lua`。 [Polestar 裝備評分文件](https://polestar.guide/docs/contributors/architecture/gear)

- **直接調整內建專精。** 到「設定 → 解任務 → 獎勵與裝備 → 裝備建議 → 屬性權重 → 調整」，在視窗上方選要編輯的專精。輸入後按 Enter 或移開焦點即儲存。調整按職業與專精各自保存，有非零預設值的屬性會記成預設值的倍數，例如耐力從 0.5 調到 0.75 會記成 ×1.5。預設為零或新增的屬性則記輸入值。可用欄位旁的重置按鈕恢復單項，或用「恢復預設值」清除該專精的調整。
- **選擇生效方式。** 主畫面的「屬性權重」指定「懲戒」時固定用懲戒的調整。要跟著懲戒、防護切換，選「自動（天賦）」，它按目前天賦點數最多的專精套用各自的調整。若安裝了 Forever Leveling BiS 1.2.9 起的版本，且開著「已安裝時使用 Forever Leveling BiS」，自動模式會優先使用該插件的評分。要保留自動切換並使用 Polestar 自己的調整，就關掉這項整合。
- **匯入固定權重。** 進「管理自訂權重」，貼一行 Pawn v1 字串後按「匯入」。匯入目前職業時會直接選用這組權重，切天賦或升級後仍使用該組數字。要讓內建專精的調整生效，將主畫面的「屬性權重」改成內建專精或依上一點設成自動。匯入同職業、同名的字串會更新原有的權重。
- **從 AH 模型轉換。** 先依[懲戒騎練等屬性](class-gear-stats.md#懲戒騎練等屬性)用當前等級與天賦取 `auction_gear.py` 的 `weights`。手動調整若沿用力量為 1 的尺度，將該腳本的整組攻強當量權重除以 2，爆擊與命中仍按每 1% 填入。只調幾項時，其他欄位保留內建權重。用腳本的原始尺度匯入 Pawn 時，只有等級點數欄位要換單位，`CritRating = CRIT ÷ 14`、`HitRating = HIT ÷ 10`。通用法傷用 `SpellDamage`，限定神聖法傷用 `HolySpellDamage`，近戰武器秒傷用 `MeleeDps`。匯入後看回報的採用項數與略過項目。
- **插件說降級時，先對齊比較基準。** Polestar 提示框與無限副本手冊的 BIS 評分會比對實穿裝。AH 腳本摘要採最佳持有裝。用候選 JSON 的 `owned` 裡 `where=equipped` 核對實穿，同一部位兩種基準不同時，把各自的換裝差額寫清楚。再看插件採用的專精、權重和模型用途，依[換裝差額](class-gear-stats.md#智力力量與普攻換算)列出白字、法傷、續航與生存的取捨。

48 級懲戒單練、光之勇士 5/5 的範例。角色等級或配點變動時重算。此字串經 0.4.4.2 匯入程式驗證，13 項均採用。 [SixtySim 懲戒練等權重](https://sixtysim.com/guides/paladin/leveling/stats/)

```text
( Pawn: v1: "SixtySim Ret 48": Class=Paladin, Agility=0.914, Ap=0.94, Armor=0.007, CritRating=1.5065, HitRating=2.2727, HolySpellDamage=2.088, Intellect=2.037, MeleeDps=13.165, Mp5=2.952, SpellDamage=2.221, Spirit=1.314, Stamina=0.048, Strength=2 )
```

## Forever Leveling BiS 裝備評分

Timearc 的永恆裝備插件。用 `/bis` 依角色等級與專精排行各部位的任務獎勵、地城掉落、製造裝等來源，可對照實穿裝、裝備套組或其他比較基準，也有自訂權重。版本與功能以作者頁為準。 [CurseForge 專案](https://www.curseforge.com/wow/addons/forever-leveling-bis)

- **拍賣場評分。** v1.24.1、v1.24.0 與 v1.23.1 原版的「推薦購買」按角色實際等級評分，主天賦不比背包和銀行。主視窗的模擬等級與 AH 的「等級範圍」都不會改變評分等級。要比較身上、背包、銀行和信箱的最佳持有裝，先[檢查或套用 60 級評分修補](auction-score60.md)。
- **裝備與消耗品。** [v1.24.0](https://www.curseforge.com/wow/addons/forever-leveling-bis/files/10753649) 和 [v1.24.1](https://www.curseforge.com/wow/addons/forever-leveling-bis/files/10789627) 更新後請完整重啟遊戲。「推薦購買」分頁各自掃描，60 級開關只在「裝備」頁的角色選單。「消耗品」依所選角色的實際等級與專精推薦，選分身時裝備提示框和比較欄也以分身實穿為準。
- **跨職業 T0 套裝。** v1.24.0 起別職業的 T0 套效只計一半分數，60 級也有藍色警示。單件照算，遊戲套效不變。v1.24.1 另調整神聖評分與防護裝備特效，虔誠與魂鑄的取捨見[坦補整套改版對照](class-gear-stats.md#坦補整套改版對照)。
- **核對提示框分數。** 聖騎士先[核對提示框的升降級](class-gear-stats.md#核對提示框的升降級)，再依[本機等級評分](class-gear-stats.md#forever-leveling-bis-等級評分)重算。查 v1.16.2 的分數組成看 `Scoring.lua` 的 `ScoreParts`，查百分比顯示看 `Tooltip.lua` 的 `DeltaText`。
- **核對實際天賦點數。** 2026-12-07 查本機 v1.13.1，`Weights.lua` 的 `GetWeights` 依職業、專精、等級區間與武器配置選取預設模型或已選的自訂權重。`Hit.lua` 的 `ReadRanks` 只保留命中、防禦清單中的天賦，沒有依光之勇士實際點數重算智力權重。懲戒模型曾按光之勇士的機制調整。切換連結的雙天賦會切換插件專精和權重檔，光之勇士從 5/5 洗到 0/5 則仍用同一組權重，只要等級、專精、武器配置與權重檔相同。 [光之勇士權重更新紀錄](https://www.curseforge.com/wow/addons/forever-leveling-bis/files/9203540) · [插件評分 API](https://github.com/thunder426/ForeverLevelingBiS-API)
- **與 Polestar 一起用。** 依[自動模式的評分來源](#polestar-裝備評分與屬性權重)查哪組權重正在生效。保留 Polestar 的懲戒／防護自動切換與手動調整時，關掉「已安裝時使用 Forever Leveling BiS」，仍可開 `/bis` 查裝備來源。要核對兩套輸出，按[懲戒練等模型比較](class-gear-stats.md#懲戒練等模型比較)統一基準。

## Posty Forever 信箱插件

想一鍵領拍賣場金幣、批次收附件或快速寄材料給分身時，優先推薦 Posty Forever。這是 Postal 的永恆移植版。查各角色信箱還有哪些物品時，讀 [Syndicator 跨角色庫存](syndicator-inventory.md)。[作者專案](https://www.curseforge.com/wow/addons/posty-forever)

- 打開信箱按「收取全部」批次領金幣和附件。按住 `Alt` 再點同一顆按鈕，只領金幣，附件留在信箱。也能依郵件類型篩選或勾選指定郵件。貨到付款（COD）及 GM 郵件由玩家手動處理。
- 寄信時從通訊錄選分身或最近寄過的收件人，通訊錄支援永恆的角色姓氏。
- 在 CurseForge 選 WoW Forever 並搜尋 Posty Forever。手動安裝時把 ZIP 裡的 `Posty_Forever` 資料夾放到 `_forever_/Interface/AddOns/`，再重開遊戲。
- 2026-12-05 核對 `1.0.15` 發佈頁與 ZIP。發佈頁標示 Forever `1.60.1`，主 `.toc` 列 `Interface: 16001`，`locale/Localization.lua` 的繁中按鈕為「收取全部」。操作依作者說明與套件程式碼核對，尚未在台服遊戲內實測。安裝或更新時重查目前的 Forever 發佈檔。[1.0.15 發佈頁](https://www.curseforge.com/wow/addons/posty-forever/files/9847401)

### 快速附加

1. 打開信箱，點視窗右上角關閉鈕旁的向下箭頭，開啟 Posty 選單。確認「快速附加」（QuickAttach）已勾選。這項預設啟用，滑鼠移到該列可選要掃描哪些背包。
2. 切到寄信分頁，分類圖示在信箱視窗右側。滑鼠移到圖示會顯示「布料」、「草藥」或「金屬與石頭」等名稱。左鍵點分類，會依剩餘附件格加入該類可寄材料。確認附件後手動寄出。
3. 右鍵點分類圖示可設定「預設收件者」。之後左鍵點同一分類會填入該角色名，並取代收件欄原有的名字。

設定入口、分類與繁中用語依 Windows 安裝的 `1.0.15` 中 `core/Core.lua`、`modules/QuickAttach.lua` 和 `locale/Localization.lua` 核對。[作者的寄信介面示意圖](https://media.forgecdn.net/attachments/2205/583/02_send_mail_tour-png.png)

## DungeonsForever 與 Auctionator 專業衝等操作

遊戲內的完整掃描、自動選路、缺料處理及匯入步驟見 [專業衝等操作](profession-addon-workflow.md)。

### 常見狀況

掃描、選路、同步及匯入問題見 [專業衝等常見狀況](profession-addon-workflow.md#常見狀況)。

## 選用時的功能分工

| 想補足的能力 | 優先比較 |
| --- | --- |
| 升級時看屬性與忘記學的技能 | GnomeLevelUp；與目前整合 UI 的技能提醒比較。 |
| 決定下一個任務與練等順序 | RestedXP／Polestar；先核對 Forever 指南、陣營與免費範圍。 |
| 看碼頭或飛船塔通往哪裡 | **Shortest Path Forever**：全圖上指到碼頭就畫出[跨海弧線](#跨海航線弧線推薦)。 |
| 決定如何到目的地 | Shortest Path Forever；附近服務查詢另核對 QuestieDB。 |
| 更醒目的畫面內目標 | Waypoint UI；先試目前導航來源已有的箭頭。 |
| 分類背包及查其他角色庫存 | Baganator＋Syndicator；和整合背包、BagSync／Account Overview 逐項比較。只要 agent 讀庫存時單裝 Syndicator。 |
| 姓名板、任務怪與仇恨顏色 | Platynator／Plater／Threat Plates／整合 UI 選主要來源。 |
| 讀任務劇情 | Immersion；同步檢查自動接交設定。 |
| 便利功能、地圖資訊、地城行前查詢 | 分別評估 Leatrix Plus、Leatrix Maps、DungeonJournal／DungeonsForever，按模組關閉重複功能。 |
| 書籍、睡袋任務與收藏查詢 | DungeonsForever＋探索模組；與 HandyNotes 的書籍／地圖標記逐項比較，先核對目前角色的進度。 |
| 專業衝等步驟、材料缺口與成本 | DungeonsForever＋專業模組＋Auctionator；先取得完整行情，再核對目標技能、配方與庫存。 |
| 拍賣行情與材料採買 | Auctionator；背包／跨角色庫存插件另負責已有物資。 |
| 遊戲內估價、撿漏與打金紀錄 | [Forever Market Intelligence](#14-forever-market-intelligence)；按同市場行情與需求證據判讀建議。 |
| 找出哪些配方有賺、按利潤排序 | CraftProfit Forever；其他候選見 [配方利潤排序候選](addon-selection.md#配方利潤排序候選)。行情來源仍以 Auctionator 完整掃描為主。 |
