# 插件盤點、安裝與排錯

## 辨識分支與啟用狀態

從安裝根目錄的 `.build.info` 選啟用的 `Product=wowf` 列，並核對 `_forever_/.flavor.info`。多個版本共用安裝根目錄時依 Product 選列。插件放在 `_forever_/Interface/AddOns`。可用唯讀工具盤點各 `.toc`。

```sh
python '<skill-dir>/scripts/inspect_install.py' --root '<WoW 安裝根目錄>' --addon '*AtlasLoot*'
```

`--root` 接受安裝根目錄或 `_forever_` 目錄，省略 `--addon` 會盤點全部插件。檢查角色啟用狀態時，優先讀 `_forever_/WTF/Account/<帳號>/<伺服器>/<角色>/AddOns.txt`。依插件宣告查角色層或帳號層 `SavedVariables`；磁碟紀錄可能落後遊戲內尚未儲存的狀態。查客戶端解除安裝、CurseForge 忽略其他版本或共用 `Data`，見[客戶端版本管理](client-installation.md)。

## 查證版本與相容性

- 開作者的專案頁和具體發佈檔案頁，對照已裝 `.toc` 的 `Version`、`Interface`、`X-Curse-Project-ID`，核對 Forever flavor、支援版本、更新日期與變更內容。以專案 ID 和套件目錄分辨同名插件，依各專案自己的發佈紀錄比較。DungeonsForever、ForeverDungeons、DungeonJournal 各有獨立的套件；AtlasLoot 見[專案與版本辨識](environment-and-atlasloot.md)。
- 回報時區分套件宣告、實際啟用與遊戲內驗證。定位載入或 Lua 問題時核對 API、依賴與實際執行結果；調整 `Interface` 只會改宣告。
- 核對 `zhTW` 選單、中文遊戲資料與字型顯示；採用 `zhCN` 回退時明示。挑插件時以需求、相容分支與維護狀況判斷現有版本能否繼續用，並核對重複模組。詳見[插件挑選](addon-selection.md)。

### 核對本機版與發佈 tag

手動安裝或本機修補後，`inspect_install.py` 讀到的 `## Version` 可能與程式碼不同。先依 Forever 採用的 `.toc` 核對載入順序，再到插件自己的 repo 比對各檔案。用 `git hash-object --no-filters "<已安裝的檔案>"` 對照 `git rev-parse "<tag>:<repo 內相對路徑>"`。若結果不同，檢查換行、打包替換和實際內容差異，分開回報版本宣告、相符的檔案與本機修改。

