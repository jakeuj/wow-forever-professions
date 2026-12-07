# 坐騎與營地商人

## 坐騎

- **科多馱運獸韁繩**（`262766`，召喚法術 `1301636`）是單人地面坐騎，跑速 +100%，背上的貨箱是外觀。召喚法術只有騎乘效果。部落在貧瘠之地十字路口西側找歐卡瑪奇（`49.6, 28.8`），以 6,000 商人貢獻點兌換。需杜洛塔物資流通（補給聲望 `2587`）崇拜、角色 60 級和中級騎術。 [永恆物品與商人](https://www.wowhead.com/forever/item=262766/reins-of-the-pack-kodo) · [騎乘法術](https://www.wowhead.com/forever/spell=1301636/pack-kodo) · [速度與座標](https://classicwowforever.com/mounts/pack-kodo/)
- **截至 2026-12-05**，台服正式服公開清單裡，商人坐騎與雙載坐騎都沒有已確認的取得途徑。重查時以永恆正式服的物品取得來源與坐騎法術為準。封測挖出的 Spectral Wolf Pack 曾被解讀為可以帶隊友同行，暴雪已澄清該批素材未安排在永恆推出。 [正式服坐騎清單](https://www.wowhead.com/forever/guide/collections/mounts-locations-appearances) · [封測挖掘紀錄](https://www.wowhead.com/ptr-2/news/potential-new-mounts-pets-and-cosmetics-discovered-in-latest-wow-forever-build-383463) · [暴雪藍帖](https://eu.forums.blizzard.com/en/wow/t/datamined-in-the-latest-beta-build/636148/1)

## 賣雜物與修裝

| 道具 | 功能 | 取得與使用 |
| --- | --- | --- |
| 材料機器人 `279950` | 買材料、賣雜物 | 工程學 20 向訓練師學，製作後放在營火旁。 [物品](https://wowamobi.com/items/279950) · [工程學營地功能](https://www.warcrafttavern.com/forever/guides/engineering/) |
| 修理機器人 `279949` | 買材料、賣雜物、修裝 | 工程學 140，藍圖 `273092` 由死亡礦坑斯尼德掉落，也能從拍賣場買。成品放在營火旁，紮營道具共用 1 小時冷卻。 [藍圖與台服掉落](https://wowamobi.com/items/273092) · [營地商人功能](https://www.warcrafttavern.com/forever/guides/camping-objects-buffs/) |
| 修理機器人74A型 `18232` | 賣雜物、修裝，持續 10 分鐘 | 工程學 300。到黑石深淵點傀儡統帥阿格曼奇旁地上的結構圖 `18235` 學習，可在副本直接部署。 [永恆物品](https://wowamobi.com/items/18232) · [結構圖位置](https://www.magicgameworld.com/where-to-find-the-field-repair-bot-74a-schematic-in-wow-forever/) |

## 營地修理機器人查價

查台服 PvP 部落時，用 `279949` 查營地成品、`273092` 查藍圖。成品在官方 113 號市場的 `/commodities`，藍圖在同市場的單件端點。從 repo 根目錄執行，可同時讀兩邊價階並比對最近的完整掃描。 [現價來源與掛單驗證](auction-market.md#現價用哪個來源) · [官方快照時間](battlenet-api.md#拍賣快照更新時間)

```powershell
python .agents/skills/wow-forever/scripts/auction_changes.py --ids 279949 273092 --live --history 0
```

報每件最低直購價、該價位件數、總上架量與快照的台灣時間。阿莫比物品頁若顯示「聯盟＋部落」，查部落價時看分陣營明細或官方 113 號快照。
