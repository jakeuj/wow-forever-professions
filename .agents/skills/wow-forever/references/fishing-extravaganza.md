# 荊棘谷釣魚大賽

公開攻略在 [荊棘谷釣魚大賽攻略](../../../../guides/fishing-extravaganza/)。2026-12-04 核對永恆繁中物品說明、正式客戶端 1.60.1.71139 與賈恩商店。名額變更依 11/13 官方熱修，名額數字取自當週任務畫面，提前退場取自玩家回報。[帕特明的經典版攻略](https://petmingblog.wixsite.com/60test/extravaganza)只供比對舊版魚群行為。

## 規則

- 每週日 14:00～16:00，用伺服器時間。台服的伺服器時間就是台灣時間（UTC+8）：2026-11-29 13:10 在遊戲內打 `/run print(GetGameTime())`，印出的時間和台灣時間一致。暴雪客服文章 44811 只列美服（太平洋時間）和歐服（歐洲中部時間），大洋洲伺服器跟美服同時開賽；官方 API 也沒有時區欄位，其他區域要用同一個指令實測。經典版的規則是魚群 16:00 收掉、交魚 NPC 留到 17:00，永恆還沒確認。
- **11/29 台服站主觀察。** 接近 16:00 仍有人取得「釣魚大師」頭銜。依當場觀察，釣滿 40 條並交魚的玩家仍可領獎，站主推測該場名額多於交齊魚的人數。回答台服情況時先用這筆紀錄，其他場次的剩餘名額以遊戲當下為準。
- 斑點可口魚（19807）只出在荊棘谷海岸的**可口魚魚群**（物件 180248），一般魚群和開放水域釣不到。經典攻略說藏寶海灣和哈圭羅島不會出現魚群。斑點可口魚拾取綁定，4 小時後消失，一組最多 40 條，所以不能囤到下週。
- 每週任務「釣魚大師」（8193）：把 40 條交給藏寶海灣的林格·巴斯貝特（15077）。永恆贏家拿到 **奧金釣魚竿**（19970，唯一，要釣魚 300，+35）、**荊棘谷大賽硬幣**（274026）與「釣魚大師」頭銜（法術 1299323）。任務資料另列 1 金 80 銀。客戶端 `SpellMisc` 的頭銜法術指向 `SpellDuration` 1579，561,600,000 毫秒，即 6 天 12 小時。
  - 這和經典版不同。經典版是第一名在釣竿和魚鉤之間二選一；warcraft.wiki 的任務頁把魚鉤標成只限經典版、硬幣只限永恆，魚鉤改由硬幣兌換。Wowhead 繁中任務頁仍列二選一、任務文字仍寫「FIRST PERSON」，Outpost 也寫二選一，都是經典版資料。
  - 11/29 有[玩家回報連續第三次得獎](https://us.forums.blizzard.com/en/wow/t/fishing-tourney-still-broken/2432844/7)，重複得獎時唯一釣竿怎麼處理仍待確認。
- 一枚硬幣可以向賈恩（15078）換一件：
  - 釣魚大師魚鉤（19979）：飾品，游泳時變成魚，水下呼吸，游泳速度 +25%，冷卻 5 秒。部分戰鬥動作會中斷。
  - 衝浪者之鞋（276274）：布甲鞋，耐力 +10。水上行走 5 分鐘，冷卻 1 小時，攻擊或承受傷害會解除。
  - 釣魚大師的釣魚帽（276272）：頭部外觀。
  - 空的魚桶（276273）：副手外觀。
  - 苦澀誘餌蟲（276275）：寵物。
- **名額按規則組（Normal、PvP、RP、RP-PvP）計算，各區分開。**
  - warcraft.wiki 寫原本每個規則組 50 名。官方 11/13 熱修「大幅增加每個規則組可以獲勝的人數」，沒有給數字。
  - Timesaver 引用 11/15 玩家貼出的任務畫面，顯示前 250 名。早期的 Method 任務截圖是 50 名，內文已記錄第二場改為 250 名。
- [賈恩正式服商店](https://www.wowhead.com/forever/npc=15078/jang)另收斑點可口魚，1 條換一把硬幣（276278），5 條換一小袋硬幣（276279），10 條換一大袋金幣（276280）。開袋金額不固定。[11/29 開袋回報](https://us.forums.blizzard.com/en/wow/t/stv-fishing-tournament-fish-turn-in-gold-rewards-feel-underwhelming-for-a-weekly-event/2432845)逐袋列出實領金額。20 條換瓶中信見於測試服，正式服仍待確認。
- 任務「釣魚學徒」（8194）資料另列每次交 5 條斑點可口魚。23 銀是經典版紀錄，永恆版實付與當週接受交付時間待確認。
- 稀有魚交給釣魚機器人5000型（15079）：
  - 基佛天使魚 → 幸運漁帽（頭，+5）
  - 迪森皇后魚 → 高強度恆金漁線（永久附在魚竿上，+5，使用要釣魚 150）
  - 布隆奈爾藍斑魚 → 納特·帕格的超級釣魚靴（腳，+5）
  - 永恆的稀有魚也是 4 小時就消失。wiki 寫可以留到下週，那是正式服的規則。
  - 石皮大魚（19808）是魚群直接漁獲，角色 40 級可裝備的單手權杖（裝備綁定、+8 耐力）。
- 海外場次的提前退場紀錄（玩家與攻略作者回報）：
  - 11/8：開賽 20～30 分鐘後魚群消失，林格不再收魚。
  - 11/15：名額一滿，所有魚群都消失，稀有魚也釣不到。
  - 11/29：[普通規則組玩家](https://us.forums.blizzard.com/en/wow/t/official-fishing-event-thread/2425979/18)回報第 22 分鐘左右大賽魚群換成普通魚群，也有 PvP 規則組回報約第 20 分鐘消失。
  - 所以名額滿之後還能不能交「釣魚學徒」、能不能釣稀有魚，都要看當週情況。

## 等級需求

2026-11-29 讀 Wowhead 永恆繁中任務頁與物品說明：

- 大賽相關任務都只要 1 級：釣魚大師（8193）、釣魚學徒（8194）、三個稀有魚任務（8221、8224、8225）。
- 獎勵都沒有角色等級需求，只看釣魚技能：奧金釣魚竿要釣魚 300，高強度恆金漁線要 150，幸運漁帽和釣魚靴要 1。硬幣換的五樣都沒有需求。
- 真正的門檻在釣魚技能：
  - 高級釣魚教材 - 鱸魚與你（16083）要 20 級、釣魚 125，讀了技能上限才到 225。荊棘谷海岸要有效技能 225 才不會脫鉤。
  - 釣魚 300 要完成釣魚專家納特·帕格（6607），這個任務要 35 級。低等角色贏到釣竿，也要等釣魚練到 300 才能裝備。
- 其他：石皮大魚要 40 級才能裝備；油炸紅腮魚（釣魚 +18）要 35 級才能吃。

## 魚群與技能

魚群數據取自經典攻略，永恆還沒驗證：

- 一個魚群拋 3～5 竿就消失，90～120 秒後重生，約 75% 釣到斑點可口魚。
- 同一個地點每次出現的魚群數量不固定。

一般荊棘谷海岸有效技能 130 可拋竿，225 可穩定收竿，算法見[釣魚的有效技能](professions-and-legacy.md#釣魚的有效技能)。哈圭羅島是另一個水域門檻。Method 參賽紀錄建議先取得高級釣魚再用魚餌湊到有效 225，例如基礎 150 ＋明亮的小珠 75。永恆大賽魚群是否額外檢查高級釣魚階級仍待實測。領竿看交魚與名額，裝備才要基礎 300。

## 回答時

1. 先算現在距離開賽、收魚群各還有多久。時間已過的話，改講下週的準備。
2. 查角色：
   - 用 API 看釣魚點數（釣竿要 300）。
   - 用 Syndicator 查魚竿和迅捷藥水（2459），注意藥水可能放在銀行。
   - 角色等級、陣營和規則組讀 local.md。
3. 準備清單：
   - 爐石綁藏寶海灣。
   - 提早站好位置，先看海岸哪邊人少。
   - 有坐騎就用坐騎，沒有就喝迅捷藥水。
   - 用巨集 `#showtooltip 斑點可口魚` 在快捷列顯示目前條數。
   - 裝了 Forever Fishing 的話，快速重拋（Ctrl+空白鍵）方便把浮標拋進魚群，也能把漁獲目標設成斑點可口魚 40 條。插件比較見[插件挑選](addon-selection.md#社群候選採集與釣魚)。
   - 釣滿 40 條馬上爐回去交。
   - 稀有魚當天交掉。
4. PvP 規則組：敵對陣營可以殺人搶魚群，藏寶海灣有中立守衛。低等角色在荊棘谷要提醒這個風險。
5. 迅捷藥水在 11/28 11 時到 11/29 11 時的部落官方快照從 11 銀漲到約 27 銀，可能是大賽前的需求，只有一次紀錄。要用的話前一天先買，現價用 `auction_changes.py --ids 2459 --live` 查。

## 來源

- [官方 11/13 熱修](https://us.forums.blizzard.com/en/wow/t/2403040/10)
- warcraft.wiki.gg：[Master Angler](https://warcraft.wiki.gg/wiki/Master_Angler)、[Extravagant Extravaganza Coin](https://warcraft.wiki.gg/wiki/Extravagant_Extravaganza_Coin)
- [Wowhead 永恆繁中任務](https://www.wowhead.com/forever/tw/quest=8193)、[頭銜法術](https://www.wowhead.com/forever/spell=1299323)、[釣魚機器人5000型的三組兌換](https://www.wowhead.com/forever/npc=15079/fishbot-5000)
- 客戶端 1.60.1.71139：[SpellDuration（1579）](https://wago.tools/db2/SpellDuration/csv?build=1.60.1.71139&locale=zhTW)、[SpellItemEnchantment（2603）](https://wago.tools/db2/SpellItemEnchantment/csv?build=1.60.1.71139&locale=zhTW)。漁線物品 19971 使用法術 24302，施加永久附魔 2603，效果為釣魚 +5。
- [dream.68 釣魚綜合攻略](https://www.youtube.com/watch?v=WC4OjUo9Ov8)於 11/10 發布，供釣魚練等、裝備與大賽操作參考。規則、名額與獎品優先採正式服更新資料。
- 攻略：[Method](https://www.method.gg/wow-forever/stranglethorn-fishing-extravaganza-in-wow-forever-what-it-is-how-to-win)、[Timesaver](https://timesaver.gg/blog/wow-forever-fishing-extravaganza)、[Outpost](https://wofwforever.com/en/guides/wow-forever-stranglethorn-fishing-extrav/)、[Kami Labs](https://kami-labs.fr/en/wow-forever/concours-de-peche-strangleronce-wow-forever/)

物品說明可以用 `https://nether.wowhead.com/forever/tw/tooltip/<item|quest|npc|spell>/<ID>` 抓 JSON。Windows 上執行時要設 `PYTHONIOENCODING=utf-8`。
