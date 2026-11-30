# 公開資料來源與官方 API

查證日期：2026-11-13（Asia/Taipei）。以下是當日快照，用來規劃網站資料整合與回答「哪裡查得到」。每項標註可信度：

- **官方文件**：Blizzard 開發者入口或官方頁面寫明。
- **社群實測**：Blizzard 未文件化，來自開發者論壇與第三方函式庫的探測，可能無預警變動。
- **本次實測**：查證當日直接請求取得的結果。

寫進網站或回答「目前」狀態前，先依[重新查證](#重新查證)重跑對應項目，並在網站資料中保留來源與日期。

## 依需求選來源

| 需要的資料 | 首選來源 | 備援與限制 |
| --- | --- | --- |
| 目前客戶端版本 | [TACT 版本伺服器](#客戶端版本與資料表) | wago.tools builds |
| 物品名稱、品質、圖示（繁中） | [客戶端資料表](#客戶端版本與資料表)、[官方物品 API](battlenet-api.md#實測結論)、[Wowhead](#wowhead-永恆繁中) | 客戶端 `ItemSparse` 只有約六成物品；官方 `item`／`media/item` 有 zh_TW 名稱與圖示，但約四成拍賣物品回 404，Wowhead 補剩下的 |
| 物品加成、料理效果、穿戴與技能需求 | 官方物品 API：`forever_api.py get /data/wow/item/{id}` 的 `preview_item` | 先於 wiki 與經典版資料。2026-11-25 wiki 資訊框寫粗鐵魚竿 +10，API 是 +20；烤魷魚在永恆是致命一擊 +1%。推薦煮來賣之前，跟同效果的便宜料理比。404 時改用 Wowhead 永恆提示框 |
| 地名（台服譯名） | `forever_api.py --locale zh_TW get /data/wow/quest/area/index`，用 `en_US` 同一個 ID 對照 | 插件譯名不一定是官方譯名：Riverglades（16591）官方是「大河林地」，插件寫「河林」。陣營名查 `reputation-faction/{id}`：Powderfuse（2827）官方是「火線」。港口、湖泊等小地名不在 `quest/area/index`，查[客戶端資料表](#客戶端版本與資料表) `AreaTable` 的 enUS／zhTW 同 ID（例：16727 Powderfuse Port＝火線港、1112 Jademir Lake＝加德米爾湖）。都查不到時寫原文 |
| 專業配方、技能點、材料 | [官方專業 API](battlenet-api.md#配方材料與產量核對)、客戶端資料表 | 已核對的名稱、成品、材料與固定產量可採官方值。工程區間保留上下限，材料缺漏以客戶端 `SpellReagents` 補齊。技能變色門檻沿用客戶端或插件，學費與訓練師沿用既有來源 |
| 拍賣行情 | [官方拍賣 API](battlenet-api.md#拍賣場) | 部落現價、插件掃描與阿莫比分陣營價見[行情來源](auction-market.md) |
| 角色等級、裝備、專業 | [官方角色 API](battlenet-api.md#角色與公會) | Lv10 以上且登出後才出現 |
| 公會成員 | 官方公會 roster | 中文公會名直接當 slug 可查（2026-11-18 實測「黎明之劍」） |
| 任務內容與獎勵 | [官方任務 API](battlenet-api-coverage.md#端點實測表) | 有 zh_TW 標題、需求與獎勵；沒有 NPC 位置 |
| 某等級、陣營、職業拿得到的任務獎勵裝備 | `scripts/quest_rewards.py`（讀本機 DungeonsForever 與 QuestieDB，見[任務獎勵反查](#任務獎勵反查)） | 官方 API 只能從任務查獎勵，不能從等級反查 |
| 魚名、釣區、漁獲用途 | [WOWF.IO 釣魚漁獲](https://wowf.io/tw/professions/fishing/catch) | 從魚種找到物品 ID，再用台服名稱和永恆配方、任務補核，見[釣魚漁獲來源與用途](#釣魚漁獲來源與用途) |
| 各區釣魚漁獲率 | [GoldScout 釣點](https://wowgoldscout.com/fishing)（只收永恆玩家拾取） | 整區全天平均，魚群與開放水域不分；判讀見[練等頁釣魚分頁](profession-planner-site.md) |
| 掉落、NPC 位置 | 無官方來源（副本手冊 API 為空）；Wowhead 永恆物品頁、[插件群眾回報](#遊戲內插件收集)，掉率實測看 GoldScout `/item/{id}` | 經典版資料只能標示為參考 |
| 誰在賣（NPC 商人） | 瀏覽器開 [Wowhead 永恆](#wowhead-永恆繁中)物品頁，讀內嵌的 `sold-by` 清單：`react[1]` 為 1 是部落可用，`location` 是區域 ID，`cost` 是每份銅價、`stack` 是一份幾個 | 官方物品 API 的 `purchase_price` ÷ `purchase_quantity` 可核對價格。先挑同一處有部落拍賣場的商人 |
| 飛行點（鳥點）、船與飛船 | [MetaBot 永恆飛行點](https://metabot.gg/en/wow-forever/flight-paths)（讀客戶端資料，2026-11-28 核對 build `1.60.1.71037` 共 67 個，含海加爾山／大河林地新增 5 個）、[classicwowforever 航線圖](https://classicwowforever.com/boats-and-zeppelins/)；遊戲內看 [Shortest Path Forever](addon-feature-guide.md#跨海航線弧線推薦) | **切勿混用《浩劫與重生》（4.0+）鳥點與座標**。例：西瘟疫之地無部落鳥點、**亡靈壁壘在永恆沒有飛行管理員**（最近的部落鳥點要跑回幽暗城 `63.1, 48.3` 或南下塔倫米爾 `60.2, 18.8`）；東瘟疫之地聖光之願禮拜堂的部落鳥點在 `70.4, 47.6`（非 4.0 後的 `80.2, 57.0`） |
| 伺服器人口 | 無官方來源；插件抽樣 | 只代表被看到的角色，適合看比例 |
| 官方公告 | [台灣新聞頁](#官方新聞與論壇) | 未找到 RSS／JSON |
| 藍帖、BUG 回報 | 台灣官方論壇 JSON／RSS | Discourse 標準端點 |

## 釣魚漁獲來源與用途

[WOWF.IO 釣魚漁獲](https://wowf.io/tw/professions/fishing/catch)列出漁獲、釣區和用途分類，也收錄箱子、水元素材料等副產物。以魚種的物品頁或配方材料連結查 ID。只有名稱時，先用該名稱、異名或英文名找永恆物品頁，再與庫存的物品 ID 核對。目錄讀不到或缺項時，查 Wowhead 永恆的物品和釣區資料。

回報名稱以台服遊戲連結或 `forever_api.py get /data/wow/item/{id}` 的 `zh_TW` 名稱為準，API 缺項時用 Wowhead 永恆繁中。相同 ID 的譯名合併辨識，例如 WOWF.IO 的[生鮮的日鱗鮭魚](https://wowf.io/tw/items/13760)就是台服的「新鮮的陽鱗鮭魚」。用途欄適合找線索，再用永恆的配方材料、成品或任務需求核對。任務能否接取依台服目前的內容階段判斷。漁獲頁的售價是賣商人的價格，查拍賣場用[現價來源](auction-market.md#現價用哪個來源)。

下表台服名稱經 2026-11-26 的 Battle.net API 核對。火鰭鯛、石鱗鰻、電鰻在 API 都列為商品／其他，盤點時以物品 ID 對照漁獲資料。

| 物品 ID | 台服名與辨識線索 | 取得區域舉例 | 主要用途 |
| --- | --- | --- | --- |
| `6289` | 新鮮的長嘴泥鰍 | 西部荒野、暴風城等淡水 | 烹飪製作[長嘴泥鰍](https://www.wowhead.com/forever/tw/spell=7753) |
| `6359` | 火鰭鯛 | 貧瘠之地、濕地等沿岸 | 煉金製作[火焰之油](https://www.wowhead.com/forever/tw/spell=7837/火焰之油) |
| `8365` | 新鮮的銀頭鮭魚，WOWF.IO 列「生鮮的銀頭鱒魚」 | 荊棘谷、奧特蘭克山脈等內陸水域 | 烹飪製作[銀頭鮭魚](https://www.wowhead.com/forever/tw/spell=20916/銀頭鮭魚) |
| `13422` | 石鱗鰻 | 荊棘谷、塔納利斯等沿岸 | 煉金製作[石鱗魚油](https://www.wowhead.com/forever/tw/spell=17551/石鱗魚油) |
| `13757` | 電鰻，WOWF.IO 也可能顯示 Lightning Eel | [菲拉斯、東瘟疫之地等內陸水域](https://www.wowhead.com/forever/tw/item=13757) | [工匠令狀 - 電鰻](https://www.wowhead.com/forever/tw/quest=9206/工匠令狀-電鰻)的任務物品 |
| `13760` | 新鮮的陽鱗鮭魚，WOWF.IO 列「生鮮的日鱗鮭魚」 | [菲拉斯、辛特蘭等內陸水域](https://www.wowhead.com/forever/tw/item=13760) | 烹飪製作[水煮陽鱗鮭魚](https://wowf.io/tw/recipes/cooking/18244) |

## 料理增益與職業選擇

問「某職業或天賦該吃什麼料理」時，用客戶端資料表查充分進食效果。永恆改過不少料理，經典版資料不能直接套用。

1. `ItemXItemEffect`（`ItemID` → `ItemEffectID`）對 `ItemEffect.SpellID`，得到進食法術。
2. 用 `SpellEffect` 找進食法術觸發的增益（`EffectTriggerSpell`，或 `Effect` 6 的光環）。數值在 `EffectBasePointsF`，增益文字在 `Spell.Description_lang`／`AuraDescription_lang`（`locale=zhTW`）。法傷料理的增益共用 `1249520`；增益的數值寫成 1 時，真正的數值在進食法術的效果 1，近戰料理也一樣。光環種類：`99` 攻擊強度、`29` 屬性（`EffectMiscValue_0` 0 力量、1 敏捷）、`290` 致命一擊率。
3. 需要等級用 `ItemSparse.RequiredLevel`。只用增益文字搜尋時，「充分進食」能抓到大部分的增益。
4. 要鐵爐還是營火：找 `SpellEffect` 中 `Effect` 24、`EffectItemType` 是成品的配方法術，用 `SpellCastingRequirements.RequiresSpellFocus` 對 `SpellFocusObject`（`4` 烹飪用火、`2257` 鐵爐）。鐵爐的取得與冷卻見練等頁 `#fishing` 的「魚貨怎麼賣」。
5. Windows 用 `python -I` 讀這些 CSV 時，`PYTHONIOENCODING` 會被忽略，繁中印到終端機會變亂碼；結果寫成 UTF-8 檔再讀。

2026-11-28（build 1.60.1.71139）的法傷料理如下。永恆沒有只加神聖或其他單一法術系的料理；法傷對所有法術系都有效，所以加法傷就等於加神聖傷害。充分進食一次只能有一種。

| 料理 | 物品 ID | 需要等級 | 效果 |
| --- | --- | --- | --- |
| 彩鰭魚 | `5095` | 5 | 法傷 +1 |
| 烤鼠尾魚 | `21072` | 10 | 法傷 +4 |
| 鹽水海鮮燉湯 | `274971` | 25 | 法傷 +14（永恆新增） |
| 美味鼠尾魚 | `21217` | 30 | 法傷 +7 |
| 斑點黃尾魚、夜鱗魚湯 | `6887`、`13931` | 35 | 法傷 +22 |
| 烤鮭魚、燉龍蝦 | `13935`、`13933` | 45 | 法傷 +28 |
| 日昇歐姆蛋 | `238639` | 55 | 法傷 +25、治療 +55、耐力 +10（永恆新增） |

同一 build 的近戰料理（攻強、力量、敏捷、致命一擊）。「煮法」是配方要求的設施。

| 料理 | 物品 ID | 需要等級 | 效果 | 煮法 |
| --- | --- | --- | --- | --- |
| 銀頭鮭魚 | `8364` | 25 | 攻強 +20 | 營火 |
| 熊胸肉、白牙豬肉 | `250074`、`274976` | 25 | 力量 +10（永恆新增） | 營火 |
| 熱狼排、大碗鱷魚燉肉、香烤獅肉 | `13851`、`20074`、`3728` | 25 | 敏捷 +10 | 營火 |
| 煮熟的光滑大魚 | `13927` | 35 | 攻強 +30 | 營火 |
| 水煮陽鱗鮭魚 | `13932` | 35 | 攻強 +40 | 鐵爐 |
| 美味鹿肉小漢堡 | `250065` | 35 | 力量 +15（永恆新增） | 營火 |
| 叢林大雜燴、嫩狼肉排 | `12212`、`18045` | 35 | 敏捷 +15 | 營火 |
| 烤魷魚、煙燻鱸魚 | `13928`、`13929` | 35 | 致命一擊 +1% | 鐵爐 |
| 大魚片 | `13934` | 45 | 攻強 +40 | 鐵爐 |
| 沙漠肉丸子、熊肉普切塔、清蒸鹿肉排 | `20452`、`250070`、`250071` | 45 | 力量 +20（後兩項永恆新增） | 鐵爐 |
| 胡椒側腹肉排、迅擊肉排 | `250069`、`250072` | 45 | 敏捷 +20（永恆新增） | 鐵爐 |

- 另有同名的嫩狼肉排 `287973`（敏捷 +15）與烤魷魚 `287974`（致命一擊 +1%），需要等級 1，沒有配方，來源未查。用名稱搜尋拍賣場時兩者可能混在一起。
- **懲戒聖騎練等**：聖騎 1 力量等於 2 攻強，力量 +15 等於攻強 +30。40 級左右，攻強 +30 約讓武器秒傷 +2.1，致命一擊 +1% 約多 1% 傷害（加上復仇天賦也不到 1.5%），所以先吃攻強。這是估算，還沒實測。
- **冬魷魚**：GoldScout 永恆實測，開放水域每次收竿的機率塔納利斯 8.4%（21,390 次）、艾薩拉 7.8%、菲拉斯 0.7%，荊棘谷約 0%（2026-11-30 查）。

- **防護聖騎**：仇恨主要來自神聖傷害（奉獻、神聖之盾、正義聖印、懲罰光環），正義之怒會再放大，所以法傷料理可以加仇恨。這是經典版的機制，永恆的天賦和技能係數還沒逐條核對。數值不大，掉坦風險高時改吃耐力料理。
- 練等頁 `#fishing` 的「練烹飪、吃料理」列了部分料理，給玩家看；這張表才是技能內的對照。

## Battle.net API（永恆）

官方開發者入口到 2026-11-18 仍只有 Retail 與 Classic 的文件，永恆的 namespace、ruleset、角色、公會、拍賣與官方指南重點見 [Battle.net API（永恆）](battlenet-api.md)。設定憑證與執行查詢見 [本機查詢工具](battlenet-local-tools.md)，端點狀態與排程探測見 [端點實測](battlenet-api-coverage.md)。

速記：

- Token 用 client credentials，主機 `https://tw.api.blizzard.com`、`locale=zh_TW`；namespace 是 `static-forever-tw`、`dynamic-forever-tw`、`profile-forever-tw`。
- 永恆沒有 realm，改用 ruleset；角色以 `{name}-{surname}` 查詢，要 Lv10 以上且登出後才有資料。
- 拍賣在 `/data/wow/ruleset/{id}/auctions/{houseId}`，亞服 PvP 部落是 113；單間端點只有不能堆疊的物品，能堆疊的在 `/commodities`，清單 key 是 `auctions`。
- 專業、配方、物品、物品圖示、搜尋、任務都有 zh_TW 資料；副本手冊是空的。

## 客戶端版本與資料表

可信度：本次實測（2026-11-13）。

- 版本：`http://{region}.patch.battle.net:1119/wowf/versions` 以 `|` 分隔，`VersionsName` 欄是版本號。產品代碼 `wowf` 與安裝根目錄 `.build.info` 的 Product 相同。當日各區皆為 `1.60.1.70938`。
- [wago.tools](https://wago.tools/)：`https://wago.tools/api/builds` 的 `wowf` 陣列列出歷次版本與建立時間（當日 `70938`、11/10 `70888`、11/07 `70862`）。
- 資料表 CSV：`https://wago.tools/db2/{表名}/csv?build={版本}&locale=zhTW`。例如 `ItemSparse` 的 `Display_lang` 是繁中物品名，物品 19019 為「雷霆之怒，逐風者的祝福之劍」。
- 專業相關資料表：`SkillLine`（專業）、`SkillLineAbility`（配方所屬專業，以及 `MinSkillLineRank`、`TrivialSkillLineRankLow`／`High` 技能點）、`ItemSparse`／`Item`（成品與材料）。材料與成品的對應在法術相關資料表，欄位依當版 schema 確認。
- 物品覆蓋率（2026-11-18，build `70938`）：`ItemSparse` 19,325 列，`Item` 32,008 列。部落拍賣場完整掃描的 2,803 件物品只有 1,633 件在 `ItemSparse`，其餘的名稱由伺服器下發，要用 Wowhead 補；`Item` 涵蓋全部，可取 `ClassID`／`SubclassID`，再用 `ItemClass`、`ItemSubClass` 的繁中名稱當分類。另有少數名稱仍是「[英文]」未翻譯。
- 各區版本可能不同步：2026-11-18 美服已是 `70959`，台服、韓服仍是 `70938`。查名稱用安裝目錄 `.build.info` 的 wowf 版本。
- 客戶端沒有怪物掉落表、任務內容、訓練師學費與大部分 NPC 位置；伺服器也可能修正客戶端資料。發布前依遊戲內實際結果抽查，並在網站標示資料的 build。

## Wowhead 永恆繁中

可信度：本次實測（2026-11-13）。

- 頁面：`https://www.wowhead.com/forever/tw/item={id}`，其他類型照 Wowhead 慣例，例如 `spell={id}`。
- 嵌入提示框：載入 `https://wow.zamimg.com/js/tooltips.js`，頁面上指向 `wowhead.com/forever/tw/...` 的連結會自動依網址判斷資料版本與語系，滑鼠移上就顯示繁中提示框。設定與條款以 Wowhead 的 tooltips 說明頁為準。
- 內部識別：永恆的 `dataEnv` 為 16（`classicplus`），繁中 locale 為 10。這屬於提示框腳本的內部參數，網站應使用官方腳本，不要直接呼叫。
- 網站頁面會被 Cloudflare 擋伺服器端 `curl`（403），只在瀏覽器中使用。WebFetch 開 `forever/tw` 頁面會無限重新導向（2026-11-28）；改用內建瀏覽器開任一 Wowhead 頁，再在頁面裡用同源 `fetch('/forever/tw/spell={id}')` 批次讀 `<title>`，標題就是台服名稱。
- 建置時查名稱與圖示（本次實測，2026-11-18）：`https://nether.wowhead.com/forever/tw/tooltip/item/{id}` 可用 `curl` 取得 JSON，含 `name`、`quality`、`icon` 與提示框 HTML；圖示網址為 `https://wow.zamimg.com/images/wow/icons/medium/{icon}.jpg`。永恆資料仍是「[英文]」的經典版物品，改查 `classic/tw` 會有繁中名稱（例：647 命運）；永恆新增物品查不到時回 404。只在建置腳本低頻查詢並快取（`scripts/build-market-data.py`），網站前端仍用官方 tooltips 腳本或連結。
- 同一個端點把 `item` 換成 `quest`、`npc` 也能用（2026-11-30）：任務回繁中標題與目標，NPC 回繁中名稱（沒有譯名的是「[英文]」）。物品提示框有秒傷、屬性，部分設計圖與裝備還附「掉落於 … 掉落機率」，例如設計圖：秘銀巨刃劍 是混血木爪豺狼人 1.31%。官方物品 API 對經典版物品回 404 時，用它查屬性。
- 搜尋頁 `/forever/tw/search?q=` 連 `curl` 都會出現真人驗證，`search/suggestions-template` 對中文回空結果。名稱反查 ID 改用客戶端 `ItemSparse`、`market/data.json` 或插件資料。

## 任務獎勵反查

`scripts/quest_rewards.py` 讀遊戲目錄的插件資料，依任務的接取等級、陣營與職業列出獎勵裝備，附接任務的 NPC 座標和前置任務數。安裝路徑沿用 `local.md`。加 `--wowhead` 會再查繁中任務名與物品屬性；用 `--slot`、`--sub` 篩部位與護甲類型以減少請求。用法見 `--help`。

- 資料來自 DungeonsForeverQuest、DungeonsForeverGear 與 QuestieDB 三個插件，有更新時重跑就好。欄位解法寫在腳本開頭。
- 物品的需要等級在插件資料裡多半是 0，所以等級篩的是任務的接取等級。任務等級高出角色很多時（例：接取 40、任務 50 的「破碎的聯盟」要殺兩條黑龍），回報時要一起列出任務等級。
- 陣營看 Questie 的種族遮罩，部落與聯盟各有一個永恆專用的高位元；沒有遮罩的任務兩邊都能接。插件的推薦清單會混入另一陣營的任務，例如 DungeonsForever 推薦的辯護肩鎧，要去暴風城接聯盟聖騎任務。
- 接任務的人若是物品或物件，NPC 欄會是「?」，要查 Wowhead 任務頁。

## 官方新聞與論壇

可信度：本次實測（2026-11-13）。

- 新聞：[news.blizzard.com/zh-tw](https://news.blizzard.com/zh-tw/)，文章網址為 `/zh-tw/article/{id}/{slug}`。試過的 RSS 與列表 JSON 路徑都回 404，網站以連結為主；要自動整理時解析列表頁 HTML，並保留原文連結。永恆專頁見 SKILL.md 列出的官網。
- 台灣官方論壇 [tw.forums.blizzard.com/zh/wow](https://tw.forums.blizzard.com/zh/wow/) 是 Discourse，網址加 `.json` 或 `.rss` 即可讀：
  - 最新主題：`/zh/wow/latest.json`
  - 藍帖：`/zh/wow/groups/blizzard-tracker/posts.rss`
  - 分類：15 BUG回報（永恆問題多在這裡）、12 伺服器狀況、55 公會專區；完整清單看 `/zh/wow/site.json` 的 `categories`
- API 異動消息：[美服論壇 API Discussion](https://us.forums.blizzard.com/en/blizzard/c/api-discussion)。

## 遊戲內插件收集

API 與客戶端都缺的資料（掉落、任務、NPC 位置、人口、行情掃描）只能靠玩家安裝的插件記錄：

- 插件把資料寫進 SavedVariables，遊戲登出或重載時才落盤，再由外部程式解析上傳。
- 插件訊息不能跨陣營，收資料角色要聯盟、部落各一隻。
- 拍賣場插件看得到掛單，看不到成交價。
- 只公開彙總數字；不公開角色名，也不提供個別角色的位置或上線時間查詢。

這需要自製插件、上傳程式與後端，工程量遠大於靜態網站。專業議事廳若需要這類資料，優先連結既有資料站。

## 參考站：阿莫比 wowamobi.com

可信度：本次實測（2026-11-13），依頁面說明與瀏覽器網路請求整理。

[阿莫比](https://wowamobi.com/) 是台灣玩家的永恆資料站，提供天賦與傳承樹模擬器、職業、種族、任務、專業配方、遭攔截的物資、坐騎、物品、副本、世界地圖、拍賣場物價與物價指數、PvP 擊殺榜、人口普查、新聞，以及 Discord 頻道同步與自製插件「阿莫比小幫手」。

| 內容 | 資料方法 |
| --- | --- |
| 物品 19,078 件、配方 2,178 筆（永恆新增 930）、副本、地圖 | 解析客戶端 `1.60.1.70532`（配方用封測 `70450`），另加人工「伺服器修正」 |
| 首領掉落 | AmobiLoot 插件回報，至少兩人回報才列；尚無資料時列經典版參考並標示 |
| 任務 3,260 個 | 小幫手在玩家看任務、交任務時記錄 |
| NPC 位置 | 小幫手記錄優先；其餘取自 [vmangos](https://github.com/vmangos/core)（GPL-2.0），標「經典版參考」 |
| 拍賣行情 | 插件在遊戲內掃描掛單，三陣營拍賣場合併計算；物價指數用 41 件材料與藥水的幾何平均 |
| 人口普查 | 小幫手記錄身邊同陣營玩家，以插件訊息傳給站長收資料角色，去重後只上傳彙總；主數字用 7 天內看到的角色 |
| 新聞 | 每 15 分鐘整理台灣新聞與官方論壇藍帖，附中文重點與原文連結 |

- 站內 `/api/census`、`/api/market`、`/api/news` 等是網站自用端點，沒有公開文件或使用條款，所以專業議事廳的程式不讀這些端點，只連結它們的頁面；個人整理頁可以放手動更新的聯盟與中立價快照，註明阿莫比與掃描時間。回答玩家的行情或配方利潤問題時可低頻讀取，見[分陣營價](auction-market.md#阿莫比分陣營價)與[阿莫比資料格式](market-recipe-value.md#阿莫比資料格式)。
- 阿莫比的強項是全站資料庫與群眾回報。專業議事廳的定位是跨角色專業分工與傳承規劃，增強時聚焦在與方案直接相關的資料。

## 專業議事廳增強方向

依成本由低到高。網站目前是純靜態 GitHub Pages，網站維護方式見 [profession-planner-site.md](profession-planner-site.md)。

1. **物品提示框**：在材料、成品或配方名稱加上 Wowhead 永恆繁中連結並載入 tooltips 腳本。需要在 `professions/data.mjs` 補物品或法術 ID，不需要後端。
2. **版本與查證標示**：在頁尾顯示目前客戶端 build 與資料查證日期，可手動更新，或由排程讀 TACT。
3. **官方物品圖示與名稱**：`scripts/build-market-data.py` 目前用 Wowhead 補客戶端沒有的名稱與所有圖示。官方 `item/{id}` 有 zh_TW 名稱與品質，`media/item/{id}` 有圖示（render.worldofwarcraft.com），可以先查官方、404 再退回 Wowhead，同樣只在建置時查並快取。官方建議把圖片存到自己的空間，不要熱連結。
4. **材料行情**：每小時排程 2026-11-19 起也收 `/commodities`（清單 key 是 `auctions`，見[拍賣場](battlenet-api.md#拍賣場)），部落材料的最低單價與上架量已在 `auctions.json`。專業分配頁可再挑方案用到的材料（草藥、礦、布、皮、附魔材料）顯示中位單價與上架量。
5. **配方與里程碑**：從官方專業 API（skill tier → recipe）取配方、材料與成品，點數仍從客戶端資料表補，對應 150／225／300 附近的傳承里程碑。
6. **公會工匠名冊**：以《黎明之劍》roster 加上各角色的 `professions` 列出誰會做什麼。角色端點的專業與配方名稱是英文，用 `id` 對 static 的繁中名稱。本站採全會查詢範圍。公開欄位、過期與撤下辦法見 repo README 的「公會概況與工匠名冊」。
7. **公告連結**：以台灣論壇藍帖 RSS 或 BUG 回報分類，列出與專業相關的最新官方訊息。

### 靜態網站整合模式

需要 API 憑證的項目（3、4、5、6）採建置時預抓：

- GitHub Actions 排程取得 token，憑證放在 repo Secrets，產出彙總 JSON 給網站讀取。
- 每份 JSON 記錄 `fetchedAt`、build 或 namespace、來源 URL；請求失敗時保留上一份資料，並在網站顯示資料時間。
- 拍賣原始回應每間最大約 9 MB、共 15 間，只在 CI 記憶體內處理，repo 只存彙總結果。物品名稱以客戶端繁中資料為主。
- Pages 仍從 `main` 根目錄發布。拍賣資料採第三種做法：排程把彙總結果 commit 到獨立的 `auction-data` 分支，網站從 `raw.githubusercontent.com` 讀（回應帶 `Access-Control-Allow-Origin: *`、快取 5 分鐘、支援 gzip），`main` 的歷史與 Pages 建置都不受影響。實作是 `scripts/collect-auctions.py` 與 `.github/workflows/auction-collect.yml`，API 共用 `scripts/blizzard_api.py`；README 有發布說明。
- 永恆的拍賣資料每小時更新（見[拍賣場](battlenet-api.md#拍賣場)），以回應的 `Last-Modified` 判斷有沒有新資料。

## 授權與隱私

- 物品圖示、名稱與說明文字的版權屬於 Blizzard Entertainment，網站註明來源。
- 官方 API 依 Battle.net 開發者入口的使用條款；不要把 client secret 寫進前端或 repo。
- vmangos 資料為 GPL-2.0，引用時注意授權義務，並標示為經典版參考。
- Wowhead 只透過官方提示框腳本與連結使用。
- 角色與公會資料依站主確認的範圍發布。黎明之劍公會概況顯示彙總，工匠名冊顯示遊戲角色名稱、製造專業、技能及配方。私人帳號、角色與 BattleTag 依 SKILL.md 的公開 repo 規則處理。

## 重新查證

寫進網站前依需要重跑：

1. 客戶端版本：`curl -s http://us.patch.battle.net:1119/wowf/versions`，以及 `https://wago.tools/api/builds` 的 `wowf`。
2. 官方 API：照 [端點實測的重新查證](battlenet-api-coverage.md#重新查證)執行 `api-probe.yml`，確認官方文件、static 版本與各端點狀態有沒有變。
3. 更新本檔的查證日期、版本號與可信度標記。
