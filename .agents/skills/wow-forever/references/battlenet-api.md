# Battle.net API（永恆）

最近一次台服端點實測為 2026-11-20（台灣時間）。可信度標記沿用 [public-data-sources.md](public-data-sources.md)。

- **官方文件**：Battle.net 開發者入口寫明，但寫的是 Retail 或 Classic。
- **社群實測**：開發者論壇與第三方函式庫的探測，可能無預警變動。
- **本次實測**：查證當日以 `scripts/forever_api_coverage.py` 或 `scripts/forever_api.py` 直接請求的結果。

寫進網站或回答「目前能不能查」之前，依[重新查證](battlenet-api-coverage.md#重新查證)重跑。

## 實測結論

2026-11-20 台灣時間 01:06，使用 Windows 本機的加密憑證完成 TW 區探測。靜態 namespace 為 `static-1.60.1_70399-forever-tw`。探測範圍合併官方 Retail、Classic 端點清單與永恆專屬的 ruleset 路徑。自動探測共送出 286 次資料 API 請求，136 個端點樣板回 HTTP 200。另送出 7 次固定路徑補測，確認法術明細和法術媒體各有可用的 ID。

合併補測後，218 個端點樣板中有 **138 個至少一筆回 HTTP 200**，其中 28 個索引或搜尋沒有回傳非空清單。另外有 70 個在所測參數下回 404、9 個需要使用者 OAuth 授權、1 個缺少測試 ID。

- **專業與配方**。`profession/index` 列出 13 個繁中專業。`profession/{id}` 的 `skill_tiers` 指向技能階段，含 `minimum_skill_level`、`maximum_skill_level` 和 `categories[].recipes[]`。裁縫樣本中最大的一組有 65 筆配方。`recipe/{id}` 提供 `crafted_item`、`crafted_quantity` 和 `reagents[]`，材料項目有 `reagent` 和 `quantity`。補測的「玉蛇刀」（`1986`）有 5 種材料，產量為 1。配方沒有變黃、變綠或變灰的門檻，練等路線仍需客戶端 `SkillLineAbility` 或 wowf.io。
- **物品資料與官方圖示**。`item/{id}` 有 `quality`、`item_class`、`required_level`、`purchase_price`、`sell_price`、`is_stackable`。`media/item/{id}` 的 `assets[].value` 提供 `https://render.worldofwarcraft.com/forever-tw/icons/56/{file_data_id}.jpg` 這類網址。11 月 18 日的拍賣樣本約四成物品明細回 404，名稱與圖示需保留客戶端資料表或 Wowhead 備援。
- **搜尋可用**：`search/item`、`search/spell`、`search/creature`、`search/mount`、`search/media`、`search/item-appearance` 回結果。搜尋結果的名稱是所有語系的物件，即使帶了 `locale`；用 `name.zh_TW=` 篩選。
- **拍賣場**。台服兩種 ruleset、拍賣場索引、部落單件掛單與可堆疊商品都查得到。兩種掛單端點的清單欄位都是 `auctions`，收集腳本自 11 月 19 日起讀取商品清單。 [拍賣場欄位與樣本](#拍賣場)
- **任務與其他靜態資料**。任務子索引、聲望、坐騎、寵物、玩具、稱號、成就和部分天賦可查繁中資料。`quest/index` 只回子索引連結，`quest/{id}` 有 `requirements` 和 `rewards`。法術明細及圖示依 ID 而異。
- **角色專業**。`/profile/wow/character/{name}-{surname}/professions` 提供 `primaries[]`、`secondaries[]` 和 `tiers[].known_recipes[]`，本次樣本最大的一組有 37 筆已學配方。11 月 19 日另有樣本驗證 `tier`（如鍛造 ID `2938`）、`skill_points` 和 `max_skill_points`。該次角色回應帶 `locale=zh_TW` 時仍是英文名稱，顯示繁中時可用 ID 查靜態專業和配方。
- **公會**。`/data/wow/guild/黎明之劍` 和 `/roster` 都回 200，名單有 169 人。`/achievements` 和 `/activity` 在本次樣本只回公會標頭。
- **缺少內容的端點**。副本手冊的索引無資料，所測副本與首領明細回 404。realm、connected realm、WoW 代幣、PvP 賽季、傳奇鑰石賽季、名人堂、住宅、盟約、艾澤萊精華、傳家寶、寵物技能及 PvP／技術天賦回 404 或只有空清單。 [端點實測表](battlenet-api-coverage.md#端點實測表)

## 配方材料與產量核對

2026-11-20 02:29（台灣時間）用 `static-1.60.1_70399-forever-tw` 逐筆取得六項製造的 2,303 筆官方配方明細，全部回 HTTP 200。自動選路的 1,832 筆配方中，1,831 筆找到官方對應，1,830 筆材料一致，1,812 筆固定產量一致。七筆工程配方回產量區間，12 筆直接附魔施加效果。客戶端 `1.60.1.70959` 的 `SpellReagents` 與現行工具的 1,832 筆材料全數一致。 [客戶端材料表](https://wago.tools/db2/SpellReagents/csv?build=1.60.1.70959&locale=enUS)

- 核對時從六項製造的 `skill_tiers` 和 `categories[].recipes[]` 依配方 ID 取明細，保留 `name` 為空的索引項目。用既有的 Battle.net 配方 ID ↔ 法術 ID 對照辨識同一配方。待核對的成品配方以專業、成品物品 ID 和材料交叉比對，直接附魔用名稱與材料確認。比較材料 ID 和每次用量時忽略顯示順序。讀取客戶端 `SpellReagents` 時檢查完整槽位，白色婚紗的漂白液在空槽之後。
- 已確認對應的配方可取官方名稱、成品 ID、圖示及一致的材料。固定產量採用明確的 `crafted_quantity.value`。有 `minimum` 和 `maximum` 時，收集程式以 `outputRange` 保留完整區間，配方目錄的保守估價使用下限。求解器使用既有的固定估算，直到有實測產量分布可校正。直接附魔可取名稱、效果和材料，求解器維持效果型配方。變色門檻、學費、訓練師、專精、工具與解鎖條件沿用現有來源。

| 工程配方 | Battle.net 配方 ID | 每次官方產量 | 自動選路估算 |
| --- | ---: | ---: | ---: |
| 粗製火藥 | 2427 | 1～4 | 2 |
| 大型銅殼炸彈 | 2432 | 1～5 | 3 |
| 小型青銅炸彈 | 2438 | 1～4 | 2 |
| 烈性炸藥 | 2442 | 1～7 | 3 |
| 重磅青銅炸彈 | 2445 | 1～5 | 3 |
| 鐵皮手雷 | 2456 | 1～5 | 3 |
| 簡易投擲炸彈 | 4607 | 1～4 | 2 |

**白色婚紗**的官方配方 `6622` 回固定產量 1，材料只有魔紋布卷 `4339` ×5 和粗絲線 `8343` ×3。現行客戶端法術 `12091` 還有漂白液 `2324` ×1，位於 `Reagent_3`，前一槽為空。採用官方固定產量時保留完整的三項材料。 [客戶端材料表](https://wago.tools/db2/SpellReagents/csv?build=1.60.1.70959&locale=enUS)

| 先前網站目錄缺項 | 法術 ID | 成品 ID | 核對結果 |
| --- | ---: | ---: | --- |
| 迷惑煙霧藥水 | 1251750 | 250952 | 官方配方目錄找不到對應，物品和法術明細都回 404。沿用客戶端核對過的墓地苔 ×2、幽靈菇 ×3、水晶瓶 ×1。 |
| EZ-Thro Tru-Trigger | 1266921 | 260808 | 官方配方 `56773` 回 200，固定產量 1，材料一致。省略 `locale` 可取英文配方名。 |
| 真扳機破片炸彈 | 1266922 | 260809 | 官方配方 `56774` 回 200，固定產量 1，材料一致。省略 `locale` 可取英文配方名，物品明細有繁中名。 |

工程技能階段 `2941` 的繁中索引中，`56773` 和 `56774` 的 `name` 都是 `null`，核對時的收集程式因此在取明細前略過兩筆。新版收集程式按配方 ID 取明細，顯示名稱依序使用繁中配方名、繁中成品名、英文配方名。 [正式配方快照](https://dawnblade-guild-data.jakeuj.workers.dev/recipes.json)

## 設計圖學習技能核對

2026-11-27 用 `/data/wow/item/{id}` 逐筆取得自動選路的 1,124 張設計圖、配方、圖樣與公式，學習技能在 `preview_item.requirements.skill.level`。1,122 筆回 HTTP 200；鍊金 `2554`、製皮 `4295` 回 404，沿用插件值。

- 無限副本手冊 `Data_ProfLearningSources.lua` 的技能條件有 93 筆是經典版數值，比官方高 10～45 點：鍛造 78、裁縫 11、製皮 2、鍊金 1、附魔 1，工程沒有。例：黑檀剃刃 `8030` 官方 230、插件 255；瑟銀長靴 `12693` 官方 255、插件 280；輻光護腿 `12713` 官方 280、插件 300。
- 其中 92 筆的官方值等於配方的 `learn`，只有製皮架藍圖 `273096` 是 125，`learn` 為 140。守護披風圖樣 `5974` 相反，官方 160 高於 `learn` 125，插件值才對，所以不能直接拿 `learn` 當上限。
- 官方值記在 `scripts/crafting-leveling-routes.json` 的 `formulaSkills`（專業 → 物品 ID → 技能）。重建自動配方庫時以它覆寫學習來源的技能，角色等級條件不變；表中物品找不到學習來源時建置會失敗。更換插件版本後重跑這項核對。

## 官方指南重點

可信度：官方文件，2026-11-18 讀取 [Using APIs](https://community.developer.battle.net/documentation/guides) 與 WoW、WoW Classic 兩組指南。

官方入口**沒有永恆章節**：WoW 與 WoW Classic 的 20 頁指南與 API 參考都沒有出現「forever」，Classic 的 namespace 表只列 Era（`classic1x`）、Mists 進度服（`classic`）、周年服（`classicann`）。以下規則是通用規則或 Retail／Classic 的寫法，永恆差異見[下一節](#永恆與官方文件的差異)。

### 帳號與 client

- 開發者帳號要綁 Battle.net 驗證器（兩步驟驗證），並同意 Blizzard Developer API 使用條款。
- 在 [API Access](https://community.developer.battle.net/access/clients) 建立 client，每人最多 50 個。client 名稱全站唯一，網站使用者可能看得到。
- 換 secret 時可設定舊 secret 的到期時間，期間新舊都能用，方便先更新 repo Secrets 再讓舊的失效。
- Client secret 只放伺服器端、CI Secrets 或本機加密憑證儲存。

### OAuth 與 token

- Token：`POST https://oauth.battle.net/token`，`grant_type=client_credentials`，以 client ID／secret 做 Basic 驗證。US、EU、APAC（取代舊的 kr／tw）共用 `oauth.battle.net`；中國用 `oauth.battlenet.com.cn`，且要中國註冊的 client。
- Token 有效 24 小時；請求失敗時重新取得，不要假設一定還有效。`/check_token?token=…` 可確認 token 是否屬於自己的 client。
- 大部分端點用 client credentials token。下列要使用者授權碼流程（authorization code，scope `wow.profile`，HTTPS redirect URI）：`/profile/user/wow`、`protected-character`、帳號 collections，以及 `/userinfo`（scope `openid`）。純靜態網站做不到，需要伺服器端接回呼。

```sh
TOKEN=$(curl -s -u "$BLIZZARD_CLIENT_ID:$BLIZZARD_CLIENT_SECRET" \
  -d grant_type=client_credentials https://oauth.battle.net/token |
  python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://tw.api.blizzard.com/data/wow/ruleset/index?namespace=dynamic-forever-tw&locale=zh_TW"
```

### 額度與節流

- 每個 API client 每小時有 **36,000 次請求**額度，持續使用相當於平均每秒 10 次。短時間同時受 **每秒 100 次請求**限制。每小時用量超過額度會降速，每秒超限則在該秒剩餘時間回 `HTTP 429`。 [Blizzard 官方節流說明](https://community.developer.battle.net/api/pages/content/documentation/guides/game-data-apis.json)
- 用量按 HTTP 請求數計，單次索引回傳多個 ID 仍算一次，再逐筆取明細則依實際請求數計入。Windows、GitHub Actions 和軍械庫後端使用同一個 Client ID 時共用額度。換發 OAuth token 後仍沿用該 client 的額度。
- 2026-11-20 台服配方核對的主掃描包含 1 次專業索引、6 次專業明細、6 次技能階段和 2,303 次配方明細，共 **2,316 次**，占一小時額度約 **6.43%**。補查和重試另計。

### 區域與語系

- 帳號分兩個分區：中國與其他地區，兩邊資料互不相通。
- API 主機：`https://{us|eu|kr|tw}.api.blizzard.com`，中國為 `https://gateway.battlenet.com.cn`。資料限該區，同一人在不同區是不同角色。
- 台灣主機只提供 `zh_TW`；韓國只有 `ko_KR`。
- 不帶 `locale` 時，可翻譯欄位回傳所有語系的物件（`{"en_US": …, "zh_TW": …}`）；帶 `locale=zh_TW` 才會攤平成字串。讀回應時兩種都要處理（`scripts/probe-auction-api.py` 的 `text()`）。

### Namespace

- 三類：`static`（隨版本變動的遊戲資料，如物品、成就）、`dynamic`（隨遊戲事件變動，如代幣、伺服器狀態）、`profile`（角色與帳號；角色在登出時更新，公會定期更新）。
- 每個請求都要帶 namespace，可用 `?namespace=` 或 `Battlenet-Namespace` 標頭。namespace 裡的版本號不是語意化版本，不能拿來比大小。

### 搜尋

- `/data/wow/search/{type}?namespace=…&{欄位}={值}`，每次最多 1,000 筆。巢狀欄位用點號，例如 `name.zh_TW`。
- 特殊參數：`_page`（預設 1）、`_pageSize`（1–1,000，預設 100）、`orderby=欄位:asc|desc`（可多欄以逗號分隔）、`_tag`（只用於 media）。
- 運算：多個參數是 AND；`a||b` 是 OR；`!=` 是 NOT；`[min,max]` 含端點、`(min,max)` 不含，可只寫一邊。

### 媒體與角色圖

- 物品、法術等文件帶 `media.key.href`，指向 `/data/wow/media/{type}/{id}`；媒體文件的 `assets[]` 有 `key`（如 `icon`）與圖片網址。官方建議把圖片存到自己的空間，不要直接熱連結。
- 角色圖在登出時產生，清單在 `character-media`。頭像不存在時可在網址加 `?alt=/shadow/avatar/{種族ID}-{性別ID}.jpg`（男 0、女 1）取得預設剪影。

### Known Issues

官方說明：回應中連到的子文件可能尚未發布或屬於私有 scope，會回 404、401 或其他狀態。這也解釋永恆的情況：拍賣與角色回應裡的物品連結，不保證 `/data/wow/item/{id}` 查得到。

## 永恆與官方文件的差異

可信度：社群實測與本次實測。主要來源：

- [WoW: Forever API: what works so far, plus a TS client](https://us.forums.blizzard.com/en/blizzard/t/wow-forever-api-what-works-so-far-plus-a-ts-client/60334)（2026-11-05～06）
- [World of Warcraft: Forever API Namespace?](https://us.forums.blizzard.com/en/blizzard/t/world-of-warcraft-forever-api-namespace/59774)（開服前探測，部分已過時）
- [blizzard.pinta.land/forever](https://blizzard.pinta.land/forever/)：MIT 授權的 TypeScript 函式庫 [`@pinta365/blizzard_api`](https://github.com/Pinta365/blizzard_api) 0.8.0 起支援永恆，每週以 CI 對線上 API 做煙霧測試；最後查核 2026-11-16。

### Namespace

| Namespace | 用途 |
| --- | --- |
| `static-forever-{region}` | 遊戲靜態資料（職業、種族、物品等），提供目前版本 |
| `static-{版本}-forever-{region}` | 鎖定版本，例如 `static-1.60.1_70399-forever-tw` |
| `dynamic-forever-{region}` | ruleset、拍賣場 |
| `profile-forever-{region}` | 角色、公會、帳號資料 |

`us`、`eu`、`kr`、`tw` 可用，`cn` 要中國的 client。靜態資料版本寫在回應 `self` 連結的 `namespace` 參數。2026-11-20 台服探測仍回 `1.60.1_70399`。

### Ruleset 取代伺服器

永恆沒有 realm：`/data/wow/realm/index` 回 404，realm search 沒有結果。改用 `dynamic` 的 `/data/wow/ruleset/index` 與 `/data/wow/ruleset/{id}`，回傳 `id`、`name`、`status`（`UP`／`DOWN`）與拍賣場連結。TW 與 KR 只有 `1` PvP、`2` Normal；US 與 EU 另有 `3` Roleplay、`15` Roleplay PvP。

### 角色與公會

- 角色名稱是「名字＋姓氏」，全區唯一，以小寫 `{name}-{surname}` 查詢，不帶 realm，例如 `/profile/wow/character/{name}-{surname}?namespace=profile-forever-tw`。
- 角色要達 Lv10 並在該等級登出後才查得到；之前所有角色端點都回 404。資料是登出當下的快照，通常數秒內更新。
- 角色資料以 `surname`、`ruleset` 取代 `realm`，沒有 `active_spec`、`active_title`。
- 2026-11-20 從公開公會名單取樣一位 Lv60 角色，31 個角色端點中 25 個回 200、6 個回 404。裝備、專業、任務、聲望和成就都有內容，`character-media` 回傳 4 張圖。此角色的團本與地城紀錄無資料，寵物和玩具收藏也沒有清單。房屋、住宅收藏、獵人寵物、傳奇鑰石賽季、PvP 組別與靈魂羈絆回 404。 [角色端點實測表](battlenet-api-coverage.md#端點實測表)
- 角色主文件有 `level`、`experience`、`achievement_points`、`guild`（含 `slug`）、`last_login_timestamp`、`average_item_level`、`equipped_item_level`、種族、職業、性別與陣營。
- `character-media` 的圖片在 `render.worldofwarcraft.com/forever-{region}/`，可能比角色資料晚數小時到一天以上出現。
- 帳號角色清單（使用者 token）另有快取，可能落後角色資料數分鐘到數小時。
- 公會同樣不帶 realm：`/data/wow/guild/{slug}`（`profile` namespace），以及 `/roster`、`/activity`、`/achievements`。slug 為小寫公會名、空白換成連字號；中文公會名直接用原字（網址編碼），本次實測「黎明之劍」可查。公會文件有 `member_count`、`achievement_points`、`created_timestamp`、`faction`、`ruleset`、`name_search`。roster 包含 Lv10 以下成員，列出 `name`、`surname`、`slug`、`level`、職業、種族、陣營與 `rank`。11 月中起部分公會有 crest；`achievements` 與 `activity` 只有公會標頭。

### 拍賣場

2026-11-06 起提供資料，路徑在 `dynamic-forever-{region}`：

| 路徑 | 內容 |
| --- | --- |
| `/data/wow/ruleset/{id}/auctions/` | 拍賣場索引；結尾斜線必要，沒有斜線回 404 |
| `/data/wow/ruleset/{id}/auctions/{houseId}` | 該拍賣場的 `auctions` |
| `/data/wow/ruleset/{id}/auctions/{houseId}/commodities` | 該拍賣場的商品類（能堆疊的物品），清單的 key 也是 `auctions` |

- 每個 ruleset 都列出同一組 15 間（ID 110–121、123–125）：聯盟、部落、中立黑水各 5 間。ruleset ID 必須有效但不會篩選資料，跨 ruleset 加總會重複計算。
- 欄位與 Retail 相同：auction 有 `item.id`、`buyout`、部分有 `bid`、`quantity`、`time_left`；commodity 用 `unit_price`。沒有賣家資訊，也沒有成交價。
- **`/commodities` 的清單欄位是 `auctions`**（Retail 為 `commodities`）。商品掛單有 `id`、`item.id`、`quantity`、`unit_price`、`time_left`。
- **2026-11-20 台服 Windows 補測**。`/data/wow/ruleset/1/auctions/113` 回 200，有 12,194 筆單件掛單。`/data/wow/ruleset/1/auctions/113/commodities` 也回 200，有 17,349 筆可堆疊商品掛單。兩個回應的 `Last-Modified` 都是當天台灣時間 00:26。
- 部分拍賣場沒有 `auctions` 欄位（112、115、118），視為選填。最大的單間約 5～7 萬筆、9 MB。
- 舊的 `/data/wow/auctions/commodities` 與 `connected-realm` 拍賣路徑回 404。
- 物品資料缺漏：某一間拍賣場的 1,515 種物品中，652 種（43%）在 `static-forever` 的 `/data/wow/item/{id}` 回 404。名稱改用客戶端資料表；Retail 物品 API 可補名稱與品質，但屬性可能與永恆不同。

TW 區實測（2026-11-18，`scripts/probe-auction-api.py`，在 GitHub Actions 手動執行 `auction-probe.yml`）：

- ruleset 1、2 的索引是同一組 15 間，名稱只有「聯盟拍賣場」「部落拍賣場」「黑水灣拍賣場」。單間回應的 `ruleset` 只是請求路徑裡的 ruleset 連結，每間都一樣，分不出拍賣場屬於哪個 ruleset。
- 有掛單的是 110、111（聯盟）、113、114（部落）、116、117（黑水灣），其餘 9 間是空的。
- **亞服 PvP 部落是 113**：站主在部落拍賣場用拍賣小幫手完整掃描，與 10 分鐘後的 API 資料相比，2,082 件共同物品有 97.6% 的最低一口價完全相同；其他拍賣場只有 6～12%。
- **單間端點只有不能堆疊的物品**：`auctions` 只列裝備、武器、配方、容器、棒、武器之油這類單件物品，每筆 `quantity` 都是 1，`buyout` 就是單價。同一次掃描的 343 件商品類（草藥、礦、皮、肉）只有 8 件、522 件消耗品（藥水、食物、卷軸）只有 153 件、彈藥 0 件出現在這個端點。當時以為 `/commodities` 是空的，其實是腳本讀了不存在的 `commodities` key（見上一點）。
- **能堆疊的物品在 `/commodities`**（2026-11-19 本次實測，修正後的 `probe-auction-api.py`，[run 44447472007](https://github.com/jakeuj/wow-forever-professions/actions/runs/44447472007)）：113 號有 8,050 筆單件掛單＋10,916 筆商品類，合計 2,841 種物品。與 10 小時前的拍賣小幫手完整掃描相比，商品類 342 件中 332 件、消耗品 527 件中 474 件、彈藥 16 件中 14 件出現在 API；各類別 API 最低價除以掃描價的中位數都是 1.00，所以 `unit_price` 是單價。`/commodities` 的 `Last-Modified` 與單間端點同時更新。
- 掛單欄位：`id`、`item`（`id`、`bonus_lists`、`context`、`modifiers`）、`bid`、`buyout`、`quantity`、`time_left`。113 約 8,750 筆、2,075 種物品、1.9 MB；整區 15 間各抓一次共 35 次請求，約 35 秒。

**2026-12-02 台灣 PvP 實測。** 聯盟 110、部落 113、中立黑水 116。以 `/data/wow/ruleset/1/auctions/{houseId}` 與各自的 `/commodities` 抓同批資料，六個端點皆有掛單。首輪公布的市場時間為 16:40:59 至 16:41:00（台灣時間）。 [拍賣場 ID 對照](https://us.forums.blizzard.com/en/blizzard/t/wow-forever-auction-api-what-do-the-5-sets-of-auction-house/60822) · [首輪執行紀錄](https://github.com/jakeuj/wow-forever-professions/actions/runs/46845367723)

### 拍賣快照更新時間

- **快照約每小時更新，分鐘數會漂移。** TW 區 PvP 部落（113 號）在 2026-11-18 曾落在 `:06`。11/24、11/25 的逐時快照都落在 `:26`，11/26 從 05:41 起的紀錄落在 `:40–:41`。這些是 `Last-Modified` 的觀測值，各區請以自己的 API 回應為準。同一週內分鐘數固定（偶爾差 1 分鐘，例如 :40 與 :41），每週四維護後跳一次：11/26（週四）03:26 後下一份是 05:41，12/03（週四）03:41 後下一份是 05:47。Publisher 的 AuctionClock 照這個規律，在上一份 `Last-Modified` 加 60 分 45 秒時派工，沒拿到再重試（`guild/worker/collect-clock.mjs`）。 [11/24 紀錄](https://github.com/jakeuj/wow-forever-professions/blob/auction-data/hourly/2026-11-24.jsonl) · [11/25 紀錄](https://github.com/jakeuj/wow-forever-professions/blob/auction-data/hourly/2026-11-25.jsonl) · [11/26 紀錄](https://github.com/jakeuj/wow-forever-professions/blob/auction-data/hourly/2026-11-26.jsonl)
- **查最新快照看 HTTP 回應標頭 `Last-Modified`。** 11/26 台灣時間 21:03 從 Windows 本機直查 113 號，單件掛單與 `/commodities` 都回 `Thu, 26 Nov 2026 12:41:00 GMT`，換算為台灣時間 20:41:00。`Date` 是 HTTP 回應時間，`Cache-Control: max-age=86400` 是 HTTP 快取有效期。API 回應只提供當前快照時間，沒有下次更新時間。 [Blizzard 的標頭說明](https://us.forums.blizzard.com/en/blizzard/t/world-of-warcraft-api-update-visions-of-nzoth/3461/15)
- **偵測新快照用條件式 `GET`。** 把各端點上次的 `Last-Modified` 原值帶入 `If-Modified-Since`。11/26 本機實測兩個端點在快照未變時都回 `304 Not Modified`，免下載掛單內容。`HEAD` 實測兩個端點都回 `404`。需要估計下一批時，以上一份快照加約一小時，實際有新資料以標頭變動為準。
- **量測新快照何時可讀。** 從本機直打指定的 Battle.net 端點，沿用同一份 `If-Modified-Since`，依要求的間隔輪詢。記下最後一次收到 `304` 的本機時間，以及第一次收到 `200` 且 `Last-Modified` 較新時的下載完成時間。用下載完成時間減去新快照的 `Last-Modified`，並回報兩次查詢界定的觀測區間。輪詢只能確認新快照第一次被觀測到的時間。
- **2026-11-26 台灣時間實測。** Windows 本機每 60 秒查 TW PvP 部落 113 號的單件掛單端點。`21:40:13.505` 仍回 `304`，`21:41:13.444` 首次下載完新快照。新 `Last-Modified` 為 `21:40:59`，本次首次讀到與快照時間相差 **14.4 秒**。

本機已有憑證時，從 repo 根目錄執行下列 PowerShell 指令。`$null` 只丟棄 JSON，含 `Last-Modified` 的狀態行仍會顯示。 [本機工具與憑證](battlenet-local-tools.md)

```powershell
python '.agents/skills/wow-forever/scripts/forever_api.py' get /data/wow/ruleset/1/auctions/113/commodities > $null
```

## 端點實測表

查單一端點的 HTTP 狀態、語系與樣本限制，讀 [端點實測表](battlenet-api-coverage.md#端點實測表)。

## 本機查詢工具

設定 Windows 或 macOS 憑證、執行角色查詢，讀 [本機查詢工具](battlenet-local-tools.md#本機查詢工具)。

## 涵蓋率探測

執行官方端點清單的逐項檢查，讀 [涵蓋率探測](battlenet-api-coverage.md#涵蓋率探測)。

## 重新查證

更新查證日期、版本和端點狀態，依 [重新查證](battlenet-api-coverage.md#重新查證) 執行。
