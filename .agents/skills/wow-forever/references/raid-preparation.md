# 首批團本開荒與備戰

台服 2026-12-02 查證。詢問開放日期、門任、首領機制或裝備物資時，先看當期公告和熱修。開放後用同版實戰與戰鬥紀錄核對轉階血量、施放順序、抗性需求與掉落，再更新打法。分別標明公告、開發者訪談、永恆客戶端、永恆玩家實測、經典版參考與備戰估算。將連結放在所支持的段落，影片附時間點，任務與物品用永恆版本的 ID。物品效果遇到分歧時，比對當前遊戲內提示、Battle.net 台服物品 API 與比 API 資料更新的熱修，記錄查證日期。

公會網站的攻略與可編輯物資預設在 [團本備戰清單](../../../../raid/index.html)。物資預設用 `raid/model.mjs`，估價沿用台區 PvP 部落 113 號價階。回報現價時另查[拍賣行情](auction-market.md#現價用哪個來源)。

## 開放與開荒

首批團本於台灣時間 2026-12-10（四）07:00 開放，皆要求 60 級。暴雪目前規劃台服每週四 07:00 重置。 [暴雪台服開放與重置公告](https://news.blizzard.com/zh-tw/article/24320506/12-10)

| 團本 | 已知內容 | 開荒安排 |
| --- | --- | --- |
| 地深獸穴 | 10 人、8 王。海加爾山、冬泉谷、黑喉要塞三個入口。前五王各掉一塊碎片。重鑄看守者胸針（Brooch of the Wardens，`277136`）需足夠的看守者（The Watchers，`2819`）聲望，用來開沃達納爾牢獄內門。 | 先約集合入口、分配碎片、以打前五王為目標。聲望等級門檻與完整刷法待確認。 [暴雪前瞻 0:53](https://www.youtube.com/watch?v=SiSLScfbQmQ&t=53s) · [看守者胸針提示](https://metabot.gg/zh_TW/wow-forever/items/brooch-of-the-wardens) · [看守者聲望](https://foreverdb.net/reputation/the-watchers) |
| 海加爾山之巔 | 20 人、13 王。諾達希爾附近入場，開場遠古守衛，之後有多條路線。 | 先開污化丘陵、永恆山峰飛點，安排打斷、驅散、接怪與替補。客戶端有酸池、重力井和靈魂等技能線索，路線與逐王細節待實戰。 [暴雪總覽](https://news.blizzard.com/zh-tw/article/24303009) · [阿莫比飛點地圖](https://wowamobi.com/map) · [客戶端首領資料](https://umbralmarket.com/forever/guides/hyjal-summit) |
| 奧妮克希亞巢穴 | 40 人、1 王、三階段。入口在塵泥沼澤，所有成員要把龍火護符放在背包。 | 先核門任，再排主坦、防恐與幼龍分工，準備火抗。 [暴雪總覽](https://news.blizzard.com/zh-tw/article/24303009) |

## 台服版本與資料核對

12/2 讀台服 TACT `wowf`，正式客戶端為 `1.60.1.71139`。以下 Battle.net API 用 `static-forever-tw` 與 `locale=zh_TW`。端點呼叫方式見[本機查詢工具](battlenet-local-tools.md)。

| 核對項目 | API 與證據 |
| --- | --- |
| 地深獸穴名單 | `/data/wow/achievement/62035` 的 `criteria.child_criteria` 有 8 場。對照正式客戶端的深淵征服者與條件樹 `230799`，繁中名稱一致。 [永恆英文名單](https://umbralmarket.com/forever/guides/barrow-deeps#bosses) |
| 海加爾山之巔名單 | `/data/wow/achievement/62034` 的 `criteria.child_criteria` 有 13 場。對照正式客戶端的荒野征服者與條件樹 `230811`，繁中名稱一致。 [永恆英文名單](https://umbralmarket.com/forever/guides/hyjal-summit#bosses) |
| 看守者內門 | `/data/wow/reputation-faction/index` 的 `2819` 為「看守者」。`/data/wow/item/277136` 的 `preview_item.description` 指向沃達納爾牢獄。重鑄條件以暴雪前瞻與上線可見的聲望提示核對。 |
| 奧妮克希亞門任 | `/data/wow/quest/{id}` 核對 `4903`、`4974`、`6569`、`6601`、`6602`，最後一步獎勵的護符 ID 為 `16309`。 |
| 裝備與消耗品 | `/data/wow/item/{id}` 的 `preview_item.stats`、`preview_item.spells` 核對護符 `16309`、火防 `13457`、常用精煉 `13510`～`13513`、區域精煉 `274273`～`274276` 及下列消耗品。野火斗篷與龍人之盾明細回 404，改從同版資料站和玩家掉落紀錄核對。 |

傳承條件可證明名單，出場順序、技能觸發、掉落與抗性門檻等開放後驗證。公開團本頁把名單放在可展開區塊。 [正式客戶端成就表 CSV](https://wago.tools/db2/Achievement/csv?build=1.60.1.71139&locale=zhTW) · [正式客戶端條件表 CSV](https://wago.tools/db2/CriteriaTree/csv?build=1.60.1.71139&locale=zhTW)

## 開放前查插件與客戶端

- 問裝什麼能讓助理**現在**多一個參考來源時，直接查 `_forever_/Interface/AddOns` 內已裝插件的 `.toc` 和資料檔。未安裝的插件可從作者的發佈頁取得指定版本 ZIP，在暫存位置唯讀檢視，或查同一版的公開原始碼。查資料本身無需進遊戲或安裝。 [插件版本辨識](addon-maintenance.md#查證版本與相容性)
- 比對套件實際內容、資料來源與版本。靜態攻略可能沿用舊版機制。DBM 是戰鬥警示，查證時要找到對應團本模組，並核對它在 Forever 啟用的事件與計時。插件各版本的覆蓋範圍用下表當定位線索，下次查證時重看當期套件。

| 12/2 查證的插件 | 可查資料與位置 |
| --- | --- |
| 無限副本手冊 DungeonsForever 2.2.9 | `Core/RaidUI.lua` 的 `RU.DETAILS` 只有黑龍首領詳情。`Core/Data/zhTW/Data_DungeonGuide.lua` 仍寫 65%／40% 的經典版轉階。`RaidUI.lua` 的 `unlockAt` 是寫在插件裡的日期設定，台服開放時刻查暴雪公告。 [DungeonsForever 發佈檔](https://www.curseforge.com/wow/addons/dungeonsforever/files/9951663) |
| ForeverDB 0.81.1 | `/fdb december` 可按角色查龍火護符、相關任務進度與團本鎖定。公開 ZIP 的 `ForeverDB/Data/Raids.lua` 有兩座新團本的 21 個首領名，技能 `ab` 與掉落 `loot` 都是空表。 [ForeverDB 發佈檔](https://www.curseforge.com/wow/addons/foreverdb/files/9961174) |
| DBM – Forever and Vanilla `r837` | 公開套件有奧妮克希亞模組，地深獸穴與海加爾山之巔當時沒有專用首領模組。 [DBM 模組目錄](https://github.com/DeadlyBossMods/DBM-Vanilla/tree/r837/DBM-Raids-Vanilla) |

- **法術線索**：按台服 `wowf` build 取 `locale=zhTW` 的 `SpellName` 與 `Spell` CSV，以 `ID` 對照 `Name_lang`、`Description_lang`、`AuraDescription_lang`。同名法術可能有多個 ID。例：`1.60.1.71139` 的安娜拉‧冰風「晦影印記」`1271352` 在光環欄寫觸碰虛無會立即死亡，「奇異點」`1293989` 在說明欄寫墜入會立即死亡。法術記錄可引用為正式客戶端線索，實際有無施放、轉階、週期與傷害等台服實戰驗證。看到傷害類型也不能直接推算抗性門檻。 [繁中法術名稱表](https://wago.tools/db2/SpellName/csv?build=1.60.1.71139&locale=zhTW) · [繁中法術說明表](https://wago.tools/db2/Spell/csv?build=1.60.1.71139&locale=zhTW)
- **聲望線索**：地深獸穴的無瑕貓頭鷹雕像 `275985` 觸發任務 `97267`。兩份永恆任務資料都列完成後給 **1,500 看守者聲望**。目前可作為團本內的聲望來源線索，實際取得方式、能否重交及重鑄胸針的聲望等級仍待台服驗證。 [Wowhead 永恆繁中任務](https://www.wowhead.com/forever/tw/quest=97267/unsullied-owl-statuette) · [Icy Veins 任務與版本紀錄](https://db.icy-veins.com/wow-forever/quests/97267)

## 阿莫比副本資料

12/2 核對，阿莫比副本庫採永恆客戶端 `1.60.1.71037` 與伺服器修正，台服 TACT 回 `1.60.1.71139`，官方副本手冊索引仍空。阿莫比可查入口、地形與技能說明。地深獸穴與海加爾山之巔目前是公告摘要。黑龍頁的首領位置、施放邏輯、血量條件和未採樣掉落採經典版 1.12 參考。核對既有地城掉落時優先看標有永恆擊殺或掉落次數的紀錄，例如黑上的野火斗篷。 [阿莫比副本資料](https://wowamobi.com/dungeons) · [阿莫比黑龍頁](https://wowamobi.com/dungeons/249) · [野火斗篷掉落](https://wowamobi.com/items/12905)

## 奧妮克希亞門任與已知機制

- **部落門任**：荒蕪之地卡加斯「鮮血與雷霆」→ 黑石塔下層「高圖斯的命令」`4903`（公告寫「督軍的命令」）→ 奧格瑪伊崔格與索爾接「為部落而戰！」`4974` → 黑石塔**上層**雷德·黑手 → 淒涼之地雷克薩與西瘟疫之地米蘭達 → 「黑龍幻象」`6569` 在黑上收 20 個黑色龍裔的眼球 → 用龍形護符見艾博斯塔夫 → 塔納利斯、冬泉谷、悲傷沼澤三個顱骨試煉完成再接濕地試煉 → 「晉升……」`6601` 回雷克薩 → 「黑龍勇士之血」`6602` 到黑上找達基薩斯將軍取血 → 雷克薩交任領龍火護符。黑上先找有晉升印章的人開門。聯盟走黑石深淵溫德索爾與暴風城揭露事件，最後同樣打黑上達基薩斯。 [暴雪雙陣營流程](https://news.blizzard.com/zh-tw/article/24303009) · [高圖斯的命令](https://www.wowhead.com/forever/tw/quest=4903) · [永恆雷德任務](https://www.wowhead.com/forever/quest=4974/for-the-horde) · [黑龍幻象](https://www.wowhead.com/forever/quest=6569/oculus-illusions) · [黑龍勇士之血](https://www.wowhead.com/forever/tw/quest=6602) · [門任詳細位置](https://www.wowhead.com/forever/guide/raids/onyxias-lair-attunement-guide)
- **三階段與深呼吸**：暴雪公告確認有三階段、強火傷並建議堆火抗。Kris Zierhut 受訪確認保留經典架構、修正深呼吸，持續傷害效果下也會正常施放。舊攻略的 65%／40% 轉階屬經典版參考。永恆客戶端有額外吐息、熔岩與召喚守衛相關法術記錄，是否出現、由誰施放與觸發條件等實戰驗證。團長可先分配接怪和防恐。 [暴雪公告](https://news.blizzard.com/zh-tw/article/24303009) · [開發者原訪談](https://mein-mmo.de/en/after-a-tour-with-blizzard-through-wow-forever-i-am-even-more-excited-about-classic-plus,1593843/4/) · [永恆客戶端技能比對](https://umbralmarket.com/forever/guides/onyxias-lair/onyxia)
- **火抗換裝**：主坦、副坦優先。龍火護符 `16309` +15、黑上烈焰衛士艾博希爾的野火斗篷 `12905` +20、披風火抗附魔 `13657` +12，合計 47。強效附魔 `25081` +15，視材料價選擇。暴雪建議準備火抗，確切門檻待實戰。換裝後比較血量、防禦與仇恨。 [護符](https://www.wowhead.com/forever/tw/item=16309) · [披風屬性與永恆掉落紀錄](https://wowamobi.com/items/12905) · [披風火抗](https://www.wowhead.com/forever/tw/spell=13657) · [披風強效火抗](https://www.wowhead.com/forever/spell=25081)

## 裝備、附魔與首晚物資

- **裝備**：從高等地城藍裝補缺。坦克先看盾牌、耐力、護甲、防禦，再補仇恨。防騎可在黑上追龍人之盾，配裝見[防騎魂鑄與防禦散件](class-gear-stats.md#防騎魂鑄套與團本前配裝)。物理輸出先補武器和命中，法系看法傷和命中，治療看治療量與續航。
- **附魔**：鞋子速度 `289559` +8%。坦裝可在胸、腿或手用蠻皮護甲片 `279258`，+4 防禦技能、+10 耐力。聖騎士的頭與腿依[頭腿附魔](class-gear-stats.md#頭腿附魔)選。黑龍火抗附魔先放在能換的披風上。兩座新團本的冰霜、自然、暗影抗性需求等實戰紀錄。 [鞋子速度](https://www.wowhead.com/forever/item=289559/enchant-boots-speed) · [蠻皮護甲片](https://www.wowhead.com/forever/item=279258/wild-leather-armor-kit)
- **每人一晚 2～3 小時估量**：料理 10 份、厚符文布繃帶 `14530` 10 條、極效治療藥水 `13446` 5 瓶，另帶職業材料。治療與耗藍職加極效法力藥水 `13444` 8～10 瓶，補師另帶法力之油。物理用貓鼬或力量藥劑，法系用強效秘法藥劑與巫師之油。貓鼬與常用油持續 30 分鐘，估 6～8 次用量；油按物品充能數換算瓶數。台服 `preview_item.spells` 核對貓鼬 `13452`、強效秘法 `13454`、次級法力之油 `20747`、巫師之油 `20750`、沙漠肉丸子 `20452`、大魚片 `13934`、日昇歐姆蛋 `238639`。其他料理見[永恆料理增益](public-data-sources.md#料理增益與職業選擇)。繃帶與治療藥水的回復量依暴雪 12/1 熱修提高 25%，此次官方物品 API 的回復量仍為熱修前提示。 [暴雪 12/1 熱修](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-december-1-2026)
- **黑龍火防**：強效火焰防護藥水 `13457` 一般 5 瓶、坦克 8～10 瓶。吸收 1,950～3,250 火傷，持續與冷卻皆為 2 分鐘，靠近預期火傷的時間再喝。配方與精煉見[後期煉金](endgame-crafting.md#煉金)。
- **世界增益**進入團本會消失。團隊分工優先安排職業增益、驅散、打斷、防恐與副坦。 [暴雪 11/23 熱修](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-december-1-2026)
