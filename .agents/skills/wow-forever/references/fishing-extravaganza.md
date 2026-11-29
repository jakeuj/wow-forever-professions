# 荊棘谷釣魚大賽

可信度：獎勵與物品取自 Wowhead 永恆繁中物品說明與 warcraft.wiki.gg（2026-11-29 讀取）；名額變更依官方 11/13 熱修。得獎人數與已知錯誤是攻略和論壇說法，回答時要標明。[帕特明的經典版攻略](https://petmingblog.wixsite.com/60test/extravaganza)是 2019 年寫的經典版內容，而且沒寫完，只拿來參考魚群行為。

## 規則

- 每週日 14:00～16:00，用「區域時間」（wiki）。台服推定是台灣時間，還沒實測。經典版的規則是魚群 16:00 收掉、交魚 NPC 留到 17:00，永恆還沒確認。
- 斑點可口魚（19807）只出在荊棘谷海岸的**可口魚魚群**（物件 180248），一般魚群和開放水域釣不到。經典攻略說藏寶海灣和哈圭羅島不會出現魚群。斑點可口魚拾取綁定，4 小時後消失，一組最多 40 條，所以不能囤到下週。
- 每週任務「釣魚大師」（8193）：把 40 條交給藏寶海灣的林格·巴斯貝特（15077）。永恆贏家會拿到 1g80s、**奧金釣魚竿**（19970，唯一，要釣魚 300，+35）、**荊棘谷大賽硬幣**（274026），以及當週的「釣魚大師」頭銜（法術 1299323「釣魚大師！」，說明寫「在本週的荊棘谷釣魚大賽取得勝利」，效果多久沒寫）。
  - 這和經典版不同。經典版是第一名在釣竿和魚鉤之間二選一；warcraft.wiki 的任務頁把魚鉤標成只限經典版、硬幣只限永恆，魚鉤改由硬幣兌換。Wowhead 繁中任務頁仍列二選一、任務文字仍寫「FIRST PERSON」，Outpost 也寫二選一，都是經典版資料。
  - 已經有一支釣竿的人再贏一次會怎樣，沒有資料。
- 一枚硬幣可以向賈恩（15078）換一件：
  - 釣魚大師魚鉤（19979）：飾品，游泳時變成魚，水下呼吸，游泳速度 +25%。
  - 衝浪者之鞋（276274）：水上行走 5 分鐘，冷卻 1 小時。
  - 釣魚大師的釣魚帽（276272）：頭部外觀。
  - 空的魚桶（276273）：副手外觀。
  - 苦澀誘餌蟲（276275）：寵物。
- **名額按規則組（Normal、PvP、RP、RP-PvP）計算，各區分開。**
  - warcraft.wiki 寫原本每個規則組 50 名。官方 11/13 熱修「大幅增加每個規則組可以獲勝的人數」，沒有給數字。
  - Method 和 Timesaver（11/15）寫 250 名，論壇另有 150 名的說法。
  - 前兩週都在開賽 20～30 分鐘內額滿。到 11/25 的熱修串都沒有再改大賽。
- 沒搶到名額：任務「釣魚學徒」（8194）每交 5 條換一次錢，可以重複。經典攻略寫 23 銀。
- 稀有魚交給釣魚機器人5000型（15079）：
  - 基佛天使魚 → 幸運漁帽（頭，+5）
  - 迪森皇后魚 → 高強度恆金漁線（要釣魚 150）
  - 布隆奈爾藍斑魚 → 納特·帕格的超級釣魚靴（腳，+5）
  - 永恆的稀有魚也是 4 小時就消失。wiki 寫可以留到下週，那是正式服的規則。
  - 石皮大魚（19808）是 40 級單手權杖（裝備綁定），沒有兌換任務。
- 已知錯誤（攻略與論壇說法，官方還沒宣布修好）：
  - 11/8：開賽 20～30 分鐘後魚群消失，林格不再收魚。
  - 11/15：名額一滿，所有魚群都消失，稀有魚也釣不到。
  - 所以名額滿之後還能不能交「釣魚學徒」、能不能釣稀有魚，都要看當週情況。

## 魚群與技能

魚群數據取自經典攻略，永恆還沒驗證：

- 一個魚群拋 3～5 竿就消失，90～120 秒後重生，約 75% 釣到斑點可口魚。
- 同一個地點每次出現的魚群數量不固定。

荊棘谷海岸要有效技能 225 才不會脫鉤，算法見[釣魚的有效技能](professions-and-legacy.md#釣魚的有效技能)。拿得到奧金釣魚竿，不代表馬上能裝備：要先查專業點數到 300 了沒。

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
   - 釣滿 40 條馬上爐回去交。
   - 稀有魚當天交掉。
4. PvP 規則組：敵對陣營可以殺人搶魚群，藏寶海灣有中立守衛。低等角色在荊棘谷要提醒這個風險。
5. 迅捷藥水在 11/28 11 時到 11/29 11 時的部落官方快照從 11 銀漲到約 27 銀，可能是大賽前的需求，只有一次紀錄。要用的話前一天先買，現價用 `auction_changes.py --ids 2459 --live` 查。

## 來源

- [官方 11/13 熱修](https://us.forums.blizzard.com/en/wow/t/2403040/10)
- warcraft.wiki.gg：[Master Angler](https://warcraft.wiki.gg/wiki/Master_Angler)、[Extravagant Extravaganza Coin](https://warcraft.wiki.gg/wiki/Extravagant_Extravaganza_Coin)
- [Wowhead 永恆繁中](https://www.wowhead.com/forever/tw/quest=8193)
- 攻略：[Method](https://www.method.gg/wow-forever/stranglethorn-fishing-extravaganza-in-wow-forever-what-it-is-how-to-win)、[Timesaver](https://timesaver.gg/blog/wow-forever-fishing-extravaganza)、[Outpost](https://wofwforever.com/en/guides/wow-forever-stranglethorn-fishing-extrav/)、[Kami Labs](https://kami-labs.fr/en/wow-forever/concours-de-peche-strangleronce-wow-forever/)

物品說明可以用 `https://nether.wowhead.com/forever/tw/tooltip/<item|quest|npc|spell>/<ID>` 抓 JSON。Windows 上執行時要設 `PYTHONIOENCODING=utf-8`。
