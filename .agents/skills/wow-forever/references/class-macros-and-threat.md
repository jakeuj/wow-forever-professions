# 職業巨集與仇恨顯示

查證日：2026-11-28（台灣）。技能數值與插件版本是當日快照，回答前以遊戲內提示或作者發佈頁重查。

## 巨集裡的台服名稱

巨集比對的是台服用戶端的字串，名稱、等級文字或物品類型差一個字就會靜默失效：按了沒反應、不耗藍，也不會改走分號後面的選項。

- **技能名稱**：以 [Wowhead 永恆繁中](public-data-sources.md#wowhead-永恆繁中)的法術頁標題為準。插件資料的中文常是簡中轉繁（例：插件寫「聖殿騎士壁壘」，台服是「聖殿騎士之壁壘」），只能當線索。叫玩家驗證時，請他在巨集編輯中 Shift＋點技能書，讓遊戲貼上正確名稱。
- **指定等級**：括號內要跟技能書顯示的等級小字一致，台服是 `奉獻(等級 1)`。GearInsight 用全域字串 `RANK` 組成 `(級別 N)`，台服用戶端放不出來（2026-11-28 玩家實測）。可用 `/dump GetSpellSubtext("技能名")` 查格式。
- **裝備條件**：`[equipped:]` 吃本地化的物品子類名稱，台服盾牌寫 `[equipped:盾牌]`，英文的 `Shields` 永遠不成立。可用 `/dump GetItemSubClassInfo(4, 6)` 查。GearInsight 範本「有盾憤怒聖印」寫死 `Shields`，重新套用範本會蓋回英文。
- **修飾鍵**：預設 Shift＋1～6 是快捷列翻頁，巨集放在數字鍵時 `[mod:shift]` 會被翻頁吃掉。到「選項 > 按鍵設定」把快捷列翻頁的 Shift-N 右鍵清掉即可，不用另外綁：沒綁的 Shift-N 會改觸發 N 本身的快捷鍵，條件照樣成立（2026-11-29 玩家實測，清掉 Shift-3 後迅捷審判放得出來）。也可改用滑鼠點或 `[mod:alt]`。帳號沒改過的預設綁定不會寫進 `bindings-cache.wtf`，檔案裡沒有 `SHIFT-N` 就代表翻頁還在。
- **聊天指令**：`/p`、`/y` 這類指令不吃條件，技能放失敗也會照樣送出。喊話巨集提醒玩家這點，副本用 `/p`。

## 聖騎士的審判與斬殺巨集

2026-12-05 查證永恆台服。審判不觸發公共冷卻（GCD），有聖印且審判可用時，寫在神聖打擊或憤怒之錘前面可同一次按鍵施放。神聖打擊和憤怒之錘都佔 GCD，憤怒之錘因天賦變成瞬發時仍有這項限制。描述巨集上限時，以一次按鍵最多施放一招觸發 GCD 的技能為準。 [審判＋神聖打擊範例](https://wow-forever.gg/guides/macros/paladin/#holy-strike-and-judgement) · [神聖打擊](https://www.wowhead.com/forever/tw/spell=10333) · [憤怒之錘](https://www.wowhead.com/forever/tw/spell=24275)

- **巨集條件。** 原生巨集沒有依目標血量或技能冷卻選招的條件。台服玩家回報，審判後先寫 `/cast 憤怒之錘` 會卡住後面的神聖打擊，交換順序也沒有接著丟錘。 [巨集條件](https://warcraft.wiki.gg/wiki/Macro_conditionals)
- **施法序列。** `/castsequence` 只有在目前這一步施放成功後才會前進。憤怒之錘放不出去時，序列會停在憤怒之錘。設定 `reset=5` 時，要停按巨集滿 5 秒才會重置，每按一次都重新計時。加上 `target` 或 `combat` 時，換目標或脫戰也能重置。 [施法序列規則](https://warcraft.wiki.gg/wiki/Castsequence)
- **YEMS Forever。** 依作者說明，關掉 `Advance only once cast` 後，每按一次就嘗試目前這一步，不論施放成功或失敗，下一次按鍵都會嘗試下一步。輪到的技能還在冷卻或超出射程時，該次按鍵可能沒有放出技能。 [YEMS Forever 序列設定](https://www.curseforge.com/wow/addons/yems-forever-your-easy-macro-sequencer)

### YEMS Forever 同鍵輪替

**雙招輪替已在台服實測。** 2026-12-05 玩家確認，憤怒之錘放不出去時，下一次按鍵仍會回到神聖打擊。已用玩家截圖和 YEMS Forever 1.4.4 發布包核對介面與審判的支援。 [1.4.4 發布頁](https://www.curseforge.com/wow/addons/yems-forever-your-easy-macro-sequencer/files/10019616)

1. 脫戰後輸入 `/yems`，點 `+ New macro`，輸入名稱後按要綁的鍵。已有巨集且上方顯示 `Set key` 時，點 `Set key` 再按要綁的鍵。
2. 選 `Edit macro`。把**審判**拖進 `Always`，讓每次按鍵都嘗試施放。
3. 在同一列 `Order` 的第 1 格放**神聖打擊**，第 2 格放**憤怒之錘**。保持 `Order 2` 和 `Write it myself` 未勾選。
4. 取消勾選 `Advance only once cast`。此模式下停按秒數的選項會變灰。若想脫戰後從神聖打擊開始，勾選 `Back to the start after combat`。

複測時先掛聖印，在同一場戰鬥中讓憤怒之錘因目標血量仍高於 20% 而放不出去，等神聖打擊自身冷卻結束後再按一次，確認已回到神聖打擊。

**推進原理。** YEMS 1.4.4 在脫戰時為每步準備巨集文字，把 `Always` 的審判加在各步前面，再把按鍵綁到 `SecureActionButtonTemplate` 按鈕。每次按鍵時，透過 `SecureHandlerWrapScript` 註冊的安全處理器會把當前步驟放進 `macrotext`，並在遊戲回報施放結果前更新下一步。冷卻、射程及斬殺門檻仍由遊戲判定。這組技能勾選 `Advance only once cast` 時，YEMS 改用原生 `/castsequence` 等施放成功才推進。見 1.4.4 發布包的 `YEMS/Core.lua`。 [1.4.4 發布頁](https://www.curseforge.com/wow/addons/yems-forever-your-easy-macro-sequencer/files/10019616) · [安全按鈕事件機制](https://warcraft.wiki.gg/wiki/API_SecureHandlerWrapScript)

**暴雪規定。** 這組 YEMS 設定由玩家手動逐次按鍵，每次輸入才觸發遊戲內安全按鈕的當前步驟。外部鍵鼠軟體連發或腳本定時代按會自行產生遊戲輸入，涉及暴雪使用者授權協議禁止的未經授權自動操控。截至 2026-12-06，未查到暴雪公開對 YEMS Forever 的個別核准或裁定。 [暴雪台灣最終用戶授權協議](https://www.blizzard.com/zh-tw/legal/13b92640-666c-42c0-b25b-3aabd42fb813/%E6%9A%B4%E9%9B%AA%E6%9C%80%E7%B5%82%E7%94%A8%E6%88%B6%E6%8E%88%E6%AC%8A%E5%8D%94%E8%AD%B0) · [暴雪插件開發政策](https://eu.forums.blizzard.com/en/wow/t/wow-user-interface-add-on-development-policy/1642/1)

### YEMS 防騎一鍵輪替

2026-12-26 以台服截圖、[YEMS Forever 1.4.20](https://www.curseforge.com/wow/addons/yems-forever-your-easy-macro-sequencer/files/10472194) 本機原始碼和 Lua 5.1 離線模擬核對。模擬只確認每次按鍵產生的巨集指令，防騎整套尚未在遊戲內實測。先看玩家指定的技能和用途，要求五招同鍵時保留憤怒之錘，另說明主坦拆鍵的取捨。

1. 脫戰輸入 `/yems`，在 `Edit macro` 選已綁鍵的巨集。右上角已有「防護」就點選它。要保留原組，可右鍵點空的 `+ 2` 或 `+ 3`，選 `Copy active set here`，再左鍵選取新組。這三組要手動切換。若要隨天賦切換，用 `Keys → Profiles` 分配按鍵配置。不同配置若指向同一個巨集，編輯內容會一起變動。
2. `Always` 只放**審判**，每次按鍵先嘗試它。`Order` 預設只放**神聖之盾 → 神聖打擊**，奉獻另綁鍵手動放，原因見[防騎缺魔](class-gear-stats.md#防騎缺魔)。勾 `Auto attack`、`Back to the start after combat`。關閉 `Target enemy if none` 避免拉到下一群，並關閉 `On me`、`Order 2`、`Write it myself`、`Weapons`。
3. 取消勾選 `Advance only once cast`。每按一次就往前一格，冷卻中、超出射程或未到斬殺線時可能空按。**下次按鍵**才會嘗試下一格。要按順序起手，等公共冷卻結束再按。[YEMS 作者說明](https://www.curseforge.com/wow/addons/yems-forever-your-easy-macro-sequencer)

| 用途 | `Order` 由左到右 | 操作重點 |
| --- | --- | --- |
| **預設，群坦與坦王** | 神聖之盾 → 神聖打擊 | 盾先生效，神聖打擊才能經盾牌之誓額外觸發盾傷。奉獻聚怪後手動放 1 次，血厚再補第 2 次。斬殺另綁。 |
| 舊設定：五招同鍵 | 神聖之盾 → 奉獻 → 神聖打擊 → 憤怒之錘 | 只在玩家指定少按鍵、戰鬥短或法力充足時用。奉獻冷卻一好就會放，容易缺魔。第五次按回到盾，目標血量高於 20% 時錘那一步仍占一次按鍵。 |
| 舊設定：含奉獻的群坦 | 神聖之盾 → 奉獻 → 神聖打擊 | 只在短時間爆量搶群體仇恨時用，同樣容易缺魔。 |

**不用插件的寫法。** `/castsequence reset=combat 神聖之盾, 神聖打擊, 神聖打擊` 可行，但會停在冷卻中或超出近戰的那一步。玩家反映手感卡，所以推薦 YEMS 或[多按鍵內建巨集](#防騎多按鍵內建巨集)。

**看截圖時先查神聖之盾右上角的 B。** 金色表示啟用增益檢查。固定輪替要點成灰色，滑鼠移上去會看到 `Check off`。各格左下角的 `P` 也保持灰色，亮金色會額外優先嘗試該招。關掉盾的 B 後，`Recast buff under 30 s` 對該格無效。這組沒有 D 標記，`Recast debuffs` 可維持原狀。

- **為什麼第一下開盾、第二下卻沒奉獻？** 1.4.20 的 `Katalog.lua` 將神聖之盾列為 10 秒增益。B 開啟時，`Core.lua` 在戰鬥中依按鍵間隔和次數估算補盾時機。起手無盾、門檻 30 秒時，模擬第一下依序嘗試審判、盾、奉獻，第二下已到神聖打擊。盾若佔用公共冷卻，奉獻就放不出來。B 關閉後，盾和奉獻各占一次按鍵。換版時比對 `UI.lua` 的 `st.ohne`、`st.prio` 與 `Core.lua` 的 `C.buffZ`、`SNIPPET`。
- **五招同鍵複測。** 脫戰重置，裝盾、開正義之怒與憤怒聖印，確認 B、P 都是灰色。選血量能維持在 20% 以上的敵人，逐次按鍵看技能冷卻與戰鬥紀錄。第二下應鋪奉獻，第四下錘失敗後，等盾冷卻結束再按第五下，確認能補盾。若截圖比 `SavedVariables` 新，依截圖判讀當下設定，另見[插件存檔時機](addon-development.md#插件存檔與匯出)。

**實戰取捨**

- **斬殺。** 若憤怒之錘仍需讀條，施法時無法格擋、閃躲或招架。群坦建議移出輪替。主鍵是 Q 時，可用 `+ New macro` 另綁 `Shift+Q`，只放憤怒之錘並關閉自動選怪。搭配 SealEchoTW 的斬殺提示，等安全時機再按。[Icy Veins 防騎循環](https://www.icy-veins.com/wow-forever/protection-paladin-tank-pve-rotation-cooldowns-abilities) · [Mobalytics 施法限制](https://mobalytics.gg/wow-forever/classes/protection-paladin-guide)
- **仇恨。** 憤怒聖印下的審判會嘲諷。副坦或要精準換坦時，將審判移出 `Always` 手動施放，或改用其他聖印。迅捷審判可留作救援。奉獻對前四隻怪的仇恨較高，超過四隻要切目標用審判和神聖打擊補仇恨。[暴雪聖騎士解析](https://news.blizzard.com/zh-tw/article/24302099/《魔獸世界：永恆》職業深入解析：聖騎士) · [Method 單體與群坦優先順序](https://www.method.gg/wow-forever/class-guides/protection-paladin/rotation-and-playstyle)
- **盾牌之誓。** 神聖打擊冷卻縮短 4 秒，能觸發已生效的神聖之盾與盾牌專精，不消耗盾的次數，並可格擋法術 6 秒。需要準時補盾時可直接用獨立按鍵或 SealEchoTW 防護右格。[Wowhead 永恆繁中天賦](https://www.wowhead.com/forever/tw/changes/talents/paladin/shieldsworn)

### 防騎多按鍵內建巨集

2027-01-01 核對，**整組尚未在遊戲內實測**。四個巨集、按法與注意事項在公開頁的[多按鍵組合](../../../../paladin-tank/index.html#multi-key)維護，改寫法只改那裡。

- **選法。** 想一鍵按到底用 [YEMS](#yems-防騎一鍵輪替)。願意多按一個神聖之盾鍵，或不想裝插件，用這組。它不用 `/castsequence`，不會停在某一步。
- **組成。** Q 是審判＋神聖打擊，Shift＋Q 放奉獻。E 是神聖之盾。R 是滑鼠指向的迅捷審判。保護祝福只給指到或選中的隊友，結尾沒有 `[]`，避免誤放自己。
- **查證。** Wowhead 永恆列[審判](https://www.wowhead.com/forever/spell=20271)與[迅捷審判](https://www.wowhead.com/forever/spell=1310994)的公共冷卻 0 秒，[神聖打擊](https://www.wowhead.com/forever/spell=10333) 1.5 秒。迅捷審判射程 10 碼、冷卻 1 分鐘，不與審判共用冷卻。[永恆聖騎巨集](https://wow-forever.gg/guides/macros/paladin/)用到 `[mod:shift]` 與 `[@mouseover,…]`。`[nomod]` 是標準條件，沒有找到永恆專屬的實測。
- **按鍵衝突。** 解除 YEMS 的 Q 與 Shift＋Q 的其他綁定。用數字鍵時 Shift 翻頁見[修飾鍵](#巨集裡的台服名稱)。
- **副坦別用這個 Q。** 憤怒聖印下的審判會嘲諷首領。

### 原生快捷列換頁

**台服待實測。** 永恆客戶端有 `/swapactionbar` 指令。這個做法用主快捷列的頁碼記住下一招，仍需確認這組巨集在戰鬥中能換頁，以及憤怒之錘放不出去時也會切回第 1 頁。 [永恆客戶端換頁指令](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_ChatFrameBase/Shared/SlashCommands.lua#L447-L477)

把同一個巨集放到主快捷列第 1、2 頁的同一格，從第 1 頁按該格的快捷鍵。第 1 頁嘗試審判＋神聖打擊後換到第 2 頁，第 2 頁嘗試審判＋憤怒之錘後換回第 1 頁。換頁會切換整條主快捷列。

```text
/cast 審判
/cast [bar:1] 神聖打擊; [bar:2] 憤怒之錘
/swapactionbar 1 2
```

## 目標條件與標記

- **對象順序**：對友方的技能寫成三段 `[@mouseover,help,nodead][help,nodead][@player]`，依序是滑鼠指向、選中目標、自己。少了中間的 `[help,nodead]`，選中路人但滑鼠移開時會落到 `@player`。GearInsight 的「祝福一鍵」範本就缺這段，聖光術、自由祝福等範本則是完整三段。
- **標記目標用 `/tm N`**：巨集裡的 `/run` 會被標成 `ForceTaint_Strong`。`/run SetRaidTarget(...)` 會跳出「嘗試進行 Blizzard UI 專屬動作，遭到封鎖」（2026-11-28 玩家實測），按「忽略」即可，與插件無關。`/tm [@mouseover,harm,nodead][] 8` 這類條件寫法、以及對已有同一標記的目標重按會不會取消，都還沒實測。
- **聊天圖示**：訊息裡用 `{rt1}`～`{rt8}`，依序是星星、圓圈、菱形、三角、月亮、方塊、叉叉、骷髏。各語系用戶端都認得。

## Polestar 目標清單與選取巨集

`/targetexact 完整名稱` 由永恆客戶端以完整名稱選取目標。要按順序找不同名字，先用 `/cleartarget` 清掉舊目標，第一個名字直接搜尋，後續用 `/targetexact [noexists] 名稱`。搜尋範圍與選到的同名個體由客戶端決定，巨集語法沒有搜尋半徑參數。 [永恆客戶端原始碼](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_ChatFrameBase/Shared/SlashCommands.lua#L458-L481)

2026-12-04 依作者的 v0.4.3.1、v0.4.4.2 原始碼核對。查版本差異時，以對應 tag 的 `addon/Polestar/QoL/Buttons.lua` 為準。 [v0.4.3.1 原始碼](https://github.com/fitzforge/polestar/blob/v0.4.3.1/addon/Polestar/QoL/Buttons.lua) · [v0.4.4.2 原始碼](https://github.com/fitzforge/polestar/blob/v0.4.4.2/addon/Polestar/QoL/Buttons.lua)

- **清單資料**。 `TargetNames` 從指南未完成的目標和順道項目取得候選，收集目標也會查 `QuestDB` 的掉落來源。已知 NPC ID 用於本地化名字和頭像，選取仍用完整名稱。物品列的 `0/1` 是該任務目標的進度。 [候選名單來源](https://github.com/fitzforge/polestar/blob/v0.4.4.2/addon/Polestar/QoL/Buttons.lua#L1596-L1657)
- **按鈕與巨集**。展開時每列以 `SecureActionButtonTemplate` 執行該名字的 `macrotext`。左側準星可拖曳位置，左鍵收合與展開，右鍵開啟設定。目標快捷鍵和收合列可用一段巨集依序搜尋多個名字。 `TargetMacro` 開頭通常是 `/cleartarget [nocombat][dead]`，每個 `/targetexact` 後再加 `/cleartarget [dead]`，後續名字以 `[noexists]` 接續。標記及隊伍 Ping 依版本、設定和隊伍權限而定。 [目標清單架構](https://polestar.guide/docs/contributors/architecture/qol#target-list) · [巨集產生器](https://github.com/fitzforge/polestar/blob/v0.4.4.2/addon/Polestar/QoL/Buttons.lua#L2057-L2096)
- **附近高亮**。用目前目標及 `nameplate1` 到 `nameplate40` 讀取可讀的同名活怪或 NPC，更新列的底色與邊框。綠色 NPC 名稱來自類型配色。遊戲執行選取時採用自己的搜尋範圍。 [附近判定](https://github.com/fitzforge/polestar/blob/v0.4.4.2/addon/Polestar/QoL/Buttons.lua#L2460-L2497) · [類型配色](https://github.com/fitzforge/polestar/blob/v0.4.4.2/addon/Polestar/QoL/Buttons.lua#L2262-L2269)
- **同名與戰鬥**。離戰且目前目標是名單中的同名活目標時，`PreClick` 暫時省略起始清除，讓 `/targetexact` 嘗試切到下一個同名個體，`PostClick` 還原。戰鬥鎖定期間沿用已套用的巨集，名單變更等離戰套用。 [同名輪替](https://polestar.guide/docs/contributors/architecture/qol#pressing-again-moves-on) · [套用目標清單](https://github.com/fitzforge/polestar/blob/v0.4.4.2/addon/Polestar/QoL/Buttons.lua#L3330-L3358)

玩家版的巨集範例與操作說明見 [怪物選取巨集攻略](../../../../guides/targeting-macros/index.html#polestar)。

## 地面標記

查證日：2026-11-29。內建團隊管理面板（小隊框架旁的展開箭頭）有「單位／地面」分頁，「地面」分頁點圖示就能放，最後一顆按鈕清除全部。地面標記要在小隊或團隊裡才能放，團隊中還要有標記權限。

想更快放標記就用 [EasyMarks Forever](https://www.curseforge.com/wow/addons/easymarksforever)（Hammerdance，MIT，`Interface: 16001`）。以下依 0.1.11-rc1 的 `README.txt`：

- **非戰鬥**：按住 Ctrl 雙擊地面，或輸入 `/emf world`，會開出地面標記輪盤。選好圖示後，用原生瞄準圈點地面放下。輪盤中央的 X 清除全部地面標記，右鍵取消。
- **戰鬥中**：只能用快捷鍵開輪盤。到「選項 > 按鍵設定 > EasyMarks Forever」綁「Toggle world marker wheel」。插件不會自動綁鍵；有沒有綁過，可在 `WTF/Account/<帳號>/bindings-cache.wtf` 搜 `EasyMarksForever`。
- **單位標記輪盤**：非戰鬥中雙擊怪物模型或姓名板就會開。戰鬥中雙擊預設目標頭像，或用另外兩個快捷鍵。標記一律加在當下的目標上。
- **限制**：作者標為 release candidate，說明寫明沒在實際客戶端跑過；Lua 裡沒有語系判斷，介面是英文。

用戶端有 `PlaceRaidMarker`、`ClearRaidMarker`（2026-11-29 在 `Wow.exe` 找到字串），但 `/wm`、`/cwm` 巨集還沒實測。

## 雙天賦換裝

查證日：2026-11-30。一鍵換兩套裝備用遊戲內建的裝備管理員就夠，不必裝插件：

- **位置**：角色視窗右上的第二個分頁（頭盔加劍圖示）。穿好一套按「新設定」命名，之後選套裝按「裝備」。2026-11-30 盤點已安裝的插件，沒有一個改動這個面板，玩家截圖看到的就是內建版本。
- **一鍵**：把清單裡的套裝拖到快捷列，或寫巨集 `/equipset 套裝名`；名稱要完全一致（[Warcraft Wiki](https://warcraft.wiki.gg/wiki/Equipment_manager)）。
- **一顆互切**：坦騎和懲戒差在有沒有拿盾，`/equipset [equipped:盾牌] 懲戒; 防騎` 拿盾時換懲戒，否則換防騎。條件寫台服名稱，見[裝備條件](#巨集裡的台服名稱)。還沒在遊戲內實測；戰鬥中防具換不了，兩套只差武器時能不能照樣換也還沒測。
- **換了裝備要重存**：選那一套按「儲存」，不然下次換裝會穿回舊的。另一套的物品要放背包，銀行裡的只有開著銀行時拿得到。需離線核對兩套時，見[用 ForeverAH 讀取已存的防護與神聖](equipment-sets.md)。
- **綁天賦**：正式版點套裝列的齒輪可以指定給專精，切天賦就自動換裝。永恆有沒有這個選項還沒在遊戲內確認；Forever Fishing 會呼叫 `C_EquipmentSet.GetEquipmentSetAssignedSpec`，但有防呆，不能當證據。Warcraft Wiki 的 `/equipset [spec:1] 懲戒; [spec:2] 防騎` 搭 `/usetalents` 寫法在永恆也還沒實測。永恆插件讀雙天賦用的是 `GetActiveTalentGroup`、`C_SpecializationInfo.GetActiveSpecGroup`。

**想穿上套裝時順便切天賦**，才需要 [ItemRack TBC Classic & Forever](https://www.curseforge.com/wow/addons/itemrack-forever)（Chairface30，Public Domain，[原始碼](https://github.com/Chairface30/Itemrack-BCC)）。以 2026-10-05 的 v6.0.4（`Interface: 16001`）為準：

- **天賦**：Sets 分頁每套可指定天賦 1 或 2，穿上該套時切到那個天賦；戰鬥中與 PvP 副本不切。方向和內建的綁定相反：切天賦不會自動換裝，自動事件只有姿態、坐騎、喝水這類。
- **操作**：小地圖按鈕左鍵換套裝、右鍵開設定；`/itemrack equip <套裝>`、`/itemrack toggle <套裝>`、`/itemrack spec 1|2`；巨集函式 `EquipSet("套裝")`、`ToggleSet("套裝")`。
- **限制**：原始碼沒有語系檔，介面是英文。作者頁列出的已知問題是部分全域設定無法運作或儲存。

## 防護聖騎士

Forever 和舊經典版不同的坦克要點（GearInsight 技能資料與 [Warcraft Tavern](https://www.warcrafttavern.com/forever/news/all-changes-to-paladins-in-wow-forever/)）：

- **嘲諷**：掛憤怒聖印時審判會嘲諷 4 秒（RankedBoost 寫 3 秒），10 碼，冷卻 10 秒。審判不消耗聖印，也不佔公共冷卻，所以能跟其他技能寫在同一巨集。
- **正義之怒**：坦克必開，神聖傷害的仇恨加成靠它。
- **神聖打擊**：基本技能；天賦鐵之教條讓它的仇恨 +30%。神聖之盾造成的傷害仇恨 +20%。
- **迅捷審判**：防護天賦，點了才會進技能書。瞬發、10 碼、冷卻 1 分鐘、不佔公共冷卻，也不跟審判共用冷卻，等於多一次審判，常用作第二次嘲諷（Wowhead 1.60.1）。DungeonsForever 天賦資料寫成「結束審判冷卻並讓下次審判免費」，兩者不同時以遊戲內提示為準。
- **天賦技能沒學時**：巨集那段靜默失效，也不會改放分號後面的技能。查天賦可用 `forever_api.py character <slug> --part specializations`，但它是登出時的快照：2026-11-29 API（Last-Modified 13:48）沒有迅捷審判，玩家技能書裡卻已經有了。判斷有沒有學，以遊戲內技能書為準。
- **奉獻**：仇恨全來自傷害，低等級的仇恨約按傷害比例下降。等級 1 適合省藍讓怪先進仇恨表，開怪搶仇恨用最高等級。

2026-11-28 從 Wowhead 永恆繁中核對的名稱：

| 英文 | 台服 | 法術 ID |
| --- | --- | --- |
| Seal of Fury | 憤怒聖印 | 1311649 |
| Swift Judgement | 迅捷審判 | 1310994 |
| Righteous Fury | 正義之怒 | 25780 |
| Holy Shield | 神聖之盾 | 20925 |
| Hammer of the Righteous | 公正之錘 | 407632 |
| Templar's Bulwark | 聖殿騎士之壁壘 | 1311015 |
| Blessing of Sacrifice | 犧牲祝福 | 6940 |
| Consecration | 奉獻 | 26573 |

公正之錘 40 級可用，需單手斧、錘或劍，與神聖打擊共用冷卻（RankedBoost）。

## 仇恨顯示

**內建設定**：2026-11-28 在永恆 `Wow.exe` 找到 `threatShowNumeric`、`threatWarning`、`threatPlaySounds`、`threatWorldText` 四個 CVar，可用 `/console threatShowNumeric 1`（目標框架顯示仇恨百分比）、`/console threatWarning 3`（任何情況都警告）開啟。這只證明用戶端有這些設定，畫面效果尚未在遊戲內驗證；給建議時照實標明。

**插件**：以下 2026-11-28 在 CurseForge 都列 Forever 1.60.1，都沒有繁中介面。

| 插件 | 類型 | 備註 |
| --- | --- | --- |
| [ForeverThreat](https://www.curseforge.com/wow/addons/foreverthreat-threat-meter-for-wow-forever)（Loyftwa） | 仇恨表 | 下載量最大。顯示百分比、離 OT 差距、TPS；`/ft`、`/ft config` |
| [ForeverThreat](https://www.curseforge.com/wow/addons/foreverthreat)（iThomthi） | 仇恨表 | 同名不同專案，`/ft` 指令相同，擇一安裝 |
| [Threat Plates](https://www.curseforge.com/wow/addons/tidy-plates-threat-plates) | 姓名板 | 依仇恨染色；`/tptp`、`/tptptank` |
| [Forever: Threat (Plates & Bar)](https://www.curseforge.com/wow/addons/forever-threat-plates-bar) | 仇恨條＋姓名板邊框 | 輕量 |
| [Light Party Threat](https://www.curseforge.com/wow/addons/light-party-threat) | 小隊仇恨表 | 設定有簡中；受限值顯示 RESTRICTED |

坦克常見組合是一個仇恨表加一個姓名板；姓名板與 Plater、整合 UI 的姓名板擇一，見[插件挑選](addon-selection.md#功能取捨)。Nyari Threat 作者說 Forever 戰鬥中會對插件隱藏精確仇恨數值，其他插件也提到受限值，所以戰鬥中可能只看到分段或 RESTRICTED。

## 網站頁面

公開給玩家的版本在 `paladin-tank/index.html`，每個巨集附複製按鈕與「已實測／待實測」標籤。這份參考的名稱、寫法或實測結論改了，同步改頁面。
