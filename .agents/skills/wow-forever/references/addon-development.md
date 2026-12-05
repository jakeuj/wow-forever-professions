# 插件開發

寫或改永恆插件時，以**永恆客戶端自帶的 API 文件**為準。網路文件多以 Retail 為主，只能當線索；函式、事件或欄位是否存在，用遊戲內文件或實際執行結果確認。盤點、安裝已發佈的插件與排 Lua 錯誤見[插件維護](addon-maintenance.md)。

## 套件結構

- 位置：`_forever_/Interface/AddOns/<插件目錄>/<插件目錄>.toc`，目錄名與 `.toc` 檔名一致。
- 永恆的介面版本是 **`16001`**。已發佈的永恆插件都宣告這個值，同時支援 Retail 的寫成 `## Interface: 16001, 120100`。宣告值只決定「過期插件」提示，API 相容性要另外驗證。
- `.toc` 常用欄位：`## Title`、`## Version`、`## SavedVariables`（帳號層）、`## SavedVariablesPerCharacter`（角色層）、`## OptionalDeps`／`## Dependencies`、`## Category`。其餘行依序列出要載入的 `.lua`／`.xml`。
- 程式是事件驅動：`CreateFrame` 建框架，`RegisterEvent` 註冊事件，在 `OnEvent` 裡處理。SavedVariables 在 `/reload` 或登出時才寫入磁碟。
- 選目標、施法這類受保護動作交給 `SecureActionButtonTemplate` 按鈕或巨集，由玩家點擊觸發；插件程式負責顯示資訊與準備按鈕屬性。
- SealEchoTW 的程式碼、測試和發佈 tag 在獨立的 [SealEchoTW repo](https://github.com/jakeuj/SealEchoTW)。本 repo 維護共用技能。

## 查 API

1. **遊戲內 `/api`**：暴雪內建的 `Blizzard_APIDocumentation`，在聊天框列出系統、函式、事件與結構，內容來自當前客戶端。
2. **[APIInterface](https://www.curseforge.com/wow/addons/apiinterface)**（LanceDH，[原始碼](https://github.com/LanceDH/APIInterface)）：同一份官方文件的搜尋視窗。`/apii [關鍵字]` 開啟，`/apii reset` 重設視窗，`/apii limit <數量>` 調整搜尋結果上限。12.1.02 起 CurseForge 標了 Forever flavor，`.toc` 列 `16001, 120100`，沒有必要相依；開窗時呼叫 `APIDocumentation_LoadUI()` 載入暴雪文件，所以只涵蓋客戶端有附文件的 API，舊式全域函式可能查不到。
3. **編輯器**：VS Code 的 Ketho「WoW API」擴充提供 LuaLS 自動完成與型別註解，以 Retail 為主。
4. **線上**：[warcraft.wiki.gg](https://warcraft.wiki.gg/) 查函式說明，[Townlong-Yak FrameXML](https://www.townlong-yak.com/framexml/) 讀暴雪介面原始碼。舊 WoWWiki 存檔站與 [wotlkdoc 的插件開發頁](https://wotlkdoc.readthedocs.io/en/0.0.2/03-%E5%B7%AB%E5%A6%96%E7%8E%8B%E4%B9%8B%E6%80%92%E6%94%BB%E7%95%A5-WOTLK-Guide/66-%E6%8F%92%E4%BB%B6%E5%BC%80%E5%8F%91-Addon-Development/) 內容過時，後者只有事件驅動概念與兩個 WoWWiki 連結。
5. **讀現成插件**：已裝的永恆插件原始碼是最直接的範例，例如 `Auctionator`、`DungeonsForever` 的拍賣與專業視窗呼叫。

## 戰鬥 HUD 與設定介面

- 戰鬥中的增益層數、剩餘時間和門檻提示可交給 `AuraContainer` 搭配 `CustomAuraContainerTemplate`。離戰時用法術 ID 建好篩選和顯示元件。用 `SetApplicationCount` 顯示回音層數，`SetDurationText` 顯示生效增益的實際倒數，`SetApplicationBar` 處理層數門檻的高亮。不同增益的倒數和層數各用自己的顯示區域。[永恆的增益元件原始碼](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_AuraContainer/Blizzard_CustomAuraButton.lua)
- 同一圖示對應多種提示時，用形狀或文字區分原因。SealEchoTW 的補印是命令圖示上方的「補命令」小牌，正義回音達標則用玩家選好的高亮。回歸測試核對兩者擇一顯示，並涵蓋跨戰鬥仍有效的增益。[SealEchoTW 1.0.7](https://github.com/jakeuj/SealEchoTW/tree/1.0.7)
- 有下拉選單、輸入框和預覽時，可用 `Settings.RegisterCanvasLayoutCategory` 與 `Settings.RegisterAddOnCategory` 把頁面放進「選項 → 插件」。設定頁和聊天指令共用設定寫入函式，並沿用角色存檔。HUD 鍵位文字是顯示設定，實際綁鍵由遊戲管理。重用圖示元件做頁內預覽時，`CreateFrame` 的父框架和 `SetPoint` 的相對框架都用預覽容器，驗收時確認圖示在設定頁內。[永恆設定 API](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_Settings_Shared/Blizzard_Settings.lua) · [原生下拉選單](https://github.com/Gethe/wow-ui-source/blob/forever/Interface/AddOns/Blizzard_Menu/11_0_0_MenuImplementationGuide.lua)
- 小地圖做設定入口時，左鍵開設定，右鍵可用 `MenuUtil.CreateContextMenu` 加入單選項目，標示目前選擇並沿用設定頁的寫入函式。拖曳時依小地圖的 `GetEffectiveScale()` 換算游標座標，放手後儲存相對角度並略過該次點擊。SealEchoTW 依角色儲存圖示位置與顯示狀態，隱藏後可用 `/sealecho settings` 找回顯示開關。[SealEchoTW 小地圖實作](https://github.com/jakeuj/SealEchoTW/blob/1.0.8/Minimap.lua)

## 職業與天賦啟停

- 只給特定職業使用的插件，先在 `.toc` 第一個 Lua 入口用 `UnitClass("player")` 取得固定職業代號，再由後續模組共用判定。其他職業讀取入口後立即退出，跳過畫面、斜線指令與監聽。SealEchoTW 把聖騎士設定頁和戰鬥功能分開，未點天賦仍可由 `/sealecho settings` 查看停用原因並調整角色偏好。[SealEchoTW 1.0.9 入口](https://github.com/jakeuj/SealEchoTW/blob/1.0.9/SealEchoTW.lua)
- 用 `C_ClassTalents.GetActiveConfigID()` 取得目前配置，必要時透過 `C_SpecializationInfo.GetCombatConfigIDForSpecGroup` 取得。以 `C_Traits` 的法術 ID 與 `currentRank` 判定天賦，並依配置快取節點。SealEchoTW 查「解印之怒」`1310735`。資料暫缺或配置含未套用變更時，同一配置沿用最後一次確認的結果，新配置等資料可讀才啟用。客戶端缺少天賦樹 API 時可退回原有的已學法術檢查。[天賦判定實作](https://github.com/jakeuj/SealEchoTW/blob/1.0.9/Talent.lua)
- 把登入和天賦變更的監聽留在外層，確認天賦後才建立戰鬥 HUD、小地圖入口，並監聽施法、增益和快捷列事件。停用時移除這些監聽、關閉原生增益元件並清掉戰鬥暫存。用每次啟停的序號讓先前排程的回呼略過過期工作，重新啟用時重用元件和角色設定。戰鬥鎖定期間收到變更時等離戰同步。驗收涵蓋其他職業、天賦資料未就緒、未套用與已套用的變更、反覆切換，以及停用後已排程的快捷列掃描。

## 測試循環

改檔後 `/reload`。開發期間開 `/console scriptErrors 1` 或用 BugSack＋BugGrabber 收錯誤。`/dump <表達式>` 印值，`/fstack` 看滑鼠下的框架，`/etrace` 看即時事件。回報時區分「讀原始碼推得」與「遊戲內跑過」。

本機測試版加入 Lua 模組時，核對工作樹和安裝目錄的 `.toc` 載入順序及對應檔案，依[插件維護](addon-maintenance.md#安裝與更新)備份並確認替換內容。SealEchoTW 從插件 repo 根目錄執行 `lua tests/combat.test.lua` 測戰鬥提示、設定同步及舊存檔的圖示預設值。用 `lua tests/combat.test.lua SealEchoTW.lua saved-minimap` 另測讀回已儲存的位置與隱藏狀態。第一個參數也可指向安裝目錄的 `SealEchoTW.lua`，測試會從同目錄載入模組。頁內預覽、圖示位置及實際增益變化再到客戶端確認。

## CurseForge 依標籤自動打包

使用 CurseForge 原生 packager 時，先核對公開的 GitHub repo、CurseForge Project ID、插件目錄與 `.toc` 名稱。永恆 `## Interface: 16001` 實測會自動標為 **Forever 1.60.1**。

1. 在 repo 根目錄加 `.pkgmeta`。`package-as` 使用與 `.toc` 同名的插件目錄，`ignore` 排除測試等開發檔。只需單一安裝包時可用 `enable-nolib-creation: no`。ZIP 解壓後應為 `<插件名>/<插件名>.toc`。[`.pkgmeta` 格式](https://support.curseforge.com/support/solutions/articles/9000197952-preparing-the-packagemeta-file)
2. 到 CurseForge Authors 的專案 **Source** 選 GitHub，填公開 repo 網址。**Automatic Packaging** 選只打包新推送的標籤（`package any new tagged commits`），儲存後重新載入確認。
3. 在 [My API Tokens](https://www.curseforge.com/account/api-tokens) 建立有用途名稱的 CurseForge 帳號 Token。GitHub repo 的 webhook 訂閱 **push**，使用預設表單內容格式並保留 TLS 驗證。Payload URL 依官方格式填 `https://www.curseforge.com/api/projects/{projectID}/package?token={token}`。可用 GitHub 設定頁或 `gh api` 設定 webhook，憑證值留在 webhook 設定，查投遞時只輸出需要的欄位。[CurseForge 自動打包](https://support.curseforge.com/support/solutions/articles/9000197281) · [GitHub webhook API](https://docs.github.com/en/rest/repos/webhooks)
4. 正式發佈時先推送 `.toc` 版本與程式碼，再推指向該 commit 的同版本 tag，例如 `1.0.3`。tag 含 `alpha` 或 `beta` 時，CurseForge 會分別建立 Alpha 或 Beta 檔。端到端驗證可用獨立的 Alpha tag，這會實際送出測試檔。[tag 的發佈類型](https://support.curseforge.com/support/solutions/articles/9000197281)

**發佈驗收。** 在 GitHub webhook 投遞紀錄核對 `event=push`、`ref=refs/tags/<版本>` 與 HTTP 結果。接著在 CurseForge Authors 的 **Builds** 查該 commit 是否 `Completed`，並在 **Files** 核對 ZIP、發佈類型、Forever 版本和審核狀態。Builds 完成但看不到檔案時，查看打包日誌和 Files 的類型／狀態篩選。檔案仍為 `Processing` 時，刷新清單確認後續狀態。以 `Under Review` 確認送審，以公開下載頁是否列出該檔確認上架。

若已在 Files 取得檔案 ID 和可下載的 ZIP，可直接比對 tag 並用原檔案 ID 追蹤。狀態持續為 `Processing` 時，可從新舊作者檔案清單交叉確認，分別回報打包結果與查詢當下的檔案狀態。[CurseForge 檔案狀態](https://support.curseforge.com/support/solutions/articles/9000197905-project-statuses-101)

改了 `.toc` 或新增載入模組時，下載可取得的 ZIP，核對插件目錄、版本、介面和載入順序，再將套件檔案比對 Git tag。文字檔可統一換行後比對，二進位檔直接比對原始內容。CurseForge 可能另外產生 `CHANGES.txt`。

2026-12-06，SealEchoTW 用 `1.0.2-alpha.packaging.1` 驗證。GitHub tag 投遞回傳 HTTP 200，CurseForge 建立 Forever 1.60.1 的 Alpha ZIP，當時為 `Under Review`。[打包紀錄](https://authors-old.curseforge.com/dashboard/builds/396484) · [檔案紀錄](https://authors.curseforge.com/#/projects/1853616/files/10064008)

同日，`1.0.8` 以同一流程產出 Forever 1.60.1 的 Release ZIP。已比對 tag，確認 ZIP 含 `Minimap.lua`，並在主程式之前載入。檔案從 `Processing` 轉為 `Under Review`。[打包紀錄](https://authors-old.curseforge.com/dashboard/builds/396673) · [檔案紀錄](https://authors.curseforge.com/#/projects/1853616/files/10069333)

`1.0.9` 的 Release ZIP 已比對 tag，確認由主程式先判斷職業，再載入 `Talent.lua`、`Settings.lua`、`Minimap.lua`。驗收當時打包為 `Completed`，Files 仍為 `Processing`。[打包紀錄](https://authors-old.curseforge.com/dashboard/builds/396682) · [檔案紀錄](https://authors.curseforge.com/#/projects/1853616/files/10069977)

## 驗證狀態

2026-11-28 站主的 Windows 客戶端已裝 APIInterface 12.1.02，檔案內容如上；還沒進遊戲開過，所以永恆是否附 `Blizzard_APIDocumentation`、`/api` 能否使用尚未驗證。`/fstack`、`/etrace` 來自 `Blizzard_DebugTools`，在永恆的可用性同樣待驗證。驗證後更新本節。
