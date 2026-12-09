# CurseForge CLI 與作者 API

要找命令列打包器時，BigWigs Packager 自 v2.6.0 支援 WoW Forever。名為 CurseForge-CLI 的封存專案用於 Minecraft 模組包。 [BigWigs Packager v2.6.0](https://github.com/BigWigsMods/packager/releases/tag/v2.6.0) · [CurseForge-CLI](https://github.com/North-West-Wind/CurseForge-CLI)

## 憑證與可更新欄位

查目錄與檔案、上傳 ZIP 或補正已上傳檔案時，載入全域 `curseforge-publish` 的作者 API 參考，內含 PowerShell 範例。專案摘要、連結、圖示與圖庫精選使用作者後台。 [作者 API](https://support.curseforge.com/support/solutions/articles/9000197321-curseforge-upload-api) · [專案介紹與圖庫](addon-maintenance.md#curseforge-專案介紹與圖庫) · [專案設定](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project) · [API 功能提案](https://curseforge-ideas.overwolf.com/ideas/CF-I-6366)

## SealEchoTW 發佈與補正

從 [SealEchoTW 發佈說明](https://github.com/jakeuj/SealEchoTW/blob/main/README.md#發布新版本) 確認專案 ID、tag 與發佈紀錄。要補正檔案時，依全域 `curseforge-publish` 核對目標檔案 ID 後操作。

## 專案介紹同步的驗證方式

`mc-readme-sync` 在 Minecraft 用作者 token 呼叫 `POST /api/projects/{projectId}/update-project`。它以 multipart 的 `metadata` 欄位傳送含 `description` 與 `descriptionType: markdown` 的 JSON。公開的 GitHub Actions 執行紀錄顯示成功，同一專案的公開頁也可核對介紹正文。官方 Upload API 文件沒有列出 `update-project`。 [請求實作](https://github.com/btwonion/mc-readme-sync/commit/3f6e04ee7175870566e988d0e728ab7e29011937) · [成功紀錄](https://github.com/btwonion/mc-readme-sync/actions/runs/34520295906) · [公開介紹](https://www.curseforge.com/minecraft/mc-mods/magnetic-telekinesis#description)

1. 先確認有可寫入的 WoW 測試專案，記下其 Project ID 並保留原始介紹。用該專案的作者 token 只傳一份便於辨識的暫用 Markdown，測試 WoW 專案站 `https://wow.curseforge.com` 上的同名端點。
2. 收到成功回應後，透過 Core API 讀回介紹或核對專案頁，確認繁體中文、標題、清單和連結正確，再復原原始介紹。若端點拒絕更新，記下 HTTP 狀態與錯誤訊息，維持作者後台編輯方式。
3. WoW 實測通過後，在 SealEchoTW repo 接手動觸發的 GitHub Actions。以指定 Git ref 的 Markdown 為輸入，作者 token 存 GitHub Actions Secret，寫入後讀回介紹核對。既有 Git tag 的打包流程可獨立執行。

本次在作者後台只找到 Seal Echo TW，沒有獨立的 WoW 測試專案。WoW 介紹同步待取得測試專案後實測，通過再接 GitHub Actions。
