# 職業配裝屬性

查證日：2026-11-29（台灣）。團本 2026-12-09 才開放，60 級團本的配裝目前是攻略預測。開團後或本檔超過一個內容階段沒更新時，先重查再回答，新結果寫回本檔並更新日期。

## 查證方式

- 搜尋「職業＋專精＋stat priority」時，結果常混進正式版（Midnight 12.x）、MoP 經典版或探索賽季，只採網址或標題含 `forever` 的頁面。
- 舊經典版的屬性優先序只能當線索：永恆改了屬性系統和許多天賦，見下節。
- 2026-11-29 實測：Icy Veins 永恆頁對自動抓取回 403。Wowhead 永恆攻略頁只抓到頁首，內文沒有載入，需要時請使用者在瀏覽器開。可讀的是 [ConquestCapped](https://conquestcapped.com/guides/wow-forever/) 與 classicwow.gg，兩者同時有資料時以更新日期較新的為準。
- 技能和天賦的台服名稱以 [Wowhead 永恆繁中](public-data-sources.md#wowhead-永恆繁中)為準。本檔括號內的英文是攻略原名，中文名稱尚未逐一核對。

## 永恆的屬性系統

各職業共用，來源：[Destructoid](https://www.destructoid.com/how-does-spell-power-work-in-wow-forever/)、[Warcraft Tavern](https://www.warcrafttavern.com/forever/guides/stats/)、[RankedBoost](https://rankedboost.com/world-of-warcraft/forever/stats/)（後者依測試版檔案與藍帖整理，未經實測）。

- **法術強度**：物品上的「+傷害／+治療」統一稱法術強度。加治療的部分有 1/3 也算成法術傷害，所以治療裝在單練時也有用。每個法術各自有係數。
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
