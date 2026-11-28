# 插件開發

寫或改永恆插件時，以**永恆客戶端自帶的 API 文件**為準。網路文件多以 Retail 為主，只能當線索；函式、事件或欄位是否存在，用遊戲內文件或實際執行結果確認。盤點、安裝已發佈的插件與排 Lua 錯誤見[插件維護](addon-maintenance.md)。

## 套件結構

- 位置：`_forever_/Interface/AddOns/<插件目錄>/<插件目錄>.toc`，目錄名與 `.toc` 檔名一致。
- 永恆的介面版本是 **`16001`**。已發佈的永恆插件都宣告這個值，同時支援 Retail 的寫成 `## Interface: 16001, 120100`。宣告值只決定「過期插件」提示，API 相容性要另外驗證。
- `.toc` 常用欄位：`## Title`、`## Version`、`## SavedVariables`（帳號層）、`## SavedVariablesPerCharacter`（角色層）、`## OptionalDeps`／`## Dependencies`、`## Category`。其餘行依序列出要載入的 `.lua`／`.xml`。
- 程式是事件驅動：`CreateFrame` 建框架，`RegisterEvent` 註冊事件，在 `OnEvent` 裡處理。SavedVariables 在 `/reload` 或登出時才寫入磁碟。
- 選目標、施法這類受保護動作交給 `SecureActionButtonTemplate` 按鈕或巨集，由玩家點擊觸發；插件程式負責顯示資訊與準備按鈕屬性。

## 查 API

1. **遊戲內 `/api`**：暴雪內建的 `Blizzard_APIDocumentation`，在聊天框列出系統、函式、事件與結構，內容來自當前客戶端。
2. **[APIInterface](https://www.curseforge.com/wow/addons/apiinterface)**（LanceDH，[原始碼](https://github.com/LanceDH/APIInterface)）：同一份官方文件的搜尋視窗。`/apii [關鍵字]` 開啟，`/apii reset` 重設視窗，`/apii limit <數量>` 調整搜尋結果上限。12.1.02 起 CurseForge 標了 Forever flavor，`.toc` 列 `16001, 120100`，沒有必要相依；開窗時呼叫 `APIDocumentation_LoadUI()` 載入暴雪文件，所以只涵蓋客戶端有附文件的 API，舊式全域函式可能查不到。
3. **編輯器**：VS Code 的 Ketho「WoW API」擴充提供 LuaLS 自動完成與型別註解，以 Retail 為主。
4. **線上**：[warcraft.wiki.gg](https://warcraft.wiki.gg/) 查函式說明，[Townlong-Yak FrameXML](https://www.townlong-yak.com/framexml/) 讀暴雪介面原始碼。舊 WoWWiki 存檔站與 [wotlkdoc 的插件開發頁](https://wotlkdoc.readthedocs.io/en/0.0.2/03-%E5%B7%AB%E5%A6%96%E7%8E%8B%E4%B9%8B%E6%80%92%E6%94%BB%E7%95%A5-WOTLK-Guide/66-%E6%8F%92%E4%BB%B6%E5%BC%80%E5%8F%91-Addon-Development/) 內容過時，後者只有事件驅動概念與兩個 WoWWiki 連結。
5. **讀現成插件**：已裝的永恆插件原始碼是最直接的範例，例如 `Auctionator`、`DungeonsForever` 的拍賣與專業視窗呼叫。

## 測試循環

改檔後 `/reload`。開發期間開 `/console scriptErrors 1` 或用 BugSack＋BugGrabber 收錯誤。`/dump <表達式>` 印值，`/fstack` 看滑鼠下的框架，`/etrace` 看即時事件。回報時區分「讀原始碼推得」與「遊戲內跑過」。

## 驗證狀態

2026-11-28 站主的 Windows 客戶端已裝 APIInterface 12.1.02，檔案內容如上；還沒進遊戲開過，所以永恆是否附 `Blizzard_APIDocumentation`、`/api` 能否使用尚未驗證。`/fstack`、`/etrace` 來自 `Blizzard_DebugTools`，在永恆的可用性同樣待驗證。驗證後更新本節。
