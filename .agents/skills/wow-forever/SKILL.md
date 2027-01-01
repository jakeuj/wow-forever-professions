---
name: wow-forever
description: 查證《魔獸世界：永恆》（WoW Forever／wowf）台服玩法、坐騎與營地、節慶（暗月馬戲團）、團本開荒與備戰、角色背包與任務道具、插件與客戶端、聖騎士巨集與 YEMS 防騎輪替、永恆插件在 CurseForge 的相容性、專業傳承與練等、拍賣行情與 AH 報告、裝備與代工材料購物清單、歷史低價與分批採買、分解轉賣與聯結水晶自用採購、物價通膨、現金／G 比值與配方利潤。離線讀取 ForeverAH 的裝備管理員防護與神聖套裝、附魔與隨機詞綴。查防護與神聖聖騎士的 Forever Leveling BiS 團本 T1、免打團取得方式、防騎 440 防禦試算、團本前缺件來源與可否代工、魂鑄（T0.5）任務材料、亡骨套裝與蠻皮護甲片、苟馬克鍛造圖樣與自製鎧甲備料、祖爾法拉克單刷與設計圖：護衛手套掉落、長青盾牌設計圖掉落與鍛造專精、T1 製造限制與補裝順序、雙天賦任務選裝。懲戒與防護的練等換裝、裝備截圖與 AH 採買依本機 Forever Leveling BiS 核對等級、專精、特效與最佳持有裝。維護本 repo 的公會官網、GitHub Pages 玩家工具、Battle.net API 資料串接、Discord 公開訊息整合與手機 Gemini 查詢。
---

# 魔獸世界永恆

使用台灣繁體中文和台服遊戲名稱，保留插件、指令、檔名與 API 原文。台服日期與時刻用台灣時間。

