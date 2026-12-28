# 職業配裝屬性

首批團本台服 2026-12-10 開放。各節依個別查證日判讀，未標日期的內容沿用 2026-11-29 的資料。防護與神聖聖騎士見[第一階段配裝](#聖騎士坦補第一階段配裝)，入場與火抗見[團本開荒與備戰](raid-preparation.md)。開團後或本檔超過一個內容階段沒更新時，先重查再回答，新結果寫回本檔並更新日期。

## 查證方式

- 搜尋「職業＋專精＋stat priority」時，結果常混進正式版（Midnight 12.x）、MoP 經典版或探索賽季，只採網址或標題含 `forever` 的頁面。
- 舊經典版的屬性優先序只能當線索：永恆改了屬性系統和許多天賦，見下節。
- 2026-11-29 實測：Icy Veins 永恆頁對自動抓取回 403。Wowhead 永恆攻略頁只抓到頁首，內文沒有載入，需要時請使用者在瀏覽器開。可讀的是 [ConquestCapped](https://conquestcapped.com/guides/wow-forever/) 與 classicwow.gg，兩者同時有資料時以更新日期較新的為準。
- 技能和天賦的台服名稱以 [Wowhead 永恆繁中](public-data-sources.md#wowhead-永恆繁中)為準。本檔括號內的英文是攻略原名，中文名稱尚未逐一核對。
- **模擬站**（2026-12-07 實測）：MythicSim 與 SixtySim 都是前端渲染，`curl` 只拿到外殼，要用瀏覽器讀頁面，或改抓下列資料。
  - MythicSim：模擬頁的「Full report JSON」是 `https://api.mythicsim.com/api/forever/ranking-sims/<id>/report`，含天賦字串、裝備 ID、各技能傷害與仇恨。天賦字串可貼到 `theforeverera.com/zh-tw/talents/paladin/#<字串>` 看繁中名稱與加點順序。
  - SixtySim：打團權重在 `/data/sims/stat-weights.json`（各配置、戰鬥與陣營，附 `per` 單位）。練等權重不在資料檔，而在頁面載入的 `app-assets/measure-<專精>-solo-*.js`。各等級 `weights` 是每點屬性縮短的擊殺循環秒數（負值越大越好），命中與致命一擊以等級點數計。檔案是不受信任的 JS，用 Python 正規式解析，不要執行。

## 永恆的屬性系統

各職業共用，來源：[Destructoid](https://www.destructoid.com/how-does-spell-power-work-in-wow-forever/)、[Warcraft Tavern](https://www.warcrafttavern.com/forever/guides/stats/)、[RankedBoost](https://rankedboost.com/world-of-warcraft/forever/stats/)（後者依測試版檔案與藍帖整理，未經實測）。

- **法術傷害與治療**。裝備同一行寫「傷害和治療效果最多提高」時，兩邊各用列出的數值。偏治療裝依永恆規則附帶約三分之一的額外傷害，提示框已分列時直接採用各自的數字。限定某一系的傷害只算該系傷害。各法術再套用自己的係數。[暴雪物品屬性說明](https://worldofwarcraft.blizzard.com/zh-tw/news/24303313)
- **爆擊與命中**：近戰、遠程和法術的爆擊合併成同一個屬性，命中也是。挑裝時不必分物理或法術。
- **降級施法**：很低等級的法術觸發天賦的機率較低，吃到的法術強度也可能較少。
- **精神與 mp5**：查無合併或改名的消息，仍是兩個屬性。

## 恢復薩滿（補師）

裝備屬性的優先順序是 **治療強度 > 爆擊 > 智力 > 精神 ≈ mp5 > 耐力**，命中不需要。主要依據是 [ConquestCapped](https://conquestcapped.com/guides/wow-forever/wow-forever-restoration-shaman-guide/)（2026-11-19 更新、11-20 對照正式服資料），沒有給屬性換算比例。

- **治療強度**：最優先。
- **爆擊**：比舊經典版更值錢。水之護盾（Water Shield）治療爆擊時回 2% 最大法力。先祖治療（Ancestral Healing）在爆擊時幫目標加護甲。潮汐掌握（Tidal Mastery）再加 5% 治療爆擊。
- **智力**：加法力上限和爆擊。
- **精神**：施法中也有效。靜心（Mindfulness）3/3 時，施法中仍保留 50% 的法力回復，所以精神比舊經典版好用。
- **mp5**：攻略只說它是續航屬性，拉長的團本戰鬥才明顯。
- **命中**：潮汐集中（Tidal Focus）已補足大地震擊需要的命中。
- **耐力、護甲**：夠活就好。治療屬性優先於鎖甲。

### 依階段

- **練等**：攻略建議先玩增強練等，40 級開雙天賦再切恢復。練等期間只在打副本當補師時換治療裝，「+法術強度」的裝備兩邊都能用。
- **五人副本**：天賦 0/17/34，多點強化幽靈狼。
- **60 級團本**：天賦 0/10/41。攻略點名 Robes of the Exalted、Gift of the Elven Magi、Hide of the Wild、Mooncloth Shoulders、Prophet's Waistcord，消耗品 Major Mana Potion、Demonic Rune。

### 攻略間的矛盾

- **激流（Riptide）**：classicwow.gg（2026-10-08，還在 30 級測試期）寫成瞬發、6 秒冷卻、15 秒持續治療。ConquestCapped 寫 11-02 改版後只剩持續治療、12 秒冷卻。以遊戲內技能說明為準。
- **治療之道（Healing Way）**：classicwow.gg 寫每級 8%（3/3 約 24%），ConquestCapped 寫 3/3 固定 25%，都直接加在治療波上，不再是舊經典版的疊加增益。

## 防騎魂鑄套與團本前配裝

2026-12-01 核對。暴雪 11/17 熱修將防護聖騎士 T0.5 地城升級套裝「魂鑄」上的力量改為法術強度，開發者指的是防騎**造成傷害**的主屬性。阿吾的影片在 1:02 起也說明公告未提供逐件數值或通用換算公式。查「畢業裝要不要重配」時，用藍帖確認改動範圍，用永恆版物品提示框核對數字，再依角色要坦的內容比較整套。[暴雪熱修](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-17-2026) · [影片 1:02](https://www.youtube.com/watch?v=oCmffmHWtAw&t=62s)

三系胸部同為 684 護甲。查軍械庫、任務獎勵或資料庫時，比對物品 ID。只搜「魂鑄胸甲」會找到仍有力量的懲戒版。

| 版本與物品 ID | 永恆版提示框 |
| --- | --- |
| 防護・魂鑄護胸 `226992` | 29 耐、18 智、5 防禦，攻擊被閃躲或招架的機率降低 1.2%，法傷與治療各 14。[魂鑄護胸](https://www.wowhead.com/forever/tw/item=226992) |
| 懲戒・魂鑄胸甲 `226973` | 16 力、17 耐、17 智、1% 致命一擊，法傷與治療各 18。[魂鑄胸甲](https://www.wowhead.com/forever/tw/item=226973) |
| 神聖・魂鑄之擁 `226984` | 23 耐、16 智、15 精神，37 治療、12 法傷。[魂鑄之擁](https://www.wowhead.com/forever/tw/item=226984) |

- **比較套裝與散件。** 防護版八件的 ID 為 `226985` 至 `226992`，單件常駐法傷合計 90。替換前後各算一次啟用的套裝效果。4 件效果有機率觸發 65 法傷與治療、持續 10 秒，6 件另有常駐 23 法傷與治療。估算平均收益時，4 件效果要按觸發覆蓋率折算。[逐件熱修數值](https://www.wowhead.com/news/spell-power-added-to-soulforge-paladin-armor-item-hotfixes-in-wow-forever-383909) · [套裝效果](https://www.wowhead.com/forever/tw/item=226992)
- **五人副本與練等兼坦。** 血線穩、隊友容易搶怪時，優先看法傷對憤怒聖印、奉獻與神聖之盾的仇恨收益。常因連續挨打倒坦時，先比盾牌、護甲、耐力與防禦。切回雙手懲戒後用單練權重重算。[防騎技能係數](https://www.method.gg/wow-forever/class-guides/protection-paladin/bis-gear-and-stats) · [懲戒練等屬性](#懲戒騎練等屬性)
- **60 級準備坦 63 級團本首領。** 若目標是免受首領近戰致命一擊，看換裝後面板能否達到 **440 總防禦技能**。例如通靈學院的 Deathbone Chestplate 有 17 防禦，比防護版魂鑄護胸多 12 點。整套缺防禦時，這個差額可能比胸甲上的法傷更重要。回報 BiS（最佳部位裝備）時說明是仇恨、生存或兼顧兩者的選擇。[防禦技能與首領等級](https://www.method.gg/wow-forever/class-guides/protection-paladin/bis-gear-and-stats) · [團本前胸甲比較](https://www.wowhead.com/forever/guide/classes/paladin/protection/bis-gear) · [Deathbone Chestplate](https://www.wowhead.com/forever/tw/item=14624)

## 聖騎士坦補第一階段配裝

2026-12-28 台服永恆，部落不死族聖騎士 60 級 PvE。公會[聖騎士 BiS 攻略](../../../../guides/paladin/bis/index.html)依玩家的 [Forever Leveling BiS v1.22.1](https://www.curseforge.com/wow/addons/forever-leveling-bis)「團本 T1」防護（傷害 55%）與神聖兩張最佳裝備清單整理。玩家另附畫面時以當次左欄為準，依天賦、武器設定、附魔和版本比對。若另問特定攻略，標明來源後再比較差異。

問「現在換哪件」時，用實際天賦與同專精的裝備比較。問「要留嗎」或一次性任務選裝時，也要看玩家規劃的滿級專精，分清楚能立即穿、值得留給另一套與已有替代品。軍械庫只顯示登出時穿著，缺另一套資料時先查 [Syndicator 庫存](syndicator-inventory.md)。規劃中的天賦與裝備另列試算，別當成角色現況。

- **防護。** 五人本看拉怪仇恨和血線，團本主坦則按整套天賦、套裝、附魔驗算[防禦與命中](https://www.wowhead.com/forever/guide/classes/paladin/protection/stat-priority-pve-tank)。440 是對 63 級首領的近戰免爆目標。更換正義套時核對專精、部位和失去的套裝加成。
- **神聖。** 比較治療量、智力、致命一擊、每 5 秒回魔與特效，依戰鬥長度和聖光術用量評估續航。雙手武器要和主手加副手合計比較。護甲偏好按專精套用，先前只指定給防護或懲戒的限制不延伸到神聖。[補騎屬性與團本前裝備](https://www.method.gg/wow-forever/class-guides/holy-paladin/bis-gear-and-stats)

### 58 級到團本前

- **魂鑄前置。** 從坦補清單拆出 T0.5 任務，依已交階段核對光鑄套。可上 AH 的前置部件只有光鑄護腕（`16722`）、光鑄腰帶（`16723`）與光鑄護手（`16724`）。先交腕，再交腰和手，後續五件需自行取得。整條任務完成後部落可向奧格瑪的 Mokvar 購買其他專精版本，雙修只計一次前置缺口。任務材料、交付金額與裝備採購分開算。[T0.5 任務與其他專精套裝](https://mobalytics.gg/wow-forever/guides/tier-0-5-quest-chain-all-classes) · [裝備清單與入手價](auction-market.md#裝備清單與入手價)
- **兩個擇一獎勵。** 海加爾山《[任務完成](https://www.wowhead.com/forever/quest=93848)》選[維漢的角](https://www.wowhead.com/forever/tw/item=275736)，10 耐、5 防禦、1.3% 命中。西瘟疫《[在夢中](https://www.wowhead.com/forever/quest=5944)》走坦補雙修時選[弗丁徽記之戒](https://www.wowhead.com/forever/tw/item=16058)，37 治療、6 智、5 耐。下文的弗丁印記是同任務的懲戒項鍊。
- **通靈學院。** 坦收[亡骨胸甲](https://www.wowhead.com/forever/tw/item=14624)（17 防禦）、手、腰、腿、腳。兩件加 3 防禦，三件受擊有機會暫時增加法傷與治療。補可解《[傳令官基爾圖諾斯](https://www.wowhead.com/forever/quest=5384)》拿[波尼的玫瑰](https://www.wowhead.com/forever/tw/item=15805)搭單手武器。
- **黑石山與斯坦索姆。** 黑下維姆薩拉克掉[維姆薩拉克之心](https://www.wowhead.com/forever/tw/item=22321)，黑上達基薩斯將軍掉[龍人之盾](https://www.wowhead.com/forever/tw/item=12602)（10 防禦），可配合[部落黑龍門任](raid-preparation.md)刷。去斯坦索姆血色區取畫時可順收[大十字軍之錘](https://www.wowhead.com/forever/tw/item=18717)，雙手、135 治療，補師用。
- **鍛造與真幣。** 鍛造角色可留意自用的[充盈瑟銀頭盔](https://www.wowhead.com/forever/tw/item=250597)與[護衛腕甲](https://www.wowhead.com/forever/tw/item=250583)。聖劍裝備後綁定，59 級起坦補共用。找鑄劍大師代工時，核對[主熔爐與營火由誰準備](endgame-crafting.md#聖劍代工與主熔爐)。這兩套只需為經濟聖契準備 50 枚[黯淡的幽坑城真幣](https://www.wowhead.com/forever/guide/currency/tarnished-undermine-real-overview)。
- **製造裝。** Forever Leveling BiS v1.22.1 的團本前清單裡，防護有移形披風（`18511`）與聖劍（`22383`），神聖有生命頭冠（`252561`）、木喉襯肩（`19050`）、野性之皮（`18510`）、大法師腰帶（`18405`）與殉難者腿鎧（`250600`）。成品都是裝備後綁定，可買可代工。木喉襯肩圖樣與殉難者腿鎧設計圖拾取後綁定，前者另需木喉要塞崇敬，只能找已學會的工匠。成本依[整份製造裝清單](market-recipe-value.md#整份製造裝清單)計算。

### 第一階段團本目標

- **辨別版本和條件。** 在安裝目錄查 `ForeverLevelingBiS.toc` 版本、`Presets.lua` 的 `t1`（不含 PvP）、`Data/Names_zhTW.lua` 的物品、首領及任務名稱，對照 `Data/Items.lua`、`Overrides.lua` 和永恆提示框的 ID、來源與綁定。60 級由 `WholeSet.lua` 組整套，計入套裝、附魔和命中，右欄單件榜首可能不同。預設重算與指定畫面不同時，保留畫面並標明差異，例如神聖副手用長青盾牌。練等單件分數不能還原整套。要離線重算時，用 Python `lupa` 的 `lua51` 依 `.toc` 順序載入到 `UI.lua` 之前，再執行 `Core.lua` 的區域函式 `ApplyOverrides`。它平常在登入時合併特效與套裝，漏掉會低估這兩項。結果先和玩家截圖逐格比對，相符再採用。
- **核對掉落。** 海加爾指[海加爾山之巔](https://www.wowhead.com/forever/guide/raids/hyjal-summit/rewards-loot-item-levels)，地深指[地深獸穴](https://wowfdb.com/zones/barrow-deeps/loot/)。正義套來源是腐化部件，還要完成[對應部位任務](../../../../guides/paladin/bis/index.html#tier)。插件有時列單一成員，攻略用整場戰鬥名。消散奇想皮褲的來源有出入，插件列星歌女士、[Method](https://www.method.gg/wow-forever/raids/hyjal-summit/council-of-thorns) 列荊棘議會、Wowhead 列奈瑟斯，現階段保留兩個說法。
- **更新頁面。** 依畫面順序維護攻略的靜態清單、物品連結、品質、圖示和首領。免打 T1 的列加 `data-pre`，製造對照表的 `data-raid-id` 指團本成品。保留按物品 ID 儲存的勾選，核對兩欄與本表，沿用舊錨點。公開頁不放個人庫存、任務進度與單次掛價。

| 部位 | 防護 | 神聖 |
| --- | --- | --- |
| 頭部 | [不毀頭盔](https://www.wowhead.com/forever/tw/item=278315)／海加爾明德瑞 | [保存時刻頭環](https://www.wowhead.com/forever/tw/item=278940)／地深德萊納‧歌木 |
| 頸部 | [伊露恩之誓約](https://www.wowhead.com/forever/tw/item=278538)／海加爾安娜拉‧冰風 | [奧里諾斯之心](https://www.wowhead.com/forever/tw/item=278913)／地深隱藏首領奧里諾斯 |
| 肩部 | [雷紋肩鎧](https://www.wowhead.com/forever/tw/item=278297)／海加爾席兒維絲翠‧暮歌 | [妖翼披肩](https://www.wowhead.com/forever/tw/item=278263)／海加爾時光流逝軍團 |
| 背部 | [攝政王帷幕](https://www.wowhead.com/forever/tw/item=278550)／奧妮克希亞的巢穴，奧妮克希亞 | [黑暗戰車披氅](https://www.wowhead.com/forever/tw/item=278917)／地深隱藏首領奧里諾斯 |
| 胸部 | [正義護胸](https://www.wowhead.com/forever/tw/item=280941)／海加爾荒野之王 | [幽皮護胸](https://www.wowhead.com/forever/tw/item=278422)／海加爾老幽潛者 |
| 手腕 | [夢境牢獄鐐銬](https://www.wowhead.com/forever/tw/item=278507)／海加爾『夢縛者』奈瑟斯 | [雪迅束腕](https://www.wowhead.com/forever/tw/item=278321)／海加爾明德瑞 |
| 手部 | [正義手甲](https://www.wowhead.com/forever/tw/item=280938)／地深拉弗斯和妲莉莎 | [苦難諸界手套](https://www.wowhead.com/forever/tw/item=278923)／地深隱藏首領奧里諾斯 |
| 腰部 | [殞落世界束腰](https://www.wowhead.com/forever/tw/item=278926)／地深隱藏首領奧里諾斯 | [癒林者繫腰](https://www.wowhead.com/forever/tw/item=278392)／海加爾荊棘議會 |
| 腿部 | [正義腿甲](https://www.wowhead.com/forever/tw/item=280940)／地深宋雅‧暗聖 | [消散奇想皮褲](https://www.wowhead.com/forever/tw/item=278408)／海加爾荊棘議會或奈瑟斯 |
| 腳部 | [正義脛甲](https://www.wowhead.com/forever/tw/item=280939)／海加爾追蹤者靜風 | [正義足靴](https://www.wowhead.com/forever/tw/item=280932)／海加爾追蹤者靜風 |
| 戒指Ⅰ | [看守者戒備璽戒](https://www.wowhead.com/forever/tw/item=275984)／打地深獸穴至看守者崇拜 | [阿絲特蕾雅的承諾](https://www.wowhead.com/forever/tw/item=278498)／海加爾時光流逝軍團 |
| 戒指Ⅱ | [無定之環](https://www.wowhead.com/forever/tw/item=278945)／地深德萊納‧歌木 | [黑暗神化璽戒](https://www.wowhead.com/forever/tw/item=280213)／海加爾荒野之王 |
| 飾品Ⅰ | [永恆之種](https://www.wowhead.com/forever/tw/item=278208)／海加爾『峰頂守護者』邦達拉爾 | [博學墜飾](https://www.wowhead.com/forever/tw/item=11832)／黑石深淵弗萊拉斯大使 |
| 飾品Ⅱ | [天選者印記](https://www.wowhead.com/forever/tw/item=17774)／瑪拉頓《賤民的指引》 | [比斯巨獸之眼](https://www.wowhead.com/forever/tw/item=13968)／黑石塔上層《為部落而戰！》三選一 |
| 主手 | [聖劍](https://www.wowhead.com/forever/tw/item=22383)／鑄劍大師代工或拍賣場 | [魔化之鋒](https://www.wowhead.com/forever/tw/item=278985)／地深隱藏首領奧里諾斯 |
| 副手 | [結晶壁壘](https://www.wowhead.com/forever/tw/item=278658)／地深紫晶雷克斯 | [長青盾牌](https://www.wowhead.com/forever/tw/item=279262)／鍛造 300 代工或拍賣場 |
| 聖契 | [熱情聖契](https://www.wowhead.com/forever/tw/item=23203)／世界掉落，裝備後綁定，可查拍賣場 | [經濟聖契](https://www.wowhead.com/forever/tw/item=272436)／真幣 50 枚，藏寶海灣兌換 |

### 免打 T1 的取得方式

[免打 T1 清單](https://jakeuj.com/wow-forever-professions/guides/paladin/bis/?pre=1#gear)共 7 件。問「直接取得」時先分清楚能交易、要解任務、要刷地城。問個人缺件再查實穿、[庫存](syndicator-inventory.md)和已完成任務。綠勾代表實穿，未勾不代表銀行沒有。

- **可交易 3 件。** 防護 59 級聖劍、60 級熱情聖契，神聖 60 級長青盾牌。可直接開[三件行情與代工試算](https://jakeuj.com/wow-forever-professions/market/gear/?items=22383.23203.279262)。這三件都不占工匠級別。
- **長青盾牌。** 材料和成品可交易，免打團可買成品或請人代工。自己學要進地深獸穴或海加爾山之巔拿拾取綁定的設計圖。鍛造 300 不限專精，鑄劍大師也能製作。材料與主熔爐見[長青盾牌設計圖與鍛造專精](endgame-crafting.md#長青盾牌設計圖與鍛造專精)。
- **防護任務。** 淒涼之地半人馬賤民給[《賤民的指引》](https://www.wowhead.com/forever/tw/quest=7067)。瑪拉頓收五位可汗的寶石，回報得天選者印記。
- **神聖地城與任務。** 黑石深淵弗萊拉斯大使掉博學墜飾。黑下[高圖斯的命令](https://www.wowhead.com/forever/tw/quest=4903)後找伊崔格與索爾，黑上打雷德‧黑手，交[《為部落而戰！》](https://www.wowhead.com/forever/tw/quest=4974)在比斯巨獸之眼、暴君印記、黑手飾物中選一。黑上通常組 10 人，若玩家只接受五人本請另列。任務已交時不能單憑完成紀錄推定獎勵。經濟聖契到藏寶海灣找皮克斯‧希吉克斯（28.4，75.8）用 50 枚真幣換。
- **仍需打團。** [看守者崇拜](https://www.wowhead.com/forever/guide/reputation/the-watchers-quests-quartermaster-rewards)戒指需要打地深累積聲望。製造的同名 T1 是低裝等替代品，不能當作已取得團本版。地深的隱藏首領[奧里諾斯](https://www.wowhead.com/forever/guide/quel-shalla-secret-walkthrough)需打倒宋雅‧暗聖再復活她，兩套共 5 件出自此王。

### 坦補雙修的 T1 製造順序

先查[工匠級別上限、覺醒種莢與分解限制](endgame-crafting.md#t1-製造限制與取得方式)。先核對實際穿搭、已拿到的部件、未交任務與種莢使用狀態。網站勾選只代表收集進度。

1. **先打團再補缺件。** 裝備夠用時建議看 1～2 週掉落並衝海加爾守護者。差一件就能補關鍵效果時可提早做。防護正義戰甲是胸、手、腿、腳，2 件加 7 防禦、4 件降低近戰被閃躲或招架的機率 1.2%。胸甲只能靠[團本任務](https://www.wowhead.com/forever/quest=99025)選正義護胸。
2. **兩套都要腳。** [冰霜之徑](https://www.wowhead.com/forever/quest=99039)一次選一件。防護取正義脛甲，神聖取正義足靴（正義護甲）。依主職及 4 件效果決定先換哪件。對照[補裝表](../../../../guides/paladin/bis/index.html#tier-crafting)，製造手甲少 1 防禦、腿甲少 1 防禦與 0.2% 命中、脛甲少 3 耐力，神聖足靴少 11 治療與 2 智力。
3. **重算防禦與命中。** 截圖範例命中 5.3% 加天賦 3% 為 8.3%，熟練 6.5%。防禦顯示基礎 300、天賦 0、裝備欄 121，總計 421。其他條件相同、[預知](https://www.wowhead.com/forever/tw/spell=20096) 5/5 加 20 才是 441。這是含附魔的規劃值，提醒查當前面板，勿重複加套裝、附魔或天賦。先前 Method 的頭手腿腳搭懲戒肩胸屬另一套配裝，不能沿用其驗算。

## 熱情聖契與十字軍審判

2026-12-04 核對永恆台服。用 `forever_api.py --locale zh_TW get /data/wow/item/23203` 的 `preview_item` 查熱情聖契裝備效果。它是 60 級、裝備後綁定的聖物。十字軍聖印生效時多 48 近戰攻強，十字軍審判則多 33 點神聖傷害加成。依提示值，滿級審判的額外神聖傷害上限由 161 增至 194，個別技能的實際增傷依係數而異。[熱情聖契](https://www.wowhead.com/forever/item=23203/libram-of-fervor) · [滿級十字軍審判](https://www.wowhead.com/forever/spell=20303/judgement-of-the-crusader)

- **懲戒打王。** 開場用十字軍聖印施放審判，再切回命令聖印輸出。點了神聖仲裁者時，神聖打擊可刷新目標身上的審判。依實際覆蓋率判斷加成，優先看能持續打同一目標的戰鬥。[暴雪聖騎士職業說明](https://news.blizzard.com/zh-tw/article/24302099) · [懲戒配裝](https://www.wowhead.com/forever/tw/guide/classes/paladin/retribution/bis-gear)
- **防騎與替代品。** 單體首領戰看神聖傷害帶來的仇恨收益。五人本頻繁轉火、較少掛十字軍審判時，律法聖契（`272435`）的審判傷害 +4% 較容易用到，可用 50 枚黯淡的幽坑城真幣兌換。11 月 25 日熱修讓它也適用命令審判。[防騎配裝](https://www.wowhead.com/forever/tw/guide/classes/paladin/protection/bis-gear) · [律法聖契](https://www.wowhead.com/forever/tw/item=272435) · [暴雪熱修](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-25-2026)
- **團隊共享與換裝。** 攻略對額外 33 點能否讓隊友受益的說法不一，施放後換掉聖契能否保留這筆加成也待永恆正式服實測。回答團隊配裝時，先區分審判本身與聖契再加的 33 點。有戰鬥紀錄可用時，比同一目標上、條件相同的非致命一擊傷害，分別核對隊友受益、換裝後及刷新審判後的數字。[懲戒配裝的機制說明](https://www.wowhead.com/forever/tw/guide/classes/paladin/retribution/bis-gear)

### 熱情聖契取得方式

2026-12-04 查到永恆玩家的拾取紀錄。截至查證日，下列來源各有一筆掉落，實際掉率仍待更多樣本。

- **菲拉斯稀有精英拉札**（The Razza，`11497`）。[GoldScout 拾取紀錄](https://wowgoldscout.com/mob/11497)
- **通靈學院的復活的戰士**（Risen Warrior，`10486`）。[ForeverDB 拾取紀錄](https://foreverdb.net/item/23203-libram-of-fervor) · [Wowhead 永恆 NPC](https://www.wowhead.com/forever/tw/npc=10486/復活的戰士)
- **黑石塔上層的蓋斯**（Gyth，`10339`）。GoldScout 以 `Mob 10339` 顯示，可用 NPC ID 對照 Wowhead 的名稱與位置。[GoldScout 拾取紀錄](https://wowgoldscout.com/mob/10339) · [Wowhead 永恆 NPC](https://www.wowhead.com/forever/tw/npc=10339/蓋斯)

拍賣場可直接搜尋「熱情聖契」。如需報價，用品項 ID `23203` 依[現價來源](auction-market.md#現價用哪個來源)重查該陣營的最低一口價、件數與快照時間。

## 懲戒 60 級打團排名與屬性

2026-12-07 核對 MythicSim 永恆天梯（引擎 a667dce，客戶端 71139，每配置 10,000 次）。條件是 60 級打 63 級首領約兩分鐘，完整團隊增益、減益與消耗品，沒有世界增益。網站標為早期排名，引擎仍在對照正式服，回答時寫出快照日期。這是打團數字，不代表練等強弱；練等看[懲戒騎練等屬性](#懲戒騎練等屬性)。[DPS 天梯](https://www.mythicsim.com/wow-forever/tier-list) · [5 隻目標](https://www.mythicsim.com/wow-forever/tier-list/multi-target)

- **排名。** 懲戒 12/8/31 單體 1,023 DPS，22 個輸出配置第 9 名、A 級（高於中位數 1,001），約第一名生存獵的 85%。5 隻目標 1,543 DPS，第 10 名、A 級。實驗配置震擊騎 23/0/28（神聖震擊搭正義聖印）多 0.8%，在誤差內，好處是能補血。坦克只比仇恨、不計生存：防騎 10/31/10 為 2,008 仇恨/秒（B 級），實驗的懲戒防 0/21/30 為 2,102、神聖防 23/28/0 為 2,096，熊 2,580、防戰 2,242。
- **波動。** 懲戒不帶飾品的基準，在 12/5–12/6 兩天內從 1,148 降到 1,005。名次相差 5% 以內時視為同一區間。12/1、12/4 熱修後懲戒 −3.7%，三種聖騎坦約 +22%。[懲戒稽核紀錄](https://www.mythicsim.com/wow-forever/audit-log)
- **傷害組成。** 七成以上是神聖或法術傷害：正義聖印 22%、正義審判 15%、神聖打擊 12%、奉獻 10%、憤怒聖印 9%、憤怒之錘 5%，普攻含額外攻擊約 19%。所以 60 級法傷、智力權重高於力量。[懲戒參考模擬](https://www.mythicsim.com/wow-forever/tier-list/sims/fac83329-37c2-4784-b71c-26761e2aba9b)
- **屬性。** 加速 > 熟練 > 法傷 > 致命一擊 > 智力 > 敏捷 > 力量 > 攻強。以力量為 1：1% 加速 27、1% 熟練 23、法傷 1.93、1% 致命一擊 22、智力 1.50、敏捷 1.25、攻強 0.41。參考裝已達 8% 命中上限，所以命中量到 0；熟練 6.5% 消除首領在背後的閃躲。永恆每 1% 的等級點數：命中 10、致命一擊 14、加速 10、熟練 10。[懲戒屬性](https://www.mythicsim.com/wow-forever/stat-priority/retribution-paladin)
- **參考天賦。** 神聖 12（神聖之力 5、強化聖印 5、神聖導體 2）、防護 8（神聖智慧 5、精確 3）、懲戒 31（祈福 5、強化審判 2、定罪 3、聖化審判 3、辯護 3、命令聖印 1、神聖仲裁者 1、雙手武器專精 3、懺悔 1、復仇 3、光之勇士 5、解印之怒 1）。練等常點的偏斜、正義追擊不在其中，滿級後可洗掉換神聖、防護的點數。[天賦模擬器](https://theforeverera.com/zh-tw/talents/paladin/#050050002-503-05233301001301351)
- **打法。** 開怪前上正義聖印，用手動群體打擊者（`9449`）的加速開場，結束後換回雙手武器。正義聖印與憤怒聖印在普攻前 0.4 秒內交替，觸發解印之怒的回響。審判只在正義聖印期間使用，接著是憤怒之錘、神聖打擊；單體時法力 70% 以上才放奉獻。
- **團本前配裝。** 魂鑄 6 件、雙手劍 Blade of Hanna（`2801`，通靈學院，掉落待確認）、律法聖契（`272435`）。最佳頭部是鍛造 Stalwart Helm（`250599`），鍛造 300 可學，材料為軍團鋼錠 12、瑟銀錠 80、紅寶石 10、艾澤拉斯鑽石 4、黑珍珠 20。它只比製皮的 Black Dragonscale Helm 多 1.4%，配方 `251451` 的來源尚未收錄。飾品最佳是瞬息之力護符（+2.7%），團本前能拿到的約 +1%。專業只有工程（地精工兵炸藥）+1.65%，其他專業都不到 0.1%。部落聖騎只能選不死族，三種族差距不到 1%。[懲戒 BiS](https://www.mythicsim.com/wow-forever/bis/retribution-paladin) · [懲戒飾品](https://www.mythicsim.com/wow-forever/best-trinkets/retribution-paladin)
- **相關熱修。** 12/3 修正聖化審判搭配祈福時回魔過多，兩者都點的懲戒練等續航會變差。11/19 起雙手武器專精也提高神聖傷害。[暴雪熱修](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-december-4-2026)
- **社群配置。** 排行榜前段有用 Naxx 等未開放裝備的配置（例如 Flurry Axe＋盾 +15.75%），同一配置換成團本前裝是 −12.74%。比較時先看裝備是否同階段。[懲戒社群配置](https://www.mythicsim.com/wow-forever/builds?spec=retribution-paladin)

## 懲戒聖騎（練等）

武器清單於 2026-11-30 依 40 級部落聖騎的提問核對。武器秒傷與屬性取自 Wowhead 永恆提示框，價格是當時部落拍賣場的參考。

- 單人解任務先看雙手武器秒傷。使用命令聖印且秒傷接近時，慢速、單下傷害高的武器較有利。[永恆服聖騎練等攻略](https://www.wowforeveraddon.com/guides/paladin-leveling-guide/)
- **40 級起能穿板甲**，但同等級的藍色鎖甲常比綠色板甲好，比屬性就好。
- **料理先吃攻強**：煮熟的光滑大魚（35 級，攻強 +30）營火就能煮；烤魷魚（致命一擊 +1%）要鐵爐，估計也比較弱。各料理見[料理增益](public-data-sources.md#料理增益與職業選擇)。

### 懲戒騎練等屬性

2026-12-01 核對。比較兩件裝時，先看角色等級、常用聖印、「光之勇士」實際點數，以及連打幾隻後是否常要喝水。

- **力量與攻強**。聖騎 1 力量給 2 近戰攻強。普攻、命令聖印和神聖打擊中按武器傷害計算的部分都受益。技能打出神聖傷害，也可以吃到武器傷害加成。[Method 屬性說明](https://www.method.gg/wow-forever/class-guides/retribution-paladin/bis-gear-and-stats) · [SixtySim 技能說明](https://sixtysim.com/guides/paladin/leveling/stats/)
- **直接法傷**。裝備上的法傷從低等就能提高審判、神聖打擊等技能的傷害，各技能有自己的加成比例。老吳在 1–20 級的配裝段落先看武器，再看法傷。[影片 3:20](https://www.youtube.com/watch?v=YUpK5tOcCpI&t=200s) · [Method 法傷係數](https://www.method.gg/wow-forever/class-guides/retribution-paladin/bis-gear-and-stats)
- **智力與續航**。智力增加法力上限。懲戒天賦「光之勇士」依點數額外給予面板智力 12%／24%／36%／48%／60% 的法術傷害，點滿後面板多 10 智力就多 6 法傷。影片在 35–39 級連點五點；採其他配點時照角色實際點數換算。若使用下表的智力權重，天賦收益已包含在內。[暴雪 11 月改版說明](https://us.forums.blizzard.com/en/wow/t/2360696/9) · [影片 7:50](https://www.youtube.com/watch?v=YUpK5tOcCpI&t=470s)

SixtySim 的 2026-11-05 單人任務模擬採任務裝、同級怪，計入普攻、技能與吃喝時間，模型點滿「光之勇士」。下表由 `auction_gear.py` 的 `ret_weights()` 換算：以 1 點力量為 1，命中與致命一擊換成提示框的每 1%。適用同等級、打法相近的懲戒單練，回魔與吃喝時間仍待正式服實測校準。[練等屬性](https://sixtysim.com/guides/paladin/leveling/stats/) · [模擬方法與限制](https://sixtysim.com/guides/paladin/leveling/method/)

| 等級 | 法傷 | 智力 | 1% 命中 | 1% 致命一擊 | 武器秒傷 +1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 20 | 1.28 | 0.08 | 5.4 | 4.5 | 6.6 |
| 30 | 1.03 | 0.55 | 15.1 | 10.7 | 6.3 |
| 40 | 0.88 | 0.58 | 13.8 | 11.9 | 6.3 |
| 45 | 1.04 | 1.36 | 9.9 | 9.0 | 8.1 |
| 50 | 1.16 | 0.81 | 12.3 | 11.5 | 5.6 |
| 55 | 0.95 | 0.85 | 15.7 | 11.5 | 5.8 |
| [60 打團](#懲戒-60-級打團排名與屬性) | 1.93 | 1.50 | 4.9 | 22.5 | 5.7 |

**挑力量、智力、法傷時**，先用 `forever_api.py character <名字-姓氏> --part specializations` 的 `talent_rank` 確認「光之勇士」點數。比裝時優先使用[本機 Forever Leveling BiS 等級權重](#forever-leveling-bis-等級評分)。以下力量當量及內插法只用於 SixtySim 對照。

1. **雙手武器先比秒傷。** 1 點秒傷約抵 6 點力量，換武器的收益通常最大。
2. **其他部位換成力量當量加總。** 法傷、智力乘上表權重後和力量相加。限定神聖傷害以法傷的 0.94 倍計。光之勇士不到 5/5 時，依[智力、力量與普攻換算](#智力力量與普攻換算)調低智力。
3. **命中與致命一擊另計。** 30–59 級每 1% 約抵 9–16 點力量，常比兩件裝的主屬性差距更大。

智力在 45 級附近最值錢，之後逐級降到 50 級的 0.81；55–59 級變成力量 ≥ 法傷 > 智力，敏捷升到約 0.85。60 級打團改由法傷、智力領先。

表中省略的敏捷、攻強、每 5 秒回魔、精神、耐力與護甲，收在 `scripts/auction_gear.py` 的 `RET_LEVELING`（10–60 級每 5 級一組），`auction_gear.py --spec ret` 會依角色等級自動套用。30、45、50 級的第一名是每 5 秒回魔，35、40、55、60 級是命中，代表這幾段常因缺魔或打不中拖慢。

### 懲戒練等模型比較

2026-12-07 的 48 級單練案例，遊戲內挑裝優先參考 Forever Leveling BiS，因為它的練等權重已納入 12/1 的耐力、野外怪傷害與飲食回復改動，也能對比實穿和取得來源。SixtySim 適合追查同級怪、法力與吃喝時間如何影響權重，它公開了配點、基準裝、短休息與拉怪設定。比較前重查各自的等級區間、資料日期、用途，以及玩家的光之勇士點數。例行 AH 腳本的權重來源依 `weights_source` 回報。 [Forever Leveling BiS 練等熱修](https://www.curseforge.com/wow/addons/forever-leveling-bis/files/9963458) · [SixtySim 單練方法](https://sixtysim.com/guides/paladin/leveling/method/)

- **Forever Leveling BiS**：依本機版本讀 `Data/ModelWeights.lua` 的 `PALADIN.retribution.brackets`，也要核對遊戲中是否選了自訂權重。v1.13.1 的 45–49 級預設資料，這對頭盔涉及的欄位與 v1.10.0 相同。發佈公告涵蓋多專精，個別等級與屬性以資料列為準。光之勇士點數的判讀見[插件的評分與天賦](addon-feature-guide.md#forever-leveling-bis-裝備評分)。 [12 月職業調整版本](https://www.curseforge.com/wow/addons/forever-leveling-bis/files/10068747)
- **無限副本手冊**依本機版本查 `DungeonsForeverGear/Core/BisUI.lua` 的 `SpecWeights`、`ScoreVsBisAll` 和 `ScoreOfStats`，核對是否套用自訂權重。2.2.34 的懲戒預設命中與爆擊按每點等級計分，換成每 1% 時分別乘 10、14。提示框比較護甲時，兩件共用參考值，取兩件較高的護甲與角色等級乘 4 的較大值。使用預設權重時，每點護甲得分為 `6 ÷ 參考護甲`。 [無限副本手冊 2.2.34](https://www.curseforge.com/wow/addons/dungeonsforever/files/10109287)
- **SixtySim**：12/07 讀到的懲戒練等資料仍為 11/05 產出的 `7fb69ed144`，45 和 50 級樣板皆為光之勇士 5/5，48 級權重用這兩個測點內插。頁首的 12 月職業調整公告對應團本模擬，練等資料以頁面引擎資訊和 `measure-retribution-solo` 資料的產出日期為準。 [懲戒練等權重](https://sixtysim.com/guides/paladin/leveling/stats/) · [12 月團本模擬更新](https://sixtysim.com/updates/2026-12-05-class-tuning/)
- **用同一基準重算。** 核對實穿物品 ID、詞綴與比較套裝，先依[裝備本體屬性](#智力力量與普攻換算)比較。把各模型都換成力量 = 1、命中和爆擊每 1% 再比。用 `新裝分數 ÷ 實穿分數 − 1` 報裝備評分變動，實戰則比同類怪的擊殺與休息總時間。遇到一正一負，拆出造成分歧的屬性。48 級以充能蠍殼頭盔（252581）替換狂暴者頭盔（7719），Forever Leveling BiS v1.13.1 預設權重算約 +39%，SixtySim 內插約 +51%。兩套都評為單練升級，SixtySim 的精神權重較高（0.657 對 0.124）。
- **胸甲案例（2026-12-08）。** 48 級用能量之雕花鎧甲（9966）換下恐怖圖騰自然學家外套（277221），按裝備本體多 10 攻強、316 護甲，少 10 敏捷。Forever Leveling BiS v1.14.0 算 42.37 對 55.85 分（−24%），無限副本手冊 2.2.34 算 23.10 對 19.66 分（+17%）。手冊這次以 437 點為參考護甲，敏捷權重也較低。Polestar 若標示由 Forever Leveling BiS 評分，顯示的是同一筆 −24%。

### 智力、力量與普攻換算

背包換裝、拍賣採買與插件比裝，預設採兩件裝備的本體屬性，保留原生屬性與隨機詞綴。若從實穿面板取數，先扣除兩件的護甲片加成。玩家指定要算護甲片或詢問含附魔的實穿面板時，再核對附魔並另列差額。按當前天賦算普攻、法傷與法力變化，再用同級單練權重估值。

- **普攻差額。** 用同一組增益、同一附魔基準下的面板近戰攻強差，或用 `面板力量差 × 2 + 直接近戰攻強差` 估算。同一把武器時，報 `攻強差 ÷ 14` 的基礎白字 DPS，以及 `攻強差 ÷ 14 × 武器原始速度` 的每刀差額。換武器時，分別以 `武器原始 DPS + 面板攻強 ÷ 14` 算兩把的基礎 DPS，再各乘原始速度求平均每刀。回報標明每刀是普通命中、未計爆擊及目標減傷的估值。命令聖印和神聖打擊吃武器傷害的部分按各自係數計。 [攻強與武器傷害公式](https://statrat.info/mechanics/attack-stats/) · [技能係數](https://www.method.gg/wow-forever/class-guides/retribution-paladin/bis-gear-and-stats)
- **法傷差額。** 同一套懲戒天賦用 `直接法傷差 + 面板智力差 × 0.12 × 光之勇士點數`，5/5 就用 0.60。另列法力上限差，並按實際配點處理智力倍率。這是法傷屬性差，技能每次多打多少依該技能係數。 [光之勇士改版說明](https://us.forums.blizzard.com/en/wow/t/2360696/9)
- **單練總效率。** 比較打同樣數量的怪所花的戰鬥、喝水和補血時間。用[同級單練權重](#懲戒騎練等屬性)估值時，直接乘裝備上的力量、智力、直接攻強與直接法傷差。力量權重已含普攻及武器類技能，智力權重已含天賦換出的法傷與法力續航，這兩種衍生值只列入換裝說明。配點與模型不一致時，可近似調整智力權重，從原值扣掉 `（模型轉換率 − 實際轉換率）× 法傷權重`。沿用舊版權重時標明模型版本或日期。缺少實測時，依玩家是否常因缺魔喝水說明何時值得換。護甲和耐力差另列，坦副本依防護天賦與生存需求評估。 [單練模擬](https://sixtysim.com/guides/paladin/leveling/method/)

45 級、光之勇士 5/5 的單練估算，以力量為 1 時智力 1.36，少 9 力量要 `9 ÷ 1.36 ≈ 6.6` 智力打平。可汗腰帶換下鉻鐵腰帶時，11 智力多約 6.6 法傷，少 9 力量等於少 18 攻強。用原速 2.80 秒的噬骨者，**每刀少約 3.6 點基礎白字、每秒少約 1.29 點**。按單練權重兩項相抵約 ＋6.0 力量當量，再看少 72 護甲、2 耐力及喝水需求。只取智力轉出的法傷做敏感度比較時，用 `9 ÷ (0.60 × 1.04) ≈ 14.4` 智力打平，這仍是同一練等權重下的部分估值。

### 聖騎士的力量祝福與王者祝福

- **用當前技能和面板。** 力量祝福按玩家已學等級的提示框取固定近戰攻強。王者祝福提高五項主要屬性 10%，用同一套裝備和其他增益下、尚未套用王者的面板算。王者增加的力量以每點 2 攻強換算，增加的智力依實際光之勇士點數換算法傷，另看最大法力、耐力與敏捷。優先用遊戲內兩種祝福下的面板差，能反映屬性取整。[王者祝福](https://www.wowhead.com/forever/tw/spell=20217) · [聖騎士屬性](https://foreverdb.net/stats/paladin)
- **用白字與續航作取捨。** 同武器按上節報每刀與每秒的基礎白字差。例如 182 力量、51 智力、武器原速 2.80 秒、光之勇士 5/5 時，力量祝福 5 級的 +83 攻強比王者約多 47 攻強、每刀約多 9.4 白字。王者多約 3 法傷和 75 最大法力，喝水差依實際耗藍、回魔和打怪時間判斷。單練能穩定打普通怪時優先考慮力量，坦本或打精英需要生存時優先考慮王者。隊上另一名聖騎已給力量時，可以自己補王者。同一名聖騎對同一目標只能維持一種祝福。

### Forever Leveling BiS 等級評分

從技能目錄執行 `python scripts/auction_gear.py --spec ret --candidates`，防護用 `--spec prot`。腳本目前只支援這兩系。神聖依[坦補配裝](#聖騎士坦補第一階段配裝)逐項比較治療屬性，沒有同專精評分時只列實際差額。先核對 `level`、`sources` 和 `weights_source`。角色等級取最新紀錄，物品等級和裝備需求等級只用來辨認物品與判斷何時能穿。

- **權重來源。** `scripts/leveling_bis.py` 讀已安裝的 `Data/ModelWeights.lua` 和同帳號的 `ForeverLevelingBiS.lua`，依懲戒雙手或防護劍盾選取預設或自訂權重。防護預設權重另套用儲存的傷害／生存比重。來源顯示「未讀到角色設定」時說明採用預設值。插件讀取失敗時標明備援估值（懲戒 SixtySim／滿級 MythicSim、防護固定權重）。
- **同級重算。** 取第一個 `upTo` 大於或等於角色等級的區間，不做內插。52 級取 50～54，55 級換 55～59，60 級另取滿級組。預購時用 `--level <能穿的等級>` 重算新舊兩件及屆時可穿的庫存。跨等級、專精或模型的原始分數不可相減。
- **單件特效。** v1.16.2 以 `Data/Items.lua` 和 `Overrides.lua` 為準，隨機詞綴依 `Tables.lua` 的詞綴樹和物品屬性預算換算。按專精合併 `ItemEffects.lua`、`ModelEffects.lua`，套用角色等級及已選的敵人類型。`effect_stats` 是特效的屬性當量，`effect_score` 已計入總分，不能再加進面板攻強、法傷或白字傷害。若 `stats_source` 為 `tooltip`，基礎屬性沿用提示框。若 `weights_source` 顯示資料不完整，先在遊戲確認特效裝的評分再推薦。
- **比較基準。** `--candidates` 的 `score` 是候選分數，`vs_equipped` 比實穿，掛單的 `vs_owned` 比同部位目前能穿的最佳持有裝。戒指、飾品比最佳兩件中分數較低的那件。防護劍盾登出時，懲戒雙手武器可能只有 `vs_owned`。缺少比較欄位時先查 `owned` 和庫存來源，確認是否真的空裝。玩家附圖時先[核對提示框的升降級](#核對提示框的升降級)。
- **採買。** 將 `--candidates` 換成 `--json`，查看同部位 `slots[].owned` 與 `baseline`。先列可免費換上的庫存。買裝列「基準裝分數 → 候選分數、增減百分比、一口價」，百分比用 `gain ÷ baseline × 100`。空位或零分只列分差。相對實穿升分、相對最佳持有裝沒有提升時，沿用持有裝。生存屬性增加但綜合降分時，另列取捨，不列為一般升級。
- **任務獎勵。** 依[任務獎勵反查](public-data-sources.md#任務獎勵反查)取得物品 ID 與提示框，使用同一次查詢的 `weights` 和對應角色、專精、等級的 `leveling_bis.ItemData`，以 `auction_gear.scored_item(payload, item_id, bonus, slot, weights, item_data)` 重算獎勵。任務接取等級只用來篩選任務。缺少關鍵屬性時標明無法確認分數。

### 核對提示框的升降級

1. **讀圖中的比較結果。** 找 Forever Leveling BiS 的專精列，先報候選裝、對比裝、分差與升降方向。若選了其他套裝，沿用圖中的對比裝。顯示「不適用」的專精跳過。Polestar 標明「由 Forever Leveling BiS 評分」時算同一筆。其他區塊的綠字、物品等級和「最佳的百分比」都不能當成換裝增幅。
2. **對照兩件裝備。** 依[等級評分](#forever-leveling-bis-等級評分)核對插件版本、等級區間、專精設定、詞綴與雙方的 `effect_score`。提示框描述以玩家遊戲內截圖為準，評分用插件的 `dps` 和特效當量。附魔、套裝、未估分的特效與滿級命中上限另查。若仍有落差，列出未確認的差異，暫緩把該件列為升級。
3. **核對百分比。** 遊戲整數用 `tooltip_percent`，直接由分差占基準分數的比例取整。不要拿已留一位小數的 `percent` 再四捨五入。`tooltip_percent` 為空時只報分差。

52 級懲戒實測（v1.16.2）瑟萊德絲公主的節杖（17766）含 123.2 分特效，共 775.8 分。亞歷山大的戰斧（13003）依插件的 48.12 秒傷計為 740.9 分。換上後少 34.9 分，`percent` 為 −4.5%，遊戲顯示 −4%。即使節杖放在背包，也應保留節杖、略過戰斧。

52 級防護實測（v1.16.1，傷害占比 45%）從巫士之豐饒斗篷 23.12 分換防衛者之蜘蛛斗篷 18.49 分，減少 4.63 分（約 20%）。少 8 智力的損失超過多出的 4 耐力、3 防禦及 1 護甲。從 repo 根目錄執行 `python -m unittest scripts.test_auction_gear` 驗證。

### 按角色天賦比較拍賣裝

以下指令以懲戒為例。防護改用 `--spec prot`。神聖依[坦補配裝](#聖騎士坦補第一階段配裝)比對治療裝，另查[對應物品的拍賣行情](auction-market.md#現價用哪個來源)，略過腳本評分。查 60 級用裝時確認等級篩選包含 60 級物品。

做 AH 配裝或在練功採買中推薦裝備時，先讀 [本機設定](local.example.md#決定與目標) 的天賦基準和護甲偏好，再從技能目錄執行下列指令。`名字-姓氏` 用指定角色的 API slug，查主角色時拍賣指令可省略 `--character`。角色排除布甲時，候選指令加 `--no-cloth`，從持有裝及掛單候選排除布甲護甲，照常比較背部的披風。

```text
python scripts/forever_api.py character 名字-姓氏 --part specializations
python scripts/forever_api.py character 名字-姓氏 --part equipment
python scripts/auction_gear.py --spec ret --character 名字-姓氏 --candidates --below 60 --ahead 5
```

1. **確認這套天賦。** 在 `specialization_groups` 找要比較的專精，讀 `is_active`、`spent_points` 及每個 `talent_rank`。照玩家最新確認的配點基準算，若軍械庫仍停在較舊的點數，附兩邊時間。各專精分別取自己的配點。若登出時啟用防護，核對另一套武器和護甲是否在背包或銀行。分別標出天賦、穿著和拍賣資料的台灣時間。
2. **分開列評分與實戰差額。** 按 [Forever Leveling BiS 等級評分](#forever-leveling-bis-等級評分)比較同專精裝備。`score` 已套用屬性權重，命中與致命一擊按每 1% 計。另依[智力、力量與普攻換算](#智力力量與普攻換算)估算實際天賦點數及日常祝福下的普攻、法傷與續航。前後套用相同祝福，力量祝福的固定攻強在同武器下抵銷，王者祝福會改變主要屬性。這些換算不再加進插件分數。
3. **逐部位找替換。** 候選 JSON 的 `owned` 包含穿著、背包、銀行及信箱。用 `where=equipped` 對照軍械庫的實穿欄位，兩邊裝備不同時採用較新紀錄。先列出實穿到已有裝備的免費升級，再把同部位的掛單和可立即換上的最佳持有裝比較。依[裝備本體屬性](#智力力量與普攻換算)算差額，馬刺等功能另列。兩枚戒指或兩件飾品要指出換哪一格，並核對唯一裝備限制。留意信箱裡下一級能穿的裝。
4. **重排掛單。** `offers` 包含指定等級範圍內的降級品。固定屬性裝即使缺提示框也可能有插件分數。選入建議和匯入行前，逐件核對 `subclass` 是否符合角色的護甲偏好。用 `tooltip` 或遊戲內提示框核對專業／職業需求、直接法傷、限定神聖傷害和套裝啟用條件。雙手武器依[武器詞綴與秒傷](#武器詞綴與秒傷)比較秒傷、單下傷害、速度和擊中效果。特效另看觸發條件、冷卻與目標類型，例如[聖力手套對不死生物的懲擊](https://www.wowhead.com/forever/tw/spell=1330855)。推薦薄甲時列出會損失的耐力與護甲。
5. **報換裝差額和買價。** 每件懲戒升級寫換下哪件、普攻每刀與每秒增減、法傷差與喝水取捨。以底名供搜尋，附後綴和單件買價。提示框只顯示英文時，依同一物品 ID 查軍械庫或 DungeonsForeverGear 繁中名稱。`price` 是銅幣，`units_at_price` 是同一組掛單在最低價的件數，`units` 是該組總件數。`units_at_price` 為空時只報最低價與總掛單量。依每筆 `price_source` 標明行情時間，掃描無法確認後綴而回退至 API 時，該後綴用 API 快照時間。總花費只加實際建議一起買的物品。

### 武器詞綴與秒傷

1. **核對同一張掛單。** 用物品 ID、`bonus_lists` 和一口價確認詞綴，再比對物品等級、傷害區間及速度。有該掛單的台服遊戲內提示框或截圖時，以它為準。按 `(最低傷害 + 最高傷害) ÷ (2 × 速度)` 核算武器秒傷，再用[普攻換算](#智力力量與普攻換算)列出攻強、每刀與白字秒傷差額。
2. **確認法系詞綴是否降低武器傷害。** `ItemBonus.Type = 54` 的詞綴會降低武器傷害。Wowhead 的詞綴提示框可能已顯示正確法傷，傷害區間卻沿用底武。用 `auction_gear.py --candidates` 回傳的 `dps` 和 `tooltip`，兩者已按[武器傷害資料](../data/caster-weapon-damage.json)校正。資料缺該武器或物品等級對不上時，等該掛單的遊戲內提示框確認後再排入升級及購物清單。 [ItemBonus 類型定義](https://github.com/wowsims/forever/blob/v1.0.37/tools/database/dbc/enums.go) · [武器傷害計算](https://github.com/wowsims/forever/blob/v1.0.37/tools/database/dbc/item_damage.go)
3. **更新與驗證。** 用對應客戶端 build 的 `ItemBonus` 表，取 `Type = 54` 的 `ParentItemBonusListID`。武器傷害區間取 WoWSims `db.json` 和 `leftover_db.json` 的 `scalingOptions["0"].reducedCasterWeaponDamage`，對齊物品等級與速度。以 2026-12-11 台服 PvP 部落為例，導魔師之斷脊者（`15264 / 12909`）是 80–120、速度 3.10，重算 32.26 秒傷，遊戲顯示 32.3。野熊之斷脊者（`15264 / 12722`）是 107–162、速度 3.10，約 43.39 秒傷。更新後跑 `python3 -m unittest scripts.test_auction_gear`，再跑一次練功採買核對買點。 [永恆 1.60.1.71346 的 ItemBonus](https://wago.tools/db2/ItemBonus/csv?build=1.60.1.71346&locale=zhTW) · [WoWSims 武器資料](https://github.com/wowsims/forever/tree/v1.0.37/assets/database)

### 懲戒騎洗點與換裝

玩家考慮洗滿「光之勇士」時，先回答穿原裝就能得到多少法傷，再看哪些拍賣品值得換。沿用[按角色天賦比較拍賣裝](#按角色天賦比較拍賣裝)的天賦、裝備與掛單快照。另從技能目錄執行 `python scripts/forever_api.py character 名字-姓氏 --part statistics`，讀 `intellect.effective`。雙天賦角色若穿防護裝登出，要用懲戒裝的面板智力，或明列試算假設。

- **穿原裝洗點。** 其他智力加成相同時，額外法傷為 `面板智力 × 0.12 ×（新天賦點數 − 舊天賦點數）`。例如面板 50 智力，2/5 升至 5/5，天賦法傷從 12 升至 30，淨增 18，憤怒之錘再縮短 0.6 秒。角色原有的法傷面板已含舊天賦。每個技能實際多打多少，還要乘上技能係數。[暴雪天賦改版說明](https://us.forums.blizzard.com/en/wow/t/2360696/9)
- **檢查點數怎麼挪。** 依角色原配點檢查層數和前置，列出要挪的點數與代價。例如 43 級、光之勇士 2/5、偏斜 4/5，且懲戒前五層已有 31 點時，可挪 3 點偏斜，少 3 個百分點招架。若每次升級都點光之勇士，46 級同樣能點滿。40 級、31 個可用點數的雙手懲戒範例也能保有神聖仲裁者與解印之怒。先在懲戒前五層投入 25 點，含懺悔 1/1，再點滿光之勇士，最後點解印之怒。[偏斜](https://theforeverera.com/zh-tw/talents/paladin/deflection/) · [40 級配點範例](https://theforeverera.com/zh-tw/talents/paladin/#--05233101201301351.l40) · [解印之怒的前置與觸發](https://theforeverera.com/zh-tw/talents/paladin/unsealed-wrath/)
- **用同一批掛單重排。** 在舊配點和新配點下，依[智力、力量與普攻換算](#智力力量與普攻換算)各自比較掛單與同部位可換上的最佳持有裝。介於兩個有公布權重的等級時，可用相鄰兩組權重核對排序。若排序反轉或分數接近，說明各打法的取捨。額外法傷相近時，對照力量、命中、耐力、護甲和附魔，也看薄甲是否會增加拉多隻怪時的補血與休息時間。 [單練模型與取樣](https://sixtysim.com/guides/paladin/leveling/method/)

43 級比裝範例，取 2026-12-04 02:35 的台服 PvP 部落完整掃描，涵蓋允許布甲的比較。實際採買依角色的護甲偏好篩選，再重查價階。

| 換裝 | 光之勇士 5/5 的差額與取捨 |
| --- | --- |
| 狂暴者頭盔 → 已持有的冰鐵之盔 | +10 智力換算為 +6 法傷，另有 +128 護甲、+1 力量、−1 耐力、−1 個百分點致命一擊。若原裝 50 智力、光之勇士 2/5，洗點和換頭合計多 24 法傷。[冰鐵之盔](https://theforeverera.com/zh-tw/items/10763/) |
| 力量之雕花鎧甲肩鎧 → 紅色魔紋護肩（1 金） | +15 智力、+7 直接法傷，合計 +16 法傷。少 13 力量、240 護甲，適合偏單隻怪的打法。[永恆物品提示框](https://nether.wowhead.com/forever/tw/tooltip/item/10029) |
| 已持有的冰鐵之盔 → 紅色魔紋頭帶（1 金 50 銀） | 多 10 智力、19 直接法傷，合計 +25 法傷。少 14 力量、7 耐力、290 護甲。若只和原穿的狂暴者頭盔比，會算成 +31 法傷。[永恆物品提示框](https://nether.wowhead.com/forever/tw/tooltip/item/10033) |

### 懲戒練等兼坦的採買順序

玩家指定練等主懲戒、副防護時，先按實際懲戒天賦比較單練升級。兩件的練等收益和買價接近時，優先選進副本後也穿得到的那件。角色登出時啟用哪套天賦只用來辨認穿著，平常的分工以本次需求或 `local.md` 為準。

- **按兩套實穿裝比較。** 用[拍賣裝比較指令](#按角色天賦比較拍賣裝)取懲戒候選。查坦裝時將同一指令的 `--spec ret` 改為 `--spec prot`，一併查單手武器和盾牌。防護按原坦裝比較耐力、護甲、防禦與格擋，再看法傷帶來的仇恨。雙手武器只算懲戒收益。
- **共用裝按實際效果估值。** 同時加傷害和治療的裝備，只取傷害部分評估這兩系。智力帶來的法力仍有用，「光之勇士」的額外法傷按該套天賦實際點數計。只考慮洗滿時，把 5/5 列為另一種試算。
- **先看換下什麼。** 例如用守護皮甲護腕換碎山護腕，得到 6 智力和 6 法傷，但少 5 力、11 耐及 65 護甲。即使買價低，也要有足夠的單練提升才值得買。背包已有的耐力、防禦加法傷板甲，則可以直接留作坦裝。[守護皮甲護腕](https://www.wowhead.com/forever/tw/item=4260) · [碎山護腕](https://www.wowhead.com/forever/tw/item=13199)

### 聖騎三系共用裝備

2026-12-01 核對。練等兼坦或補時，各自對照角色現有的懲戒裝、坦裝或補裝。先算懲戒單練的換裝差額，再列出進副本換穿會增減多少耐力、防禦、法力或治療。若單練收益接近，依玩家常擔任的副本角色選裝。已經有合用的兩件時，共穿一件只會空出背包格，要另外衡量買價。[玩家版裝備對照](../../../../guides/paladin/#shared-gear)

| 永恆提示框 | 配裝判讀 |
| --- | --- |
| 傷害和治療效果最多提高 15 點 | 懲戒的法術、坦克的神聖傷害與仇恨、補師的治療都受益。40 級魔法之雕花鎧甲肩鎧與同底名的 13 力款護甲相同，依 40 級單練模型，兩款收益接近。常補副本時，前者多 15 治療。[魔法肩](https://www.wowhead.com/forever/tw/item=9971?bonus=12734) · [40 級模擬](https://sixtysim.com/guides/paladin/leveling/stats/?level=40) |
| 神聖法術造成的傷害最多提高 24 點 | 這行對聖光術與聖光閃現的治療加成為零。37 級神聖懲戒之巨刃戰斧是雙手武器，持盾坦怪時需要換武器。[戰斧詞綴](https://www.wowhead.com/forever/tw/item=1640?bonus=12759) |
| 治療效果為主，另有少量法傷 | 例如 30 治療約對應 10 法傷。補裝用治療值，懲戒與防護的傷害用法傷值。若另有智力，只有啟用點了光之勇士的天賦配置才有該天賦的傷害轉換，5/5 時每多 10 面板智力加 6 法傷，治療加成為零。[永恆物品規則](https://worldofwarcraft.blizzard.com/zh-tw/news/24303313) · [光之勇士](https://us.forums.blizzard.com/en/wow/t/2360696/9) |

防護先看換裝後的耐力、護甲、防禦與盾牌，再比較拉怪仇恨。防衛者之野戰鎧甲護手有 9 耐、3 防禦，另給 4 傷害與治療，適合從庫存找來當坦裝。暴雪曾把防騎副本套裝的力量改成法術強度，以提高防騎傷害。共用一件能省下第二套的花費，實際掛價仍依當期同物品、同後綴的紀錄查價。[護手詞綴](https://www.wowhead.com/forever/tw/item=9287?bonus=12754) · [暴雪 11/17 熱修](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-17-2026) · [拍賣比價](auction-market.md#法傷與物理後綴比價)

### 雙手武器

1–60 級各階段的副本武器、拍賣場替代品及兩陣營的任務路線，見[懲戒騎練等武器](ret-leveling-weapons.md)。下表是 2026-11-30 部落市場的選項。

| 需要等級 | 武器 | 秒傷・速度 | 屬性或效果 | 來源與當時價格 |
| --- | --- | --- | --- | --- |
| 39 | 夜刃 | 43.4・3.5 | 擊中時暗影箭 161～301 | 拍賣場，40～58g |
| 39 | 女巫之怒 | 38.9・2.8 | 擊中時暗影箭 150 | 拍賣場，4～5g |
| 40 | 枯木憎恨斬斧 | 34.6・3.7 | 力量 +13、法術強度 +15 | 拍賣場約 3g，祖拉雷克掉 25% |
| 43 | 噬骨者 | 42.0・2.8 | 力量 +23、耐力 +10 | 拍賣場約 5g |
| 43 | 劊子手之斧 | 41.8・3.8 | 力量 +23、命中 1% | 拍賣場 6～26g |
| 44 | 斬首者康恩 | 47.4・3.6 | 擊中時流血 15 秒共 500 | 拍賣場約 74g |
| 45 | 布蘭卡德的戰錘 | 43.4・3.1 | 力量 +20、耐力 +15 | 拍賣場約 15g |
| 47 | 好戰者、真銀聖劍 | 45.0 | 命中 3%／觸發神聖護盾 | 拍賣場 15～29g |

- 39～42 級在當時上架的武器中，夜刃的面板秒傷最高。43 級的噬骨者、劊子手之斧都有 +23 力量，約增加 3.3 點武器秒傷，當天也較便宜。比較總傷害時還要看夜刃的暗影箭觸發，以及劊子手之斧的命中。
- **自己做不划算**：永恆新增的鍛造雙手武器秘銀戰錘（38 級，32.6）、秘銀巨刃劍（40 級，34.6）、充能秘銀戰斧（43 級，37.3）秒傷都低於同等級拍賣場藍武。設計圖是拾取後綁定，秘銀巨刃劍的設計圖要刷混血木爪豺狼人（1.31%）。
- 其他部落任務選項有菲拉斯「靈魂武器」的山嶺巨人的意志（39.5 秒傷，前置 8 個）和 47 級的拉格羅爾最好的棍子（40.3 秒傷）。有克羅多克要塞團時，兩陣營都能從「馬戈之眼」選 41.18 秒傷的雙手錘。

### 拍賣場找升級

`scripts/auction_gear.py --spec ret`（防騎用 `--spec prot`）逐部位比較拍賣場和角色持有的裝備，列出現在能穿與 `--ahead` 級內（預設 5）的升級、最低價與件數。部位、護甲類型與需求等級讀 DungeonsForeverGear 的資料，所以要在裝了插件的電腦上跑。

- **比較基準**：持有的物品裡，對這個天賦分數最高的那件，範圍含身上、背包、銀行和信箱。內建裝備管理員的套裝存在伺服器，存檔讀不到，兩套都用這個基準。手指、飾品各有兩格，比的是兩件中較差的那件。
  - 身上的裝備若不在 DungeonsForeverGear 資料表，部位與護甲類型改從 Wowhead 提示框判讀，標頭可能顯示英文名。背包、銀行與信箱的物品只認資料表；永恆新出的任務獎勵放在包裡時，換上身後重跑。
  - 2026-12-07 曾漏算身上的座狼束縛者足靴（275003，力量 10、智力 15），腳部改拿背包較差的閃避之靴比，練功採買誤列三雙 +21.4 的靴子。
- **資料新舊**：角色和拍賣各自取本機與 API 較新的一份，標頭印出兩邊時間；`--character-source`、`--source` 可以指定只用一邊。
  - 角色：Syndicator（`/reload`、登出時存）對角色 API（登出時更新）。API 較新時，Syndicator 的背包、銀行、信箱和先前穿著的物品仍算持有。
  - 拍賣：拍賣小幫手最近一次完整掃描（摘要模式也算）對拍賣 API 的每小時快照。拍賣小幫手只記「當天看過最多幾件」，下午賣掉的晚上還在；同一趟有無限副本手冊快照時，用快照確認還在架上並取它的件數。快照只按物品 ID 計，隨機屬性要另外推算哪些後綴還在：
    - 後綴價格低於底名最低價（`m`，最近一次掃描的最低價）的，已經賣掉。
    - 只剩 1 件時，架上就是價格等於最低價的那個後綴。
    - 剩下的件數加起來等於快照件數，就用掃描；對不上的物品改取 API。

    2026-11-30 核對：
    - 沒有這些處理時，掃描比 API 多出 66 件早已賣掉的裝備。
    - 18:03 那次，1006 種隨機屬性物品有 599 種可以從掃描確認。
- **隨機屬性**：拍賣 API 每筆掛單附 `bonus_lists`。拍賣小幫手資料庫的鍵是 `gr:<物品>:<序號>`，序號照插件的 `Data_Forever/Suffixes.lua` 換回 bonus ID。屬性取自 Wowhead 永恆提示框（`?bonus=`），快取在系統暫存資料夾；官方物品 API 對永恆以前的物品多半回 404。遊戲裡的名稱是「後綴＋底名」（猛虎之銀石項鏈），腳本在後面附上「搜尋「銀石項鏈」」。拍賣場要搜底名：2026-11-30 站主用全名搜不到，搜「上尉肩胄」則把猛虎之、能量之上尉肩胄分成兩列，各自列出價格與件數。給站主複製的名稱和購物清單也用底名。
- **線上**：`owner_sync.py` 推送時呼叫 `analyze()`，只用本機掃描和 Syndicator 算好，私人 MCP 的 `get_gear_upgrades` 回傳這份結果，見[站主存檔上線](owner-sync.md)。
- **等級權重**依 [Forever Leveling BiS 等級評分](#forever-leveling-bis-等級評分)核對。計分含裝備本體與已辨識的詞綴，武器加計秒傷和相對基準速度。

### 任務獎勵

用 `quest_rewards.py --class paladin --sub 板甲,鎖甲,雙手斧,雙手錘,雙手劍,長柄武器` 依等級列出，見[任務獎勵反查](public-data-sources.md#任務獎勵反查)。2026-11-30 列出的部落任務裡，懲戒值得做的：

- **塵泥沼澤，沒有前置**：莫格穆洛克的任務（38 級接）選厚食人魔腰帶（力量 +10、敏捷 +7）；雛龍最惡劣了！（39 級接）選雛龍鱗項鍊（力量 +7、精神 +7）。
- **加基森→藏寶海灣**：斯杜雷的貨物、給馬克基雷的貨物（40 級接，任務 45）選斷骨長靴（板甲，力量 +10、敏捷 +9）。
- **長連續任務**：大河林地血主競技場 9 個任務，最後選血腥運動指環（攻擊強度 +22）；奧格瑪德蘭·杜佛斯的奧達曼項鍊任務 7 個，得加卡爾的強化項鍊（法術強度 +12）。
- **任務等級偏高**：巴德蘭「破碎的聯盟」（40 級接，任務 50，要殺兩條黑龍）選戰鑄胸甲（板甲，力量 +24）。
- **45 級以後**：灼熱峽谷的熔岩板甲護腿、手套（兩陣營都能接），辛特蘭惡齒村「分離的痛苦」的強化木板腿甲（力量 +17）。

#### 弗丁印記任務線

2026-12-08 核對台服官方任務 API、永恆任務資料與 DungeonsForeverQuest 的獎勵表。弗丁印記 `15411` 是《在夢中》`5944` 的擇一獎勵，拾取後綁定，提供 26 攻擊強度及 1% 致命一擊。起始三個任務顯示任務等級 56，部落及聯盟角色 52 級可接。 [弗丁印記](https://www.wowhead.com/forever/item=15411) · [在夢中](https://wowf.io/tw/quests/5944)

1. **東瘟疫之地起點。** 在西側河東岸小屋外找提里奧·弗丁（`/way #1423 5.2 35.6`）。部落從奧格瑪搭幽暗城飛船到提里斯法林地，往東過亡靈壁壘和西瘟疫之地。過東瘟疫入口的橋後沿河東岸北上。 [NPC 位置](https://metabot.gg/zh_TW/wow-forever/npcs/tirion-fordring-1855) · [部落飛船路線](https://www.wowhead.com/forever/guide/flight-points-zeppelins-and-ships#horde-zeppelin-and-airship-routes-in-forever)
2. **同時接三項前置。** 惡魔之犬 `5542` 打 20 隻瘟疫幼犬、5 隻瘟疫犬、5 隻狂怒的瘟疫犬。血染的天空 `5543` 打 30 隻瘟疫蝙蝠。腐肉蟲 `5544` 收 15 塊食腐蟲肉塊。三個都交完才接救贖 `5742`，接著做遺忘的記憶與失落的榮耀。 [惡魔之犬](https://wowf.io/tw/quests/5542) · [血染的天空](https://wowf.io/tw/quests/5543) · [腐肉蟲](https://wowf.io/tw/quests/5544)
3. **愛與家庭。** 在西瘟疫之地凱爾達隆（`65.7, 75.4`）找畫家瑞弗蕾，組隊從斯坦索姆正門進血色堡壘。找到畫著兩個月亮的畫，取回「愛與家庭」再回東瘟疫找弗丁。 [取畫任務](https://www.wowhead.com/forever/tw/quest=5848) · [完整任務鏈](https://foreverdb.net/guides/dungeon-quest-chains/in-dreams)
4. **壁爐谷護送。** 回報尋找米蘭達並接下血色幻象，請米蘭達施放偽裝。到壁爐谷（西瘟疫之地 `42.0, 14.8`）向泰蘭·弗丁交血色幻象，再組隊做精英護送《在夢中》。永恆熱修把偽裝延長為 1 小時。 [護送任務](https://www.wowhead.com/forever/tw/quest=5944) · [官方熱修](https://us.forums.blizzard.com/en/wow/t/2403040)
5. **交任前擇一。** 懲戒輸出可選項鍊弗丁印記（`15411`）。[防護與神聖雙修](#58-級到團本前)優先考慮治療用的[弗丁徽記之戒](https://www.wowhead.com/forever/tw/item=16058)（`16058`）。若 `5944` 已完成，查持有裝再推薦替代品，完成紀錄本身無法判斷當時選了哪件。

### 插件推薦怎麼看

- **DungeonsForever 的 BIS**：內建資料只有 20、30 級和 60 級團前，其他等級的「自動方案」是插件現算。「製造」分頁只拿可製作的裝備互比，百分比是和 BIS 的差距，不含拍賣場上的世界掉落藍武。
- **GearInsight 的推薦裝備**：多半是副本拾取後綁定的掉落，適合用防護打本時順便拿。
- 兩邊都可能推薦另一陣營或需要聲望的獎勵，照[任務獎勵反查](public-data-sources.md#任務獎勵反查)核對陣營。
- 拍賣場的等級篩選設成 40 時，看不到 39 級的武器；物品要 41 級才能穿時也一樣。搜尋前把範圍放寬，聖騎不能用的法杖略過。
