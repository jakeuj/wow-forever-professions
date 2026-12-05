# 暗月馬戲團

台服《魔獸世界：永恆》，2026-12-05 查證。檔期按遊戲內日曆，獎券依永恆任務資料與實際交付，套牌依當期官方公告與領獎結果。

## 檔期與位置

- 2026-12-07（一）在莫高雷開營，12/13（日）是最後一個完整活動日。營地在雷霆崖西南方山腳（`37, 38`）。永恆事件 `264` 列 12/7 04:00 到 12/14 04:00，頁面未標時區。回答台服確切開營與收攤時刻前查遊戲內日曆。下次活動重查日期與地點，營地在莫高雷與艾爾文森林輪替。 [永恆世界事件](https://www.wowhead.com/forever/tw/event=264) · [營地與雙陣營路線](https://www.wowhead.com/forever/tw/guide/darkmoon-faire-event-overview-guide)
- 本次與首批團本開放重疊。團本開放時刻看[團本開荒與備戰](raid-preparation.md#開放與開荒)。

## 獎券與備料

暗月獎品券是貨幣 `515`。下表為一份的交付量，同一列任選一項即可。製成品可以請人代工或買成品，交付角色只需符合任務條件。券數已用台服 `static-forever-tw` 的 `/data/wow/quest/{id}` 下 `rewards.currency` 核對，接取等級與份量參照永恆任務資料。 [永恆交付表與 NPC 座標](https://www.wowhead.com/forever/tw/guide/darkmoon-faire-event-overview-guide#earning-darkmoon-faire-prize-tickets-and-reputation-in-wow-forever)

| 等級 | 每份交付材料（物品 ID） | 獎券 | 莫高雷交付 NPC |
| --- | --- | ---: | --- |
| 30+ | 鮮豔的羽毛 ×5（`5117`） | 12 | 亞布·尼比蓋爾（`37.5, 39.6`） |
| 40+ | 邪惡的蝙蝠眼 ×10（`11404`）或發光的蠍血 ×10（`19933`） | 20 | 亞布·尼比蓋爾（`37.5, 39.6`） |
| 40+ | 緻密砂輪 ×8（`12644`） | 20 | 克莉·希克斯（`37.8, 38.9`） |
| 40+ | 瑟銀零件 ×6（`15994`） | 20 | 瑞林（`37.1, 37.2`） |
| 40+ | 毛皮護甲片 ×8（`15564`） | 20 | 克洛諾斯（`37.2, 37.7`） |

- **聲望門檻。** 先確認交付角色看得到哪個任務。羽毛 `7902` 在 API 的聲望上限欄位為 2500，同名 `82323` 未列聲望要求。20 券任務達門檻後可查對應的續交任務，例如力量儀式 `82276` 和更多的緻密砂輪 `82277` 都給 20 券，前者另給 100 聲望，後者的獎勵未列聲望。資料庫的聲望欄位與攻略描述有差異，大量採買前先交一份，確認當前任務及後續是否可重接。 [力量儀式](https://www.wowhead.com/forever/tw/quest=82276) · [更多的緻密砂輪](https://www.wowhead.com/forever/tw/quest=82277)
- **50 券換暗月收藏箱。** 吉瓦斯·葛萊蓋特在 `37.3, 37.7`，收藏箱 `19291` 是唯一 14 格包。若部落角色可完成引導任務 `7926` 領 5 券，4 份羽毛（20 根）可湊到 53 券。從零也能交 3 份 20 券材料拿 60 券。若目的只是擴包，同時查 14 格符文布背包 `14046`。 [部落引導任務](https://theforeverera.com/en/quests/7926/) · [永恆兌換表](https://www.wowhead.com/forever/tw/guide/darkmoon-faire-event-overview-guide#spending-darkmoon-faire-tickets-in-wow-forever) · [符文布背包](https://www.wowhead.com/forever/tw/item=14046)
- **1,200 券換一條項鍊。** 暗月護符 `19491` 和暗月寶珠 `19426` 的台服物品提示皆要求 60 級才能裝備。從零一路交 20 券任務需 60 份。全走砂輪是 480 顆，若全部自製則需 1,920 個厚重的石頭 `12365`。鍛造 225 學緻密砂輪，每顆用 4 個厚重的石頭。 [暗月護符](https://www.wowhead.com/forever/item=19491/amulet-of-the-darkmoon) · [暗月寶珠](https://www.wowhead.com/forever/item=19426/orb-of-the-darkmoon) · [緻密砂輪配方](https://www.wowhead.com/forever/tw/item=12644)
- **估價。** 先從目標券數扣掉現有券數及可領的引導券。用[拍賣行情](auction-market.md#現價用哪個來源)取得當區、規則與陣營的最新價階，按每份需求加總最低可買的完整件數，再除以該份券數。比較成品與自製原料。估整筆採買時要重新按總數取價階，掛單量不夠就列缺額。回覆區服、陣營、快照時間、份數、可買數量與總價。

## 套牌解鎖與賽吉增益

- **套牌。** 暴雪客服 2026-11-13 回覆野獸套牌回報，首期原本就未到套牌開放的內容階段。查至台灣時間 12/5，官方熱修未公布解鎖日期。之後改查當期公告或台服同一種套牌成功完成任務並領到飾品的紀錄。散卡掉落、拍賣有成套掛單，以及 API 查得到獎勵，都只能證明相應資料可見。高價採買前以解鎖公告或成功領獎為準。 [影片原說明](https://www.youtube.com/watch?v=8QcbGFNQViM&t=192s) · [暴雪客服回覆](https://eu.forums.blizzard.com/en/wow/t/642379/2) · [永恆官方熱修](https://us.forums.blizzard.com/en/wow/t/2403040)
- **賽吉。** 莫高雷座標 `36.9, 38.4`。傷害籤詩 `23768` 在永恆提示為傷害 +10%、兩小時，兩題都選第一項。暴雪 11/23 熱修修正換區掉世界增益及暗月增益數值加倍，進團隊副本仍會移除世界增益。活動增益可安排在野外行程，團本備戰按副本內可用的增益與物資估算。 [賽吉籤詩選項](https://www.wowhead.com/forever/tw/guide/darkmoon-faire-event-overview-guide#darkmoon-faire-buffs-and-fortunes-in-forever) · [暴雪 11/23 熱修](https://us.forums.blizzard.com/en/wow/t/2403040/15)
