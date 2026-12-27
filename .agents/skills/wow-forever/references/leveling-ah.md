# 懲戒聖騎練功採買

問主角色練等採買、星號低點、木箱、順路令狀或任務備料，用以下入口。未指定用途的「AH 推薦？」還要查[分解轉賣](auction-market.md#ah-推薦)。預設採用 local.md 的主角色、TW PvP 部落與目前等級。庫存盤點包含該角色身上、背包、銀行和信箱。輸入遊戲內的星號清單靠 Auction Star 1.2.0，在 AH 開啟後用 /reload 或登出存檔。

    python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --json
    python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --category 星號 --json
    python3 .agents/skills/wow-forever/scripts/auction_brief.py --leveling --category 令狀 --zone 菲拉斯 --json

本機每次查詢會讀官方與插件快照、角色 API、裝備、原生星號和七天部落掛單。手機 Gemini 的私人 MCP 呼叫 `get_my_ah_brief`。兩者與網站的「練功採買」共用估價模組。網站可選等級和瀏覽器收藏。已交過的令狀可傳 `doneWrits` 或本機 `--done-writs`，值為令狀物品 ID。

回覆「再看一次 AH」時，沿用玩家指定的主副天賦。要推薦換裝，先依[按角色天賦比較拍賣裝](class-gear-stats.md#按角色天賦比較拍賣裝)套用本機設定中的配點基準和護甲偏好，重排實穿裝、持有裝和掛單。主懲戒、副防護再依[練等兼坦的採買順序](class-gear-stats.md#懲戒練等兼坦的採買順序)比較共用價值。同部位有多件候選時只推最好的一件（手指、飾品可推兩件），其他候選的提升改用推薦的裝備重算；2026-12-08 先推 48 級的充能蠍殼頭盔後，50 級的大酋長頭冠就不再是升級。`check` 標「底名行情僅供參考，需核對同詞綴」時，依[讀快照的詞綴與買點](addon-development.md#讀快照的詞綴與買點)確認最低那張單的詞綴。

先核對 `buy` 和 `watch`，依下方整批價差判斷哪些值得買。回覆列實際件數、總價、單價上限和來源時間，附搜尋名及 Auctionator 匯入字串。木箱和令狀方案各自計算一份；現金支出扣自有物，木箱再扣退費換算每百點成本。可交易庫存另有出售價值。當兩份方案會共用同一批材料，不要將兩者加總當成可同時成交。報價老於三小時或缺價階時，工具只供追蹤。`training` 只列角色 API 尚未學會的訓練師配方（熔煉瑟銀、磁石），API 可能落後一兩天，轉述前看 `professionsAt`。

腳本用過去七天真實快照的第 25 百分位當近期低價基準，至少要有三個有貨日、十二個有貨小時才會自動列買點。價格不含成交資訊；稀有單件且價格幾乎沒變時先觀望。自製單價按完整原料價階計，不把原料視為免費。料理是十五分鐘一份，一般先補一小時；同類有庫存、已學圖紙、已完成任務，都優先排除。

練功採買依[本機 Forever Leveling BiS 等級評分](class-gear-stats.md#forever-leveling-bis-等級評分)比較。摘要的 `weightsSource` 記錄懲戒評分來源，防護另跑 `auction_gear.py --spec prot --json`。若 `watch` 只列雙手武器秒傷、摘要缺少評分來源，或舊快照與任務裝採用不同模型，先用 `auction_gear.py --spec ret --candidates` 核對 `weights_source`、特效與 `vs_owned`，同級重算後再推薦。

懲戒採買預設要比同部位可穿的最佳持有裝高至少 2 分，且提升至少 5%。一次用金最多為當前餘額 15%，遠期任務單批以 5% 為限。

## 練等裝備的使用淨成本

每件推薦給自己穿的裝備都列 **AH 一口價、商人回收價、使用淨成本**。使用淨成本是一口價扣掉換裝後把同一件裝備賣給商人能拿回的錢。充能蠍殼頭盔一口價 4 金 99 銀 77 銅，商人收 1 金 23 銀 63 銅，使用淨成本是 3 金 76 銀 14 銅。排序、停買價、購物清單與現金預算均按原有 AH 掛價規則。

工具的 `buyoutCopper`、`vendorSellCopper` 和 `netCostCopper` 以銅為單位。手動挑出 `watch` 或單件配裝候選時，按同一物品 ID 採用現版 `ItemSparse.SellPrice`、Battle.net 的 `preview_item.sell_price.value` 或核對過的永恆提示框售價。詞綴裝先核對該張掛單的詞綴及一口價。未知回收價時寫「回收價待查」，等核對後再給淨成本。

## 懲戒練功藥劑

單練先看打怪耗時、掉血和喝水頻率。日常可先用手上的力量與敏捷藥劑。連刷掉血時加食人妖之血，打高傷害近戰怪或容易多拉時加護甲。永恆可同時維持不同類的藥劑，同類高低階擇一。治療與法力藥水共用冷卻，應急時按當下缺的是血還是魔選一瓶。用目前等級、庫存和一小時用量比價，例如維持半小時藥劑一小時要用兩瓶。[Wowhead 永恆懲戒消耗品指南](https://www.wowhead.com/forever/tw/guide/classes/paladin/retribution/enchants-consumables-pve-dps)

| 用途 | 藥劑及門檻 |
| --- | --- |
| 日常物理輸出 | 巨魔之力藥劑（20 級，1 小時）力量 +8，等於攻強 +16。強效力量藥劑（48 級，1 小時）力量 +25。 |
| 敏捷與爆擊 | 敏捷藥劑（27 級，1 小時）敏捷 +15。貓鼬藥劑（46 級，30 分鐘）敏捷 +25、致命一擊 +2%。 |
| 持續回血 | 食人妖之血藥劑（26 級，1 小時）每 5 秒回 12 點生命。 |
| 抵擋物理傷害 | 防禦藥劑（29 級，1 小時）護甲 +250。強效防禦藥劑（43 級，1 小時）護甲 +450。 |
| 智力與法傷 | 強效聰穎藥劑（37 級，1 小時）智力 +25，光之勇士 5/5 時同時多 15 點法傷。秘法藥劑（37 級，30 分鐘）法傷 +20，強效秘法藥劑（47 級，1 小時）法傷 +35。神聖之力藥劑（40 級，30 分鐘）神聖法傷 +40，可留給精英或密集戰鬥。 |
| 持續回魔 | 法師之血藥劑（40 級，1 小時）每 5 秒回 12 點法力。 |
| 戰鬥中應急 | 超強治療藥水（35 級）回 700～900 點生命。超強法力藥水（41 級）回 900～1500 點法力。 |

詳見 [Wowhead 永恆聖騎練等藥劑表](https://www.wowhead.com/forever/tw/guide/classes/paladin/protection/enchants-consumables-pve-tank)、[食人妖之血藥劑](https://www.wowhead.com/forever/item=3826)、[超強法力藥水](https://www.wowhead.com/forever/item=13443)與[光之勇士](https://wowforevertalents.com/paladin/talents/champion-of-the-light/)。

查現貨用 `auction_brief.py --leveling --category 藥劑 --json`。練功補貨涵蓋力量、敏捷、護甲、食人妖之血與冬泉火水，治療藥水在「救急」類。智力、法傷、法師之血和超強法力藥水目前需以物品 ID 另查價。追蹤範圍以[練功採買資料](../../../../market/leveling-guide.mjs)為準。是否會響看 [Discord 練功補貨](owner-sync.md#練功補貨)。

力量、敏捷、護甲與食人妖之血藥劑每個品項一組最多疊 20 瓶。主角已能使用的同類藥劑合計少於 19 瓶時，遇到低價就分批補到 20 瓶，最多買當輪符合價格上限的件數。例如同類剩 18 瓶、只有 1 瓶在低點，就先建議買 1 瓶。冬泉火水每組 10 瓶，補貨目標為 1 瓶。[冬泉火水物品資料](https://www.wowhead.com/forever/item=12820/winterfall-firewater)

## 核對跨角色庫存

`--leveling` 的 `owned` 和 `need` 以選定角色為範圍。要推薦買可轉交的材料或工具前，用 `syndicator_inventory.py --item '<完整物品名>'` 查所有角色的背包、銀行和信箱，同名品依物品 ID 核對。用目標數量扣掉可挪用的總量，有保留用途的那份先扣除。缺口為零時列出應到哪隻角色領取，從買入建議和匯入行移除。近期剛搬貨時，庫存可能仍記著原位置，按[銀行與信箱存檔時效](syndicator-inventory.md)對照。

例如主角顯示缺 40 塊符文布、10 個阿薩斯之淚，兩種材料分別已在兩個分身的銀行時，只列移交位置。低價水下誘魚器已在分身信箱也先領現有的。

## 整批價差

歷史低價基準用來篩選買點。即使 `buy` 為空，仍要從 `watch` 找用途已確定且有缺口的自用材料。按[跨角色庫存](#核對跨角色庫存)扣掉可用存貨，再用最新價階算出這次要買的數量、現付總價，以及比同數量按近期基準購買多花多少。最低價不夠買足時，用 `auction_changes.py --live --ids <物品 ID>` 補查各檔件數。

整批差額相對於用途與預算很小，而且站主確定要備齊時，直接建議補足缺口。等價值得省的金額較大、近期會自然取得足量，或用途仍未確定時，再建議等或分批買。站主指定的上限、預算及轉賣打平價照原條件判斷。採買數量有調整時，按實際建議數量重組[搜尋名稱與 Auctionator 匯入行](auction-market.md#可複製名稱與購物清單)。

例如 2026-12-04，坐騎任務需要 40 塊符文布，庫存 15 塊。最低一口價 4 銀 98 銅有 189 塊，雖然比近期基準每塊高 5 銅，補齊 25 塊也只多花 1 銀 25 銅，現付 1 金 24 銀 50 銅。確定要備齊就買 25 塊。

## 資料維護

資料維護入口為 `market/leveling-guide.mjs`。料理增益、藥劑使用門檻與圖紙優先對永恆版物品 tooltip、官方配方 ID、商人物品購入價。礦工磁石需銅錠與劣質的石頭各一，與力量祝福互斥。任務備料用部落任務 ID、角色已完成任務和實際交貨數量核對。[磁石](https://theforeverera.com/zh-tw/items/279960/) · [荒蕪之地碼錶系列](https://questing.wiki/wow-forever/quests/713/) · [安戈洛 A-Me 01](https://questing.wiki/wow-forever/quests/4244/) · [部落坐騎任務 97179](https://everlookdb.com/quest/97179/collection-of-goods)
