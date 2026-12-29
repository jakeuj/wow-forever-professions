# Forever Leveling BiS 的 AH 60 級評分

「推薦購買」原版 v1.23.0 以實際等級算提升。這份本機修補讓同一角色的主、副天賦共用 60 級開關。換電腦要在該台安裝的插件上各套一次。Git 只同步[修補工具](../scripts/auction_score60.py)和[程式差異](../data/auction-score60-v1.23.0.patch)。

## Windows 套用

在已安裝 Forever Leveling BiS 的電腦，用 PowerShell 進入 `wow-forever-professions` 的 `main` 分支根目錄。需要 Git 和 Python 3.9 以上。若沒有 `py`，用 `python` 取代 `py -3`。macOS 用 `python3`。

```powershell
git pull --ff-only
$env:PYTHONIOENCODING = 'utf-8'
$tool = '.agents/skills/wow-forever/scripts/auction_score60.py'
py -3 $tool check
```

`check` 只讀取安裝檔。核對印出的遊戲位置，預設依這台電腦的 [local.md](local.example.md) 與常用安裝路徑尋找。有多個安裝時，每條指令都可加 `--root 'D:\Games\World of Warcraft'`，換成實際路徑。也可指定 `_forever_` 本身。

玩家要求套用時，若顯示「原版，可套用」或「已套用舊版修補」就執行下列指令。已套用則直接驗收。只問狀態時停在 `check`。舊版修補從需求 50 級找起，`apply` 會直接更新成 40 級，不必先還原。

```powershell
py -3 $tool apply
py -3 $tool check
```

主插件和 `ForeverLevelingBiS_Auction` 的版本都要是 `v1.23.0`。工具比對原版與修補版指紋，在暫存副本上套用差異並驗證結果，再備份及替換拍賣模組的 `Judge.lua`、`Locales.lua`、`Menus.lua`、`Tip.lua`。每次變更前的四個原檔放在家目錄 `.config/wow-forever/patches/` 的獨立子目錄。保留各檔原有換行和 UTF-8 BOM，不改主插件、版本、WTF 或角色存檔。重複套用不會再寫檔。

## 遊戲內驗收

1. 已在遊戲中就於安全時機輸入 `/reload`。開一次該角色的銀行，讓插件記住最新銀行裝備。
2. 打開「拍賣場」→「推薦購買」→ 左上角「角色」→「你」，勾選「以 60 級評分 · 身上 + 背包 + 銀行」。預設關閉，由遊戲按角色保存 `auctionScore60`。
3. 確認角色欄有「以 60 級評分」。切神聖、防護各看一次。按現有裝備與天賦套用 60 級權重，比較身上、背包和銀行含滿級裝的最佳組合。預設搜尋需求等級 40～60，涵蓋 42 級的[洞察法袍](https://www.wowhead.com/forever/tw/item=940)這類低需求的滿級好裝。過濾器改過的範圍只留到下次重新載入。藍字仍表示現在還不能穿。
4. 取消勾選，確認回到實際等級、原比較來源與這次遊戲原有的搜尋範圍。一般物品提示和分身評分維持原設定。拍賣列提示框另列 60 級提升。檔案檢查成功只證明磁碟已修補，遊戲內效果另行確認。

## 看清單截圖

- **每個部位只列分數最高的一件。** 便宜的次選不會出現，例如洞察法袍會蓋掉鐵羽胸甲。玩家問「該買哪些」時，依[整份掛單重掃](class-gear-stats.md#整份掛單重掃)找全部候選，再[比第二名](class-gear-stats.md#花大錢前先比第二名)與歷史低價。
- **「過濾器 (1)」。** 括號是改過的條件數，等級範圍、買價上限、品質、最低提升和護甲類型都會計入。按紅色 ✕ 恢復預設再判斷清單有沒有漏。

## 還原與更新

若只想用實際等級，取消勾選即可。玩家要求移除修改時執行 `py -3 $tool restore`，再用 `check` 確認為原版並重載介面。還原按差異反向處理，不需要另一台電腦的備份。

CurseForge 更新可能覆寫修改，先重跑 `check`。同版原檔可重套。若版本不符、部分已修改或指紋不符，工具會停止。先比對新版是否已有等效功能，以及其他本機修改。移植時沿用子模組的 `J.Shown` 評分副本、獨立等級範圍、實際穿戴等級提示與 `Rejudge` 重算流程，避免改全域 `ns.GetPlayer`。在新版副本驗證套用與還原後才更新差異和兩側指紋。同一插件版本只改修補內容時，把上一版的指紋和差異寫進工具的 `EARLIER` 與 `EARLIER_EDITS`，已套用的電腦才能直接更新或還原。勿將舊版整包覆蓋新版，也不要提交插件本體、個人存檔或備份。