依指定版本、路徑或對話確認目標。永恆是 WoW Forever（`wowf`、`_forever_`）。玩法與相容性以當前 Forever 版本和內容階段查證。公告查[永恆官網](https://worldofwarcraft.blizzard.com/zh-tw/forever/)和[台灣官方新聞](https://worldofwarcraft.blizzard.com/zh-tw/news/)，繁中物品與法術查 [Wowhead 永恆](https://www.wowhead.com/forever/tw/)。以舊經典版資料提供線索時，標明永恆的驗證狀態。

需要角色、陣營、安裝目錄或 API slug 時，讀家目錄的 `.config/wow-forever/local.md`（Windows 為 `%USERPROFILE%\.config\wow-forever\local.md`）。讀存檔或插件前先確認安裝根目錄底下有 `_forever_`。腳本提示改用其他路徑時，依提示更新 `local.md` 再繼續。優先查使用者指定的角色，未指定時查檔內主角色。

- **個人進度**依[最新資料去哪查](references/local.example.md#最新資料去哪查)重查等級、專業點數、已學配方、庫存與金幣。談預算或由誰付款時，當下重讀 Syndicator，列出各角色金幣再合計，因為玩家會在對話途中轉帳和存檔。角色 API 可能落後一兩天，Syndicator 在 `/reload` 或登出時寫入存檔。同一項資料有兩個來源時取較新者，回報兩邊的時間。
- **聖騎士比裝**先按本次需求或 `local.md` 分清目前練等與滿級要用的專精。懲戒、防護依本機 [Forever Leveling BiS 等級評分](references/class-gear-stats.md#forever-leveling-bis-等級評分)分開列分數、增減百分比與特效，未滿 60 級時分列目前等級與 60 級。神聖與滿級套裝依[坦補配裝](references/class-gear-stats.md#聖騎士坦補第一階段配裝)核對，分數、整套與附魔用[離線引擎](references/class-gear-stats.md#離線引擎)重算。指定坦補套裝或查個人附魔時，先讀該角色的[裝備管理員快照](references/equipment-sets.md)，分清已存配裝、上次實穿與最佳持有裝。一般背包與任務裝比實穿，截圖比圖中指定的裝備。AH 採買先查同部位可穿的最佳持有裝，勝過它才列為升級並附買價。玩家刷新拍賣或問還缺什麼時，[重掃整份掛單](references/class-gear-stats.md#整份掛單重掃)，隨機詞綴也要算。推薦高價或代工裝時，同時給[第二名的分數差與價差](references/class-gear-stats.md#花大錢前先比第二名)。
- **AH 採購一律附比價**。不論裝備、附魔、材料或耗材，推薦購買時列最新來源與台灣時間、掛價與數量、七天最低、歷史最低及日期、可取得的備料費與代工限制。先用 [私人採購助手](references/owner-sync.md#私人採購助手) 批查 `buy_advice.py prices` 或 MCP `get_item_prices` 的 `shopping`。資料缺少時註明，不用零元代替。詢問「AH 有啥值得注意的」時先看 `signals` 和 `advice`，需要完整插件清單再看 `bis60`。防護降防仍列推薦，分開標示實穿與最佳持有裝換裝前後防禦、440 缺口。
- **私人設定**依[本機設定範本](references/local.example.md)記在 repo 外的 `local.md`。使用者提供或更正設定時，按需確認欄位，只記穩定事實、決定與存檔查不到的資訊。憑證只記存放位置。帳號目錄、私人角色、BattleTag、未公開聯絡方式與本機絕對路徑留在操作環境。公開文件、範例與測試使用佔位符或相對路徑，公會聯絡方式以現有招募內容為準。
- **從 repo 外的連結載入**（例如遊戲資料夾）時，先取 `<skill-dir>` 的實際路徑：Windows 用 `(Get-Item '<skill-dir>').Target`，macOS 用 `realpath`。以實際路徑的上三層為 repo 根目錄，據此開啟 `../../../` 連結，並在那裡執行以 `.agents/` 或 `scripts/` 開頭的指令。
- **Windows 腳本**執行前設 `PYTHONIOENCODING=utf-8`，讓導向檔案或管線的繁中輸出使用 UTF-8。

## 依任務讀取

### 插件與客戶端

| 任務 | 參考 |
| --- | --- |
| 選插件、插件操作或設定（例：拍賣場預設購買數量）、比較功能重疊或繁中支援 | [插件挑選](references/addon-selection.md)、[插件功能與指令](references/addon-feature-guide.md)。比較 GearInsight 和整合 UI、AtlasLoot、Questie 或 LFG Forever 時讀 [GearInsight 分工](references/gearinsight-overlap.md)。 |
| Mist小嵐的永恆 UI 推薦影片、血條匯入碼或個人資源列 | [影片中的插件與設定](references/addon-selection.md#mist小嵐的永恆-ui-影片) |
| Polestar 裝備評分、直接調整專精權重、匯入 Pawn、切天賦後套用哪組權重 | [Polestar 裝備評分與屬性權重](references/addon-feature-guide.md#polestar-裝備評分與屬性權重)。 |
| Forever Leveling BiS 是否讀取光之勇士點數，或和無限副本手冊、SixtySim 的懲戒分數不同 | 查[插件的評分與天賦](references/addon-feature-guide.md#forever-leveling-bis-裝備評分)，再依[懲戒練等模型比較](references/class-gear-stats.md#懲戒練等模型比較)對齊版本、權重單位與比較基準。 |
| 拍賣場成品提示框、製作成本、圖樣價或收材料找朋友代工 | 先看[無限副本手冊的成品與圖樣估價](references/addon-feature-guide.md#拍賣場成品與圖樣估價)。要判斷划不划算，依[直接買或收料代工](references/market-recipe-value.md#直接買或收料代工)算買足成本與代工費上限。 |
| Forever Market Intelligence（FMI）、Gold Maker、Deal Sniper、Companion 分享或 FMI 官網 | 查遊戲內功能與設定讀 [FMI 插件](references/addon-feature-guide.md#14-forever-market-intelligence)。查台服社群行情、成交證據或下載讀 [FMI 官網](references/addon-feature-guide.md#fmi-官網與社群行情)。 |
| 拍賣小幫手的完整掃描有沒有價階、能不能匯出，或有人提過功能請求嗎 | [拍賣小幫手的價階與功能回報](references/auction-market.md#拍賣小幫手的價階與功能回報) |
| 信箱插件、一鍵收信、快速附加與分身寄信 | [Posty Forever 信箱插件](references/addon-feature-guide.md#posty-forever-信箱插件)。 |
| 問裝什麼插件能現在補團本攻略資料，或手冊與 DBM 能否當來源 | 先依[開放前查插件與客戶端](references/raid-preparation.md#開放前查插件與客戶端)讀本機資料、公開發佈包與對應版本的遊戲資料。 |
| DungeonsForever 畫面出現簡體、方框或非台服譯名，更新後重套或還原繁中修補，依 ID 核對官方譯名，銀色黎明徽章自動換裝 | [DungeonsForever 繁中修補與徽章自動換裝](references/addon-maintenance.md#dungeonsforever-繁中修補與徽章自動換裝) |
| 插件版本、啟用狀態、安裝、更新或 Lua 錯誤 | [插件維護](references/addon-maintenance.md)。查 `SetCooldown`、taint、持續報錯、CPU 偏高或掉幀時，讀[找出持續報錯的插件](references/addon-maintenance.md#找出持續報錯或疑似吃-cpu-的插件)。分辨同名套件時讀 [AtlasLoot 專案與版本](references/environment-and-atlasloot.md)。 |
| 插件開發、戰鬥 HUD、設定頁、小地圖入口或 Lua API | [插件開發](references/addon-development.md) |
| SealEchoTW、懲戒一鍵切印、圖示點擊施放或回音倒數 | [聖印回音與一鍵切印](references/addon-development.md#聖印回音與一鍵切印)。先分辨發佈版與本機測試版，再核對按鍵實際施放的技能和亮燈條件。 |
| 依職業載入插件、天賦啟停、切天賦後監控仍在執行 | [職業與天賦啟停](references/addon-development.md#職業與天賦啟停) |
| CurseForge 發佈、tag 自動打包、webhook、ZIP 上傳或檔案補正 | 載入全域 `curseforge-publish`，再依目標 repo 的發佈方式操作。永恆實測與插件入口見 [CurseForge 依標籤自動打包](references/addon-development.md#curseforge-依標籤自動打包)。 |
| CurseForge CLI 相容性或 WoW 專案介紹同步 | [CurseForge CLI 與作者 API](references/curseforge-author-api.md) |
| CurseForge 作者後台編輯介紹、上傳截圖或設定精選圖庫 | [CurseForge 專案介紹與圖庫](references/addon-maintenance.md#curseforge-專案介紹與圖庫) |
| 自製台服 AH 插件、全場價階與遊戲內買點 | [台服拍賣買點插件](references/addon-development.md#台服拍賣買點插件)。查冷卻、逾時或其他插件是否搶掃時，讀[自動掃描驗收與排錯](references/addon-development.md#自動掃描驗收與排錯)。查快照的詞綴價階，或轉述遊戲內「歷史低價」時，讀[讀快照的詞綴與買點](references/addon-development.md#讀快照的詞綴與買點)。 |
| 插件能否不 `/reload` 就存檔、把遊戲內資料匯出到 Mac，或 `C_AddOns.SaveAddOns()` 能否寫出存檔 | [插件存檔與匯出](references/addon-development.md#插件存檔與匯出) |
| 插件打 localhost、呼叫本機 AI，或把遊戲外分析顯示在遊戲內 | [插件串接本機 AI](references/addon-development.md#插件串接本機-ai) |
| 客戶端安裝、只留永恆、停用 CurseForge Retail 或 Battle.net 卡在解除安裝 | [客戶端版本管理](references/client-installation.md)。建角想預設 Region 或 PvP 讀[建角的 Region 與玩法規則無法預設](references/client-installation.md#建角的-region-與玩法規則無法預設)。關掉好友上線的提示音讀[好友上線提示音](references/client-installation.md#好友上線提示音)。 |

### 角色與專業

| 任務 | 參考 |
| --- | --- |
| 職業巨集、巨集放不出來或遭封鎖、標記目標、坦克技能、仇恨顯示（內建設定、仇恨插件）或雙天賦一鍵換裝 | [職業巨集與仇恨顯示](references/class-macros-and-threat.md)。聖騎士同鍵輪替、`/castsequence` 與原生 `/swapactionbar` 見[聖騎士的審判與斬殺巨集](references/class-macros-and-threat.md#聖騎士的審判與斬殺巨集)。防騎不裝插件的 Q／E／R 組合見[防騎多按鍵內建巨集](references/class-macros-and-threat.md#防騎多按鍵內建巨集)。地面標記（內建面板、EasyMarks Forever）讀[地面標記](references/class-macros-and-threat.md#地面標記)。換裝（內建裝備管理員、ItemRack）讀[雙天賦換裝](references/class-macros-and-threat.md#雙天賦換裝)。 |
| YEMS Forever、防騎一鍵循環、截圖的 B／P 標記、奉獻跳過或憤怒之錘卡住 | 先看 [YEMS 防騎一鍵輪替](references/class-macros-and-threat.md#yems-防騎一鍵輪替)，預設只輪替神聖之盾與神聖打擊，奉獻手動放。只輪替神聖打擊和憤怒之錘見 [YEMS 雙招實測](references/class-macros-and-threat.md#yems-forever-同鍵輪替)。 |
| 按名稱選怪、`/targetexact` 巨集或 Polestar 目標清單 | [Polestar 目標清單與選取巨集](references/class-macros-and-threat.md#polestar-目標清單與選取巨集)。 |
| 配裝屬性與專精天賦 | 恢復薩滿見[職業配裝屬性](references/class-gear-stats.md)。懲戒騎挑力量、智力、法傷時，先依[懲戒騎練等屬性](references/class-gear-stats.md#懲戒騎練等屬性)按等級換成力量當量；細算白字、法傷和喝水時間見[智力、力量與普攻換算](references/class-gear-stats.md#智力力量與普攻換算)。洗點見[懲戒騎洗點與換裝](references/class-gear-stats.md#懲戒騎洗點與換裝)。 |
| 聖騎士平常放力量還是王者 | 依[聖騎士的力量祝福與王者祝福](references/class-gear-stats.md#聖騎士的力量祝福與王者祝福)用當前技能等級、面板和武器比較。 |
| 懲戒騎 1–60 級何時換雙手武器、影片推薦哪把、不買拍賣裝怎麼練 | 比對影片武器的台服名稱、裝備等級與取得方式，見[影片武器路線](references/ret-leveling-weapons.md#影片的兩條路線)。想省金時按角色陣營選[免拍賣場的任務武器](references/ret-leveling-weapons.md#免拍賣場的任務武器)。 |
| 部落懲戒騎 50–60 級、海加爾山新任務與郵差包、黑龍門任和弗丁印記怎麼併 | 讀[部落懲戒騎後段練等](references/horde-ret-leveling.md)，按角色進度排野外路線、黑石塔三個黑上目標、斯坦索姆取畫與米蘭達交接。 |
| 查我的防護與神聖兩套、哪格沒附魔、盾牌是否共用、主手或聖契差異 | 從 repo 根目錄跑 `python .agents/skills/wow-forever/scripts/equipment_sets.py --json`，按[離線查裝備管理員](references/equipment-sets.md)逐格核對時間、詞綴與附魔。缺檔或過舊時依[取得與驗收](references/equipment-sets.md#取得與驗收)更新。 |
| 背包換裝、任務獎勵、拍賣比裝 | 依[按角色天賦比較拍賣裝](references/class-gear-stats.md#按角色天賦比較拍賣裝)核對實穿、庫存、詞綴與護甲偏好。任務裝見[任務獎勵反查](references/public-data-sources.md#任務獎勵反查)。 |
| 「我看比較爛？」、秒傷較高卻顯示降級、Polestar 或遊戲截圖與 AH 建議不同 | 先[核對提示框的升降級](references/class-gear-stats.md#核對提示框的升降級)。傷害區間或速度有出入時再查[武器詞綴與秒傷](references/class-gear-stats.md#武器詞綴與秒傷)。 |
| 弗丁印記、弗丁徽記之戒、《愛與家庭》、《在夢中》 | [弗丁印記任務線](references/class-gear-stats.md#弗丁印記任務線)有 52 級起點、部落路線、斯坦索姆取畫與坦補、懲戒的擇一獎勵。 |
| 懲戒練等兼坦或補、法傷板甲能否共用 | 依玩家本次指定或 `local.md` 的練等分工選裝。主懲戒、副防護見[懲戒練等兼坦的採買順序](references/class-gear-stats.md#懲戒練等兼坦的採買順序)。兼補或比較三系時見[聖騎三系共用裝備](references/class-gear-stats.md#聖騎三系共用裝備)。 |
| 防騎該堆多少防禦、440 免爆、碾壓與圓桌、亡骨套、蠻皮護甲片、換好坦裝後重掃 AH | 先按[防騎 440 防禦試算](references/class-gear-stats.md#防騎-440-防禦試算)核對實穿、預知、附魔和套裝，計算每一步淨增與血量、法傷取捨。重掃時兼看[整份掛單](references/class-gear-stats.md#整份掛單重掃)，排除已持有的唯一戒指和飾品。 |
| 防騎、補騎 BiS、坦補雙修、正義套或幽坑城真幣換裝 | 依[聖騎士坦補第一階段配裝](references/class-gear-stats.md#聖騎士坦補第一階段配裝)區分[58 級到團本前](references/class-gear-stats.md#58-級到團本前)與[第一階段團本目標](references/class-gear-stats.md#第一階段團本目標)。查改版差異、虔誠或魂鑄看[坦補整套改版對照](references/class-gear-stats.md#坦補整套改版對照)，分清單件、整套與已穿裝影響。查 Forever Leveling BiS 團本 T1 時依指定截圖核對整套與[免打 T1 的 6 件](references/class-gear-stats.md#免打-t1-的取得方式)。真幣值不值得換、先換哪件查[幽坑城真幣兌換](references/class-gear-stats.md#幽坑城真幣兌換)。查當期熱修、陣營和取得條件，再按實際天賦驗算整套。 |
| 防護附魔截圖、綠勾、防禦 440 過濾器、蠻皮護甲片貼完還差多少、移形披風怎麼附 | 用[防禦試算範例](references/class-gear-stats.md#從-415-算到-440)區分目標、實穿與面板，只加淨差。查[移形披風附魔](references/class-gear-stats.md#移形披風附魔)比較長期與過渡選項，依[聖騎士附魔](references/class-gear-stats.md#聖騎士附魔)排除預留料後逐件比價。 |
| 聖騎士附魔順序、附魔武器 - 灼熱武器、附魔武器 - 冰寒、附魔武器 - 揭露、頭腿秘藥與聖典、暗影之皮與磨損的憎惡縫合線掉落、戈多克巨魔裝 | [聖騎士附魔](references/class-gear-stats.md#聖騎士附魔)有逐部位分數、材料、判斷順序與模擬估值的限制。頭或腿用秘藥時看[頭腿附魔](references/class-gear-stats.md#頭腿附魔)比較防護與神聖的分數、材料與綁定。急速秘藥先套用 12/22 暗改。 |
| 團本製造裝只能穿一件、覺醒種莢、延展自然精華或先做哪件 T1 | 查[工匠級別穿戴上限與圖紙](references/endgame-crafting.md#t1-製造限制與取得方式)。聖騎士依[坦補雙修的 T1 製造順序](references/class-gear-stats.md#坦補雙修的-t1-製造順序)比對掉落、套裝效果與防禦缺口。 |
| 防騎 T0.5 魂鑄套熱修、法傷與力量 | 見[防騎魂鑄套與團本前配裝](references/class-gear-stats.md#防騎魂鑄套與團本前配裝)。用物品 ID 分辨三系版本，再依仇恨、生存與套裝件數比較。 |
| 職業天梯、聖騎士排第幾、MythicSim 或 SixtySim 模擬、懲戒 60 級屬性與天賦 | 見[懲戒 60 級打團排名與屬性](references/class-gear-stats.md#懲戒-60-級打團排名與屬性)。重查前讀[查證方式](references/class-gear-stats.md#查證方式)的模擬站資料位置，回答時寫出快照日期，並區分打團與練等。 |
| 坦補與懲戒的聖契怎麼選、去哪買或找誰代工 | v1.24.1 防護與神聖的團本前、團本 T1 取捨、兩本新聖契材料與秘法熔爐見[聖契選擇與代工](references/class-gear-stats.md#聖契選擇與代工)。熱情的掉落與拍賣見[熱情聖契取得方式](references/class-gear-stats.md#熱情聖契取得方式)。配裝見[熱情聖契與十字軍審判](references/class-gear-stats.md#熱情聖契與十字軍審判)，依審判覆蓋率判斷收益，並核對額外加成的共享與換裝機制。 |
| 背包、銀行、信箱或跨角色庫存，信件多久到期 | [Syndicator 庫存](references/syndicator-inventory.md)。查包包裡有哪些魚，走[魚類庫存與物品 ID](references/syndicator-inventory.md#魚類庫存與物品-id)。 |
| 清背包、哪些任務道具能丟或已經能交 | 依[清背包與任務道具](references/syndicator-inventory.md#清背包與任務道具)核對角色進度、物品用途與實際可騰出的一般背包格數。 |
| 傳承點數怎麼點、天賦效果與門檻、坦補 8 點配法 | [傳承天賦表](references/professions-and-legacy.md#傳承天賦表)。只問坦補先點什麼，讀 [60 級坦補 8 點配法](references/professions-and-legacy.md#60-級坦補-8-點配法)。 |
| 傳承點數怎麼取得、雙採集、雙製造小號或跨角色分工 | [專業與傳承](references/professions-and-legacy.md)。個人規劃依當前角色職業、種族和專業，公開網站方案可作範例。 |
| 依技能門檻與庫存算練等路線、材料或成本 | [專業練等試算](references/leveling-route.md) |
| 遊戲內自動選路、完整掃描與缺料清單 | [DungeonsForever＋Auctionator 專業衝等](references/profession-addon-workflow.md) |
| 採礦升點、秘銀與真銀礦點、何時能挖或熔瑟銀 | [採礦 235 到 250](references/professions-and-legacy.md#採礦-235-到-250) |
| 釣魚或烹飪：釣點、魚價、料理、升點、脫鉤與釣竿 | 先 `git fetch`，讀釣魚與烹飪攻略 `guides/fishing-cooking/index.html`；本機落後 `origin/main` 時用 `git show origin/main:guides/fishing-cooking/index.html`。問「該去哪釣魚」、釣魚賺金或某種魚的 AH 價格會不會改變首選，讀[依拍賣行情推薦釣點](references/professions-and-legacy.md#依拍賣行情推薦釣點)。能不能拋竿與脫鉤看[釣魚的有效技能](references/professions-and-legacy.md#釣魚的有效技能)，漁獲率看[公開資料來源](references/public-data-sources.md#依需求選來源)，某職業或天賦該吃什麼料理看[料理增益](references/public-data-sources.md#料理增益與職業選擇)，查單品魚價看[現價](references/auction-market.md#現價用哪個來源)。 |
| 荊棘谷釣魚大賽：開賽時間、名額、等級需求、奧金釣魚竿與硬幣獎勵、稀有魚、賽前準備 | [荊棘谷釣魚大賽](references/fishing-extravaganza.md) |
| 暗月馬戲團檔期、獎券備料與兌換、暗月週拍賣漲跌與賣點、套牌解鎖、賽吉增益 | [暗月馬戲團](references/darkmoon-faire.md)。問湊指定券數、聲望上限或代工購物清單，讀[按聲望與價階試算獎券](references/darkmoon-faire.md#按聲望與價階試算獎券)。問遊戲內比價，讀 [Faire Trade](references/darkmoon-faire.md#faire-trade)。暗月週的 AH 建議依[暗月週的買賣判讀](references/darkmoon-faire.md#暗月週的買賣判讀)。 |
| 科多馱運獸、商人坐騎、雙載，或營地機器人賣雜物、修裝、藍圖與查價 | [坐騎與營地商人](references/mounts-and-camping.md) |
| 防騎缺魔、奉獻耗魔、14/37/0、打王回魔 | [防騎缺魔](references/class-gear-stats.md#防騎缺魔)有技能耗魔與算法，做法與估算表在公開頁。按鍵設定見[YEMS 防騎一鍵輪替](references/class-macros-and-threat.md#yems-防騎一鍵輪替)。 |
| 聖騎士 60 級單刷、防騎刷金、祖爾法拉克或瑪拉頓首領路線、哭泣之洞刷生命精華、外服每小時收益能不能信 | [聖騎士 60 級單刷](references/paladin-solo-farming.md)。引用外服收益前先做[台服換算](references/paladin-solo-farming.md#外服收益換算成台服)。 |
| 設計圖：護衛手套掉落、祖爾法拉克金字塔怎麼開門、護衛手套能否代工、和苟馬克的設計圖：護衛護手有何不同 | 查[護衛手套的取得與鍛造](references/paladin-solo-farming.md#護衛手套的取得與鍛造)。依首領分列兩站樣本，走金字塔事件，先找維格利炸門。 |
| 祖爾法拉克之槌、加茲瑞拉召喚或棍子上的胡蘿蔔 | [祖爾法拉克取槌與任務](references/zul-farrak.md) |
| 團本開放、首領打法、門任、火抗、附魔或首晚物資 | [團本開荒與備戰](references/raid-preparation.md) |
| 苟馬克還要換哪些圖樣、商人貢獻點餘額、充盈瑟銀或護衛鎧甲值不值得做 | 先查[苟馬克的鍛造設計圖](references/endgame-crafting.md#苟馬克的鍛造設計圖)，扣除本人已學、已有圖和成品。依[防騎換圖與製作順序](references/class-gear-stats.md#防騎換圖與製作順序)算淨增與 440 缺口，再比[軍團鋼轉化、買錠與自熔](references/endgame-crafting.md#軍團鋼轉化與自熔比價)。 |
| 鍛造武器大師、聖騎坦補輸出武器、武器材料費或圖紙價格 | 見[武器大師與聖騎選擇](references/endgame-crafting.md#武器大師與聖騎選擇)。查貢獻點、聲望商人與 AH 掛單，見[武器圖紙價格](references/endgame-crafting.md#武器圖紙價格)。 |
| 聖劍代工、主熔爐怎麼用、要自備哪些營地道具 | 先查[聖劍代工與主熔爐](references/endgame-crafting.md#聖劍代工與主熔爐)，再依實際分工計入耗材和工錢。 |
| 長青盾牌配方怎麼拿、要護甲大師嗎、鑄劍大師能否一起做劍盾 | 讀[長青盾牌設計圖與鍛造專精](references/endgame-crafting.md#長青盾牌設計圖與鍛造專精)，分開說明團本掉圖、學習門檻、主熔爐與免打團拿成品的方式。 |
| 60 級製造、團本消耗品與配方取得優先序 | [後期製造需求](references/endgame-crafting.md) |

### 拍賣行情與採買

| 任務 | 參考 |
| --- | --- |
| 「AH 報告」 | 跑 [AH 報告](references/auction-market.md#ah-報告)，查買賣行情及主角色目前所需專精的武器和裝備。 |
| Forever Leveling BiS「推薦購買」截圖，問最低價或代工材料費 | 依[推薦購買截圖比價](references/auction-market.md#推薦購買截圖比價)按專精保留圖中每列，分列成品掛價、全買材料與扣庫存後的支出。聖騎士先核對[正義鞋款與鐵羽胸甲](references/market-recipe-value.md#正義鞋款與鐵羽胸甲)。 |
| 「這些裝備哪些值得買」、BiS 截圖轉 AH 清單、歷史低價或近期多少可以入手 | 依[裝備清單與入手價](references/auction-market.md#裝備清單與入手價)只查指定品項。扣掉已持有和不可交易的部件，逐件比現價、近期掛價與[代工成本](references/market-recipe-value.md#直接買或收料代工)。 |
| 「查製造成本」、BiS 製造裝整批比價、要哪種工作台、會內誰會做 | 依[整份製造裝清單](references/market-recipe-value.md#整份製造裝清單)用同一輪快照算材料、工作台與工錢上限，再用配方 ID 查公會工匠。 |
| 「這些材料現在適合買嗎」、整批材料七天低價、代工備料、含工錢的預算或分批匯入 Auctionator | 依[代工材料與分批採買](references/auction-market.md#代工材料與分批採買)沿用清單和已談好的報價，分開看單件低價、整批同輪低價估算、限價內件數與買齊總價。 |
| 「AH 有啥值得買？」「AH 推薦？」「現在買什麼？」或掃描後問有哪些買點 | 先查[私人採購助手](references/owner-sync.md#私人採購助手)的坦補與指定品，再跑 [AH 推薦](references/auction-market.md#ah-推薦)，查練功採買、自用換裝、分解和庫存賣點。可穿的分解候選先[比自用價值](references/auction-market.md#分解候選的自用價值)。要加入專業練等備料時，先[核對練等路線](references/auction-market.md#核對練等路線)。 |
| 主角色懲戒練到 60 要買什麼、星號收藏裡哪些值得買、常用圖紙、消耗品或任務備料 | 跑[聖騎練功採買](references/leveling-ah.md)。 |
| 懲戒練功喝什麼藥劑、怎麼搭配、低點會不會提醒補貨 | 先讀[懲戒練功藥劑](references/leveling-ah.md#懲戒練功藥劑)，再依 [Discord 練功補貨](references/owner-sync.md#練功補貨)核對庫存缺口、官方行情與通知狀態。 |
| 缺聯結水晶（分解語境的「聯盟水晶」）、做鐵羽護腿來拆、熟化毛皮加工或雷霆崖買符文線 | 見[聯結水晶與鐵羽護腿](references/auction-market.md#聯結水晶與鐵羽護腿)。自用比較直購、買裝拆和收料代工，代工要加縫紉機。指定「不扣庫存」時，後續查價和匯入都沿用全量。 |
| 分解賺錢、查分解獲利前十、本機掃描、買裝拆賣 | 依[分解採購](references/auction-market.md#分解採購)重算。站主的 AH 報告、推薦與購物清單預設只列**每件期望淨利至少 1 金**的轉賣買點，不能用整批利潤湊門檻。玩家指定本機時用 `--local`，前十名加 `--top 10`。推薦買裝拆賣、判讀分解截圖，或問「聯結水晶賣得掉嗎」時，見[分解材料的銷量與打平價](references/auction-market.md#分解材料的銷量與打平價)。 |
| 查分解表怎麼來、第三方資料授權或替代來源 | 見[分解表來源與替代資料](references/auction-market.md#分解表來源與替代資料)。 |
| 專業練等路線的採買、期貨或全市場異動 | 按[行情快訊](references/auction-market.md#行情快訊現在該買賣什麼)查[限量買點](references/auction-market.md#限量買點)。專業練等先[核對練等路線](references/auction-market.md#核對練等路線)，再估缺料與預算。附[可複製名稱與購物清單](references/auction-market.md#可複製名稱與購物清單)。 |
| 衝鍛造 300 要現在備料、還是等瑟銀降價 | 按[大宗材料分批採買](references/auction-market.md#大宗材料分批採買)比較部落近期走勢、買足成本與價格持平或上漲時的預算。 |
| 最近哪些 AH 物品漲得快、今日漲幅排行 | 跑[近期急漲](references/auction-market.md#近期急漲)，核對多輪前 20 件均價、單件掛單與單輪跳價。 |
| 跨陣營價差、聯盟或中立的現價、部落買來轉賣 | 先查三個市場的官方快照。依[跨陣營價差](references/auction-market.md#跨陣營價差)選每日排名、即時比價或單品查價。 |
| 現價、期間漲跌、時段分析、購物清單或掃描截圖 | 選讀 [拍賣行情](references/auction-market.md)的對應章節。 |
| 懲戒騎的法傷鎧甲、雙手武器會比力量或攻強裝便宜嗎 | 依[法傷與物理後綴比價](references/auction-market.md#法傷與物理後綴比價)配對同一件裝的掛單，分別查板甲與雙手武器的現價及近期價差。 |
| 查 AH 加星號的物品、確認收藏有沒有存到或匯出 CSV | 讀 [Auction Star 星號收藏](references/auction-market.md#auction-star-星號收藏)，從該角色的存檔取得清單。 |
| 阿莫比礦石走勢、物價通膨、現金／遊戲 G 比值 | 依題目查[阿莫比每日走勢](references/auction-market.md#阿莫比每日走勢)、[物價指數與通膨](references/auction-market.md#物價指數與通膨)或[現金與遊戲金幣比值](references/auction-market.md#現金與遊戲金幣比值)。 |
| 製造利潤排行：已學配方做來賣哪個最賺、不裝插件看製造利潤 | 跑[已學配方的製造利潤排行](references/market-recipe-value.md#已學配方的製造利潤排行)。 |
| 配方毛利、有價無市、歷史低價、NPC／任務來源、囤配方、回本、做來賣店（大廚師料理）、庫存賣商店、掛拍賣還是加工再賣（石頭做磨刀石），或冷卻轉化（月布、篩鹽器、奧金） | [配方毛利與採買](references/market-recipe-value.md)。賣庫存讀[庫存要賣商店還是掛拍賣](references/market-recipe-value.md#庫存要賣商店還是掛拍賣)。找遊戲內排序工具時讀 [配方利潤插件](references/addon-selection.md#配方利潤排序候選)。 |
| 漂流木箱（遭攔截的木箱）、商人貢獻點 | 用[每點成本試算](references/waylaid-crates.md#每點成本試算)比較部落 AH 價階、分身庫存與填料市值。問每點成本是不是低點、漲跌幅或多少可以買，讀[每點成本走勢與下手價](references/waylaid-crates.md#每點成本走勢與下手價)。 |
| 工匠令狀、補給聲望（杜洛塔物資流通）、密封令狀 | 配方聲望與是否值得衝崇拜見[聲望獎勵](references/craftsman-writs.md#聲望獎勵)。每日交付上限與台服重置時間見[令狀機制](references/craftsman-writs.md#機制)。木箱助手的搜尋區域、依等級和部落鳥點選地圖，讀[交付區域篩選](references/craftsman-writs.md#交付區域篩選)。按聲望缺額先交備齊的令狀、用 AH 價階補差額，讀[每份令狀的成本](references/craftsman-writs.md#每份令狀的成本)。 |

### API、網站與公會

| 任務 | 參考 |
| --- | --- |
| 拍賣 API 快照何時更新、是否整點、如何判斷有新快照 | [拍賣快照更新時間](references/battlenet-api.md#拍賣快照更新時間) |
| 跨陣營價差頁排程、資料沒更新、歷史快照或舊網址 | [跨陣營價差頁維護](references/profession-planner-site.md#跨陣營價差頁) |
| Battle.net 端點、OAuth、namespace、HTTP 429 或核對配方材料、產量與設計圖學習技能 | [官方 API](references/battlenet-api.md) |
| 使用 `forever_api.py` 或設定 DPAPI、macOS 鑰匙圈、環境變數 | [本機查詢與憑證](references/battlenet-local-tools.md) |
| 端點可用性、參數與涵蓋率 | [實測與重新探測](references/battlenet-api-coverage.md) |
| 客戶端資料表、Wowhead、飛行點／航線、論壇或外部資料整合 | [公開資料來源](references/public-data-sources.md) |
| 網站導覽、公開玩家工具、站主筆記、GitHub Pages 或拍賣排程 | 依[網站維護與頁面分工](references/profession-planner-site.md#頁面分工)選入口，再用 [README 維護地圖](../../../README.md#維護地圖)找程式與產物。 |
| 阿莫比「聯盟頻道」、Discord 訊息同步到公會官網或公告公開 | [Discord 訊息同步](references/profession-planner-site.md#discord-訊息同步)。 |
| 手機隨問隨查、Gemini 連接器、資料為何落後，或哪些採買機會會通知 | 公開入口見[手機查價與攻略](https://jakeuj.com/wow-forever-professions/mobile/)，私人問法見[站主同步筆記](https://jakeuj.com/wow-forever-professions/notes/mobile/)。比對來源時間、判斷哪些功能已上線或仍在規劃，讀[系統架構與驗證紀錄](../../../ARCHITECTURE.md)；查個人存檔用下一列。 |
| 推站主存檔到 Cloudflare、更新滿級坦補關注清單、查 Gemini 私人 MCP 網址或資料時間 | 依[站主存檔上線](references/owner-sync.md)操作。Windows 缺推送權杖時，查 [Wrangler 備援](references/owner-sync.md#windows-用-wrangler-備援)。 |
| Discord 整點報告有沒有更新、追蹤品項有沒有到價、行情何時抓 | 用 `owner_sync.py discord-status` 的 `hourly` 查整點報告，`collection` 查下一次抓行情的時間。用 `discord-hourly-preview` 核對指定物品的現價與上限。另外用 `owner_sync.py discord-buy-status` 查私人買點、`discord-buy-preview` 模擬通知。設定見 [Discord 整點報告](references/owner-sync.md#discord-買點通知)。 |
| 《黎明之劍》招募、公開聯絡、文案或插圖 | [公會招募素材](references/dawnblade-guild.md) |
