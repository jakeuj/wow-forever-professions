# CurseForge CLI 與作者 API

查證日期為 2026-12-06（台灣時間）。SealEchoTW 可以用 Git tag 發佈新版，也可用作者 API 修改已上傳檔案的更新紀錄、遊戲版本和發佈類型。專案介紹已有 Minecraft 的免瀏覽器寫入案例，WoW Forever 的相容性待驗證。

## 憑證與可更新欄位

- **Core API key** 給第三方工具查詢 CurseForge 目錄。向 Overwolf 申請後，以 `x-api-key` 呼叫 `https://api.curseforge.com/v1`，可查插件、專案介紹、檔案和 changelog。 [申請方式](https://support.curseforge.com/support/solutions/articles/9000208346-about-the-curseforge-api-and-how-to-apply-for-a-key) · [Core API 文件](https://docs.curseforge.com/rest-api/)
- **作者 API token** 在 CurseForge 帳號的 API Tokens 頁建立，以 `X-Api-Token` 呼叫作者端點。`upload-file` 用 `multipart/form-data` 傳送 `metadata` JSON 和 `file`。`update-file` 只傳 `metadata`，其中須有 `fileID` 及至少一個要更新的欄位。可修改 `displayName`、`changelog`、`changelogType`、`gameVersions` 或 `gameVersionNames`、`releaseType` 和 `relations`。 [作者 API Tokens](https://www.curseforge.com/account/api-tokens) · [Upload API 文件](https://support.curseforge.com/support/solutions/articles/9000197321-curseforge-upload-api)
- **專案摘要、連結、圖示與圖庫精選**沿用作者後台流程，目前沒有查到可驗證的 WoW 作者 API。CurseForge Ideas 仍將專案介紹與其他欄位的 API 列為待考慮。 [專案介紹與圖庫](addon-maintenance.md#curseforge-專案介紹與圖庫) · [官方專案設定說明](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project) · [API 功能提案](https://curseforge-ideas.overwolf.com/ideas/CF-I-6366)

## SealEchoTW 發佈與補正

SealEchoTW 在獨立 repo 維護，CurseForge Project ID 為 `1853616`。更新 `.toc` 版本並推送同版本 tag 即可觸發原生打包。已有 ZIP 時可用 `curl.exe` 或 PowerShell 呼叫 `upload-file`。需要跨平台發佈時，BigWigs Packager 自 v2.6.0 支援 WoW Forever。網路上同名的 `CurseForge-CLI` 是已封存的 Minecraft 模組包管理器。 [SealEchoTW 發佈流程](https://github.com/jakeuj/SealEchoTW/blob/1.0.8/README.md#發布新版本) · [原生自動打包](https://support.curseforge.com/support/solutions/articles/9000197281-automatic-packaging) · [BigWigs v2.6.0](https://github.com/BigWigsMods/packager/releases/tag/v2.6.0) · [CurseForge-CLI](https://github.com/North-West-Wind/CurseForge-CLI)

在 PowerShell 7 補正已上傳檔案的 changelog 時，先從 CurseForge Files 核對檔案 ID，或用 Core API 查詢，再從本機環境讀取作者 token。以下範例會修改你指定的檔案，只更新 changelog。成功時回傳的 `id` 應等於指定檔案 ID。 [Upload API 文件](https://support.curseforge.com/support/solutions/articles/9000197321-curseforge-upload-api) · [Core API 檔案查詢](https://docs.curseforge.com/rest-api/#get-mod-files)

```powershell
$cfFileId = [long](Read-Host '要補正的 CurseForge 檔案 ID')
if ($cfFileId -le 0 -or -not $env:CF_API_TOKEN) {
    throw '請提供有效的檔案 ID，並在環境變數 CF_API_TOKEN 設定作者 token。'
}

$cfMetadata = @{
    fileID = $cfFileId
    changelog = Get-Content -LiteralPath './CHANGELOG.md' -Raw -Encoding utf8 -ErrorAction Stop
    changelogType = 'markdown'
} | ConvertTo-Json -Compress

Invoke-RestMethod -Method Post `
    -Uri 'https://wow.curseforge.com/api/projects/1853616/update-file' `
    -Headers @{ 'X-Api-Token' = $env:CF_API_TOKEN } `
    -Form @{ metadata = $cfMetadata }
```

若要補正相容版本，可先從 WoW 的 `/api/game/versions` 取得 Forever 版本的 CurseForge ID，再用 `gameVersions` 傳入完整的目標相容版本清單。確認回傳檔案 ID 後，從 Files 或 Core API 讀回結果。 [Game Versions 與檔案管理 API](https://support.curseforge.com/support/solutions/articles/9000197321-curseforge-upload-api)

## 專案介紹同步的驗證方式

`mc-readme-sync` 在 Minecraft 用作者 token 呼叫 `POST /api/projects/{projectId}/update-project`。它以 multipart 的 `metadata` 欄位傳送含 `description` 與 `descriptionType: markdown` 的 JSON。公開的 GitHub Actions 執行紀錄顯示成功，同一專案的公開頁也可核對介紹正文。官方 Upload API 文件沒有列出 `update-project`。 [請求實作](https://github.com/btwonion/mc-readme-sync/commit/3f6e04ee7175870566e988d0e728ab7e29011937) · [成功紀錄](https://github.com/btwonion/mc-readme-sync/actions/runs/34520295906) · [公開介紹](https://www.curseforge.com/minecraft/mc-mods/magnetic-telekinesis#description)

1. 先確認有可寫入的 WoW 測試專案，記下其 Project ID 並保留原始介紹。用該專案的作者 token 只傳一份便於辨識的暫用 Markdown，測試 WoW 專案站 `https://wow.curseforge.com` 上的同名端點。
2. 收到成功回應後，透過 Core API 讀回介紹或核對專案頁，確認繁體中文、標題、清單和連結正確，再復原原始介紹。若端點拒絕更新，記下 HTTP 狀態與錯誤訊息，維持作者後台編輯方式。
3. WoW 實測通過後，在 SealEchoTW repo 接手動觸發的 GitHub Actions。以指定 Git ref 的 Markdown 為輸入，作者 token 存 GitHub Actions Secret，寫入後讀回介紹核對。既有 Git tag 的打包流程可獨立執行。

本次在作者後台只找到 Seal Echo TW，沒有獨立的 WoW 測試專案。WoW 介紹同步待取得測試專案後實測，通過再接 GitHub Actions。