例如 SealEchoTW 曾標示 `1.0.9`，但 `SealEchoTW.lua`、`Talent.lua`、`Settings.lua`、`Minimap.lua` 都與 [1.0.10](https://github.com/jakeuj/SealEchoTW/tree/1.0.10) 相同，且本機 `.toc` 另有 `IconTexture`。使用者只要求修正本機版號時，僅替換該 `.toc` 的 `## Version`，回讀比對其餘位元組，保留圖示、編碼、換行和載入順序。這項修改只更新版本宣告。

## 安裝與更新

詢問推薦時先查證並回報。收到安裝、更新或修復要求時，優先沿用使用者的管理器與相同發佈來源。使用 CurseForge 時，從目前安裝或系統捷徑找管理器並確認選到 Forever。

1. 確認 `_forever_` 安裝路徑、目標專案 ID 與具體發佈檔案。遊戲執行中可先查證，關閉後再替換。
2. 備份要替換的插件目錄到 `AddOns` 外，確認更新會覆寫的本機修補。保留 `WTF`、SavedVariables 及其他插件。
3. 經管理器完成本次要求，整包子模組一起核對，避免混裝版本。需要 GitHub 專用分支、管理器沒有相容檔案或使用者指定手動安裝時，從作者來源下載 ZIP 到暫存位置，核對檔案路徑、頂層插件目錄、`.toc` 和必要依賴。只替換目標套件，結構為 `AddOns/<插件目錄>/<檔名>.toc`。
4. 回讀最終目錄、`.toc` 版本與專案 ID。有可用的遊戲環境就驗證載入、功能與 Lua 錯誤，回報實際完成的驗證層級。下載或驗證套件失敗時保留原安裝並說明原因。

**自製插件的本機測試版。** 玩家指定保留遊戲執行、離戰後自行 `/reload` 時，可先在 `AddOns` 外備份並逐檔核對，再只替換本次測試需要的檔案。保留本機 `.toc` 的圖示與載入順序。新增按鍵時另查插件根目錄的 `Bindings.xml`，只比較 `.toc` 內的 Lua 會漏掉它。若重載後仍找不到新增的綁鍵，完整重啟遊戲再查。回報時分清已寫入磁碟、已重新載入和已進戰實測。[SealEchoTW 測試方式](addon-development.md#測試循環)

## Lua 錯誤與設定修復

取得完整錯誤、觸發動作、客戶端與插件版本。核對已載入的分支、缺失依賴、重複目錄和子模組版本，再縮到最少相關插件重現。優先只停用或修復可疑插件。重設前備份該插件的 SavedVariables，使用當前 Forever 可用的指令和 API 驗證。採本機暫時修補時記錄修改位置、原因與復原方式。查 API、寫修補或自製插件見[插件開發](addon-development.md)。

### 找出持續報錯或疑似吃 CPU 的插件

1. **讀錯誤紀錄。** 路徑都在 `_forever_` 下，先核對每份紀錄涵蓋的時段。
   - `Logs/General.log`：有毫秒時間，用來算每分鐘筆數與單秒高峰。它會延遲分批寫入，訊息少時可能落後兩小時以上。最後一筆之後的時段先查下一份，等它補寫後再用時間戳複核。
   - `WTF/SavedVariables/Blizzard_Console.lua`：`/reload` 或登出時寫出，`messageHistory` 以 `Previous Session` 分隔各次載入，最後一段是剛結束的那次。訊息沒有時間戳。可用檔案修改時間與 `.bak` 協助分段，合併前比對前後重疊的完整錯誤堆疊序列，避免重複計數。判斷有沒有新錯誤時只數最後一段：前面各段是帶過來的舊紀錄，且會逐漸被新訊息擠掉，總數變少不代表問題減輕。
   - **各段的啟用狀態**：`AddOns.txt` 只反映最近一次變更。插件有載入時，`/reload` 或登出會重寫它的 `SavedVariables`；修改時間停在較早的重載，代表之後那幾段沒有載入。沒有宣告存檔的插件無法這樣判斷。
   - `Logs/FrameXML.log`：缺少依賴等載入失敗，每次載入記一次。
2. **分辨肇因與受害者。** 按錯誤內容分組計數，找 `execution tainted by '<插件>'` 點名的插件。堆疊裡的 `Blizzard_ActionBar`、`Blizzard_GamepadActionBars` 通常是被污染的一方。`SetCooldown` 的 `Secret values are only allowed during untainted execution` 不會寫出插件名稱，可統計與點名錯誤落在同一毫秒的筆數，作為排查順序的線索。即使時間相同，也可能是不同事件。
3. **用對照驗證。** 只停用被點名的插件，`/reload` 後重做原本會報錯的活動。污染錯誤可能間歇發生，單次沒報錯只列為線索；重新啟用後能重現、停用後多次都沒有，才判定是它。紀錄通常看不出玩家當時在做什麼，先問報錯時段的活動，再確認對照時段有沒有重做。
4. **分開回報錯誤與 CPU。** 從遊戲外只量得到整個 `Wow` 行程。在同一地點、同樣活動下，比較停用前後各幾次取樣，再判斷 CPU 是否跟著下降。

**判讀動作條的 `SetCooldown`。** 按完整堆疊分組，從 `ActionButton_ApplyCooldown` 往回追到 `OnEvent`，用對應版本的[一般動作條](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_ActionBar/Shared/ActionButton.lua)和[手把動作條](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_GamepadActionBars/ActionBarButton.lua)核對事件。檢查可疑插件是否寫入暴雪按鈕、替換事件處理函式或掛接冷卻更新。區分讀取快捷鍵、操作自建 HUD 和改動暴雪按鈕。Lua 5.1 模擬可攔截寫入與冷卻呼叫，但無法重現客戶端的 taint 傳播。

**Questie 12.22.0 與 SealEchoTW 的排查案例。** 2026-12-25 在永恆 1.60.1.71619，`General.log` 約 4 分鐘內有 1,085 筆錯誤。49 筆在 `UNIT_AURA` 更新圖示時點名 Questie。1,036 筆未點名的 `SetCooldown` 中，909 筆經手把動作條的 `SPELL_UPDATE_COOLDOWN`，122 筆經一般冷卻或失控事件，5 筆經動作欄位變更。其中 459 筆與點名錯誤落在同一毫秒，無法據此把全部錯誤歸給 Questie。

當時安裝的 SealEchoTW 在懲戒模式只讀取暴雪按鈕的 `action` 與 `bindingAction`，施法按鈕由插件另建。堆疊和模擬都沒有顯示它直接觸發冷卻錯誤。同日同版 Questie 啟用的另一段約 34 分鐘也沒有錯誤。之後只停用 Questie 主體，三次載入共約 52 分鐘同樣沒有錯誤，但未確認玩家是否重做了報錯時的活動，所以仍未定案。整個 `Wow` 行程的取樣從約 2–2.5 核降到 0.8–1.4 核，地點、活動與視窗前景狀態都沒有固定，無法歸因於 Questie。觸發動作尚未確認。重現時可先開啟 Questie 除錯模式，讓內建的 `TaintWatch` 記錄污染線索。

## DungeonsForever 繁中修補與徽章自動換裝

**狀態（2027-01-01，DungeonsForever 2.3.14）：** 使用者的 fork 有兩條互不影響的分支。

- [`zhtw`](https://github.com/jakeuj/DungeonsForever/tree/zhtw) 是自用分支，遊戲裝的就是它：作者的 `master`，加上 8 筆繁中修補（到 `8940f31`）和 `tools/zhtw/` 的更新工具。更新、重裝、還原都用這個工具，見[日常更新、重裝與還原](#日常更新重裝與還原)。
- `zhtw-localization` 是 [PR #46](https://github.com/ayuanbro/DungeonsForever/pull/46)，內容是同樣的 8 筆修補，不含工具。

修補共 36 個檔案：主插件 33 個（新增 4 個），搜尋子插件 `DungeonsForeverSearch` 3 個。使用者已在遊戲內確認目前畫面正常，`/reload` 會載入新增的檔案。

PR 的前五筆提交對應階段 1 到 5，後三筆是階段 6。

| 階段 | 解決的問題 | 主要檔案 |
| --- | --- | --- |
| 1. 東瘟疫之地 | `AD_FIELD_ZONES` 只有簡體與英文地名，台服野外比對不到。補上 `["東瘟疫之地"] = true`，另用地圖 ID `1422`、`1423` 取客戶端的地名 | `Core/ZoneHint.lua` |
| 2. 設定視窗 | 顯示簡體，部分字變方框 | `Core/SettingsUI.lua`、`Locales/zhTW.lua` |
| 3. 待辦與副本追蹤 | 同上 | `Core` 的 `ZoneOrb.lua`、`ZoneHint.lua`、`RealTrack.lua` 等，`Locales/zhTW.lua` |
| 4. 主視窗與副本視窗 | 列表、詳情、掉落、任務、攻略與地圖有簡體，繁中搜尋與技能圖示對不上 | `Core` 的 `MainFrame.lua`、`DungeonUI.lua`、`MapUI.lua` 等，`Core/Data/zhTW/`（新增任務流程、任務 NPC、首領技能名三個檔案）、`Locales/zhTW.lua` |
| 5. 台服官方譯名 | 711 項地名、首領、技能、物品與任務等名稱改用官方譯名 | `Core/Data/zhTW/`（新增首領別名 `Data_BossAlias.lua`）、`Locales/zhTW.lua`，比對在 `BossKill.lua`、`MapUI.lua`、`RaidLockout.lua` 等 |
| 6. 截圖回報修正 | 人名間隔號變方框，搜尋列、搜尋結果與快捷欄團本名是簡體，攻略有 `&lt;`、誤譯與轉錯的字 | `Locales/zhCN.lua`（`ns.Dot`）、`Locales/zhTW.lua`、`Core/Data/zhTW/`、`Core/QuickBar.lua`，子插件的 `IntentSearch.lua`、`ModuleSearch.lua`、`TopSearch.lua` |

- **原因。** 許多簡體字寫死在程式裡，沒走語系表。PR 改成經過 `ns.TR` 查 `Locales/zhTW.lua`。台服字型缺這些字時才顯示方框。
- **間隔號。** 台服介面字型 `ARKai_T` 的 U+2027「‧」是空字形，會畫成方框，繁中文字一律用 U+00B7「·」。客戶端自己的名稱兩種混用，顯示前和比對前都先過 `ns.Dot`。`/target` 巨集和拍賣場搜尋要用客戶端原名，不能只給統一後的寫法。「‹ ›」和「❶」也缺字形。
- **官方名稱（階段 6）。** Ring of Law 是秩序競技場，Fineous Darkvire 是弗諾斯·達克維爾，三個團本是地深獸穴、海加爾山之巔、奧妮克希亞的巢穴。完整清單與依據見 `DungeonsForever-2.3.14-pr46` 的 `REPORT.md`。
- **簡中和英文資料也有 `&lt;`／`&gt;`。** 各 19 對，PR 沒有改，可在 PR 說明告訴作者。
- **不用啟用 `DF_CNLocale`。** 它供非中文客戶端強制切成簡體，解決不了台服的方框。
- **辨識改善（先前本機修補版的模擬結果）。** 首領擊殺名稱可比對 514／516 個（第五階段前 331），分區 40／42 個（原 23），攻略技能圖示 142／147 個。
- **仍有簡體或舊譯名的畫面。** 團本頁與團隊視窗、拾取過濾、背包清理視窗（`BagCleanupUI.lua`）、獨立的世界地圖標記、背包圖示上的物品縮寫（預設關閉，由 `DungeonsForeverGear` 繪製），搜尋頁任務詳情的種族與職業名，以及子插件自己的頁面（職業、專業最多）。裝備庫商人「皮克斯‧希吉克斯」仍有方框。看到時不代表修補失效。
- **名稱缺口。** 插件 ID 在各來源查無 63 個（例：比斯巨獸 `10193`），插件沒附 ID 161 個（例：溫德索爾元帥）。有同名官方 ID 的已改，其餘保留原名。完整清單見 `DungeonsForever-2.3.13-official-names-zhTW` 的 `REPORT.md`。
- **已回報作者。** [地名 #42](https://github.com/ayuanbro/DungeonsForever/issues/42)、[設定視窗簡體與方框 #43](https://github.com/ayuanbro/DungeonsForever/issues/43)。PR #46 合併時會一併關閉。2027-01-01 查詢時 PR 開啟中，三者都沒有回覆。

**沒有逐項回報的實測。** 使用者確認過整體畫面正常，換大版本或有人回報問題時依序看，第 1 項是階段 6：

1. 搜尋列提示是繁體，輸入「地圖待辦不見了」有解答。快捷欄推薦團本三個名稱是繁體，點了會開到正確頁面。黑石深淵攻略頁有「<皇家藥劑師學會>」「弗諾斯·達克維爾」「6個秩序競技場boss打法」，任務頁人名的間隔號沒有方框。
2. 設定視窗、待辦清單、副本追蹤卡、主視窗與攻略頁沒有方框、截字、漏字或 Lua 錯誤，尤其是帶數字、金額、時間的句子。設定裡寫「銀色黎明徽章提醒」，不是「外衣」。
3. 帶徽章進出東瘟疫之地，會換上並換回原飾品。
4. 進副本能辨識所在副本與分區，擊殺首領有記錄，舊紀錄還在。
5. 副本列表搜尋「厄運」「死亡礦坑」，再看厄運之槌、血色修道院的五個頁籤。
6. 設定視窗「原生介面增強」的背包頁：兩個下拉選單、「自訂縮寫」視窗的藥劑頁、分類按鈕與換頁都是繁體。

### 日常更新、重裝與還原

在 `H:\repos\DungeonsForever` 執行，資料夾固定停在 `zhtw`。遊戲可以開著，照結束時的提示 `/reload` 或重開。

```powershell
H:\repos\DungeonsForever\tools\zhtw\update.ps1
```

| 情況 | 參數 | 結果 |
| --- | --- | --- |
| 作者出新版 | 不加 | 抓更新、接上修補、檢查、備份、安裝、推到 fork 的 `zhtw`。已是最新就只說明 |
| 先看有沒有新版、會不會衝突 | `-Check` | 分支、資料夾、遊戲和 fork 都不變 |
| CurseForge 蓋掉繁中 | `-Reinstall` | 重裝目前的 `zhtw`。CurseForge 裝的版本較新時會換回舊版，想留新版就改跑不加參數的更新 |
| 新版有問題 | `-Restore` | 換回上一個備份，再執行一次會換回來。可接備份名稱指定 |
| 衝突或檢查沒過 | `-Resolve` | 留下工作樹，見下方 |

**衝突時。** 作者幾乎每天發版，又常改到同一批檔案，衝突是常態。此時分支、遊戲都還是舊版，可以慢慢處理。

1. 執行 `-Resolve`，它會印出工作樹位置和衝突的檔案。
2. 在工作樹裡解掉衝突標記後存檔。作者改了功能就以作者的程式為主，把 `ns.TR`／`ns.Dot` 和譯文補回去。新增或改動的名稱照[核對台服官方譯名](#核對台服官方譯名)處理，屬性名稱查客戶端的 `GlobalStrings`（例：Haste 是「加速」，Expertise 是「熟練」）。
3. 再執行 `-Resolve`，直到它列出「結果」，表示檢查通過、已安裝並推送。檢查沒過就直接在工作樹裡改，再執行一次。要放棄用 `-Abort`。

**更新後補翻譯。** 工具會列出作者新增、還沒有繁中的文字，不阻擋安裝。清單在 `%LOCALAPPDATA%\DungeonsForever-zhtw`：先處理 `visible.txt`（模擬畫面上真的看得到的），再看 `untranslated.txt`（靜態比對，含不會顯示的字串）。譯文改在 `zhtw` 上，提交後執行 `-Reinstall`，會重跑檢查再安裝、推送。fork 是公開的，提交信箱用 noreply，這個資料夾的本機設定已經改好；工具看到真實信箱會拒絕推送。

**PR 的後續。**

- PR 要改時在 `zhtw-localization` 上做，再把同樣的提交 cherry-pick 到 `zhtw`，`tools/zhtw/` 留在 `zhtw`。
- PR 合併後照常更新，已經收進去的修補會自動略過。作者若壓成一筆合併，會從第一筆就衝突，依工具 `README.md` 的做法採用作者的內容。之後更新本節狀態。

**背景。**

- 發佈包和 repo 不完全相同：`Bindings.xml`（快捷鍵）已從 repo 刪除，但發佈包一直附著，工具會保留它並核對快捷鍵名稱。換電腦或整個重裝時，先用 CurseForge 裝一次取得這個檔案，再執行 `-Reinstall`。
- 備份在 `%LOCALAPPDATA%\DungeonsForever-zhtw\backups`，留最近 5 份。`AddOns` 外更早的手動備份（`DungeonsForever-2.3.13*`、`DungeonsForever-2.3.14-*`）只適用名稱上的版本，工具不會動它們。作者 2.3.14 原檔在 `DungeonsForever-2.3.14-original`。
- `DungeonsForever-2.3.14-pr46` 的 `install.py` 是工具出現前的做法，只適用 2.3.14，留作查閱。`checks` 裡的首領名稱、間隔號與點擊檢查沒有收進工具，大改比對名稱的程式後可另外執行。
- 新增的檔案 `/reload` 就會載入，[只有刪除或改名已載入的 `.toc` 才要重開遊戲](https://warcraft.wiki.gg/wiki/TOC_format)，2027-01-01 已在這個客戶端確認前者。

### 核對台服官方譯名

修正插件譯名時用遊戲 ID 對照，不靠簡轉繁或字面翻譯。

1. **來源順序。** 先查本機台服客戶端快取（WDB 的生物、物件、任務），再查與安裝版本同組建的繁中客戶端資料表（可從 wago.tools 下載），最後依 ID 查 Wowhead 永恆繁中頁。其他插件的對照只當輔助，只有它有或寫法衝突時另外註記。
2. **核對 ID。** 插件附的 ID 可能指到別的東西，先比對英文名。同名技能有多個 ID 時，再核對所屬首領、說明與鄰近 ID。
3. **保留別名。** 名稱也用來比對副本、首領、分區和技能圖示，改名時讓官方名與舊名都認得。生物名和首領戰名不同時，畫面用生物名，兩者都能比對。
4. **驗證。** 比較改前改後的比對數、搜尋、舊存檔讀回，以及簡中和英文顯示有沒有變動。

### 銀色黎明徽章自動換裝

- **功能。** 在東、西瘟疫之地、斯坦索姆和通靈學院自動換上銀色黎明委任徽章（`12846`），或升級版黎明之印（`13209`）、黎明符文（`19812`），離開後換回原飾品。戰鬥中會等脫戰。銀色黎明聲望崇拜後不再換 `12846`，只換升級版。
- **開啟。** 預設關閉（存檔 `zoneHint.argentAuto = false`）。帶徽章到東瘟疫之地，左鍵點待辦圓球，在「銀色黎明委任徽章」列點「自動」，提示顯示「自動換裝：開」即可。棍子上的胡蘿蔔那列也有「自動」。
- **設定裡的「銀色黎明徽章提醒」** 是提醒與總開關。關掉會連自動換裝一起停用，打開則不會啟動自動換裝。
- **地名比對。** 「西瘟疫之地」繁簡同字，原本就能比對。副本另走 `CurInstSlugs` 的名稱比對，讀程式判斷應不受影響。
- **和 AutoCarrotForever 擇一。** 兩者會互搶飾品欄。它的徽章規則若觸發為 `always` 又沒限定地區，啟用後到哪都會戴著。改用 DungeonsForever 時，以 `/ac remove 12846` 移除該規則。AutoCarrotForever 4.0.25 保留徽章欄位的 `ARGENT_DAWN_ZONES` 也只列英文地名，讀程式推論在台服可能無效。

## CurseForge 專案介紹與圖庫

- 在作者後台的 **Description** 更新專案介紹時，依發佈 tag 查功能和指令，延續原有語言與排版。使用 **Source code** 編輯 HTML 時，依序點 **Apply** 和 **Save**，確認出現 `Changes saved successfully` 並核對新段落。
- 在 **Media → Add media** 加入使用者指定的截圖。若選檔工具回報錯誤，先刷新媒體清單核對檔名及標題，再決定是否重試。Seal Echo TW 曾在新版介面報錯後留下原檔名的重複項目。舊版專案頁的 **Image** 入口可在同一表單填標題、圖說和檔案，送出後在 **Images** 裡驗收。[CurseForge 的專案介紹與圖片說明](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project)
- 要在專案介紹下方呈現截圖，在 **Media** 開啟指定圖片，點 **Feature Media** 的星號，再點 **Apply**。重新載入後確認星號仍啟用。作者預覽可能在新專案審核期間隱藏圖庫，回報時以作者後台的精選狀態和實際頁面顯示分別驗收。[CurseForge 專案狀態](https://support.curseforge.com/support/solutions/articles/9000197905-project-statuses-101)
