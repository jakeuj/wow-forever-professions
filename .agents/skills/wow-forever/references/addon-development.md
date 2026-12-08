# 插件開發

寫或改永恆插件時，以**永恆客戶端自帶的 API 文件**為準。網路文件多以 Retail 為主，只能當線索；函式、事件或欄位是否存在，用遊戲內文件或實際執行結果確認。盤點、安裝已發佈的插件與排 Lua 錯誤見[插件維護](addon-maintenance.md)。

## 套件結構

- 位置：`_forever_/Interface/AddOns/<插件目錄>/<插件目錄>.toc`，目錄名與 `.toc` 檔名一致。
- 永恆的介面版本是 **`16001`**。已發佈的永恆插件都宣告這個值，同時支援 Retail 的寫成 `## Interface: 16001, 120100`。宣告值只決定「過期插件」提示，API 相容性要另外驗證。
- `.toc` 常用欄位：`## Title`、`## Version`、`## SavedVariables`（帳號層）、`## SavedVariablesPerCharacter`（角色層）、`## OptionalDeps`／`## Dependencies`、`## Category`。其餘行依序列出要載入的 `.lua`／`.xml`。
- 程式是事件驅動：`CreateFrame` 建框架，`RegisterEvent` 註冊事件，在 `OnEvent` 裡處理。寫檔時機見[插件存檔與匯出](#插件存檔與匯出)。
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

## 插件存檔與匯出

**要讀目前這次遊戲的 `SavedVariables`**，掃描或收集完成後，讓玩家 `/reload`、登出到角色選單或正常退出遊戲，再核對檔案修改時間及內容。Mac 上的檔案監看器只能在客戶端寫檔後讀到資料。FMI 0.8.78 的掃描存在帳號層 `SavedVariables/FMI.lua` 的 `FMIDB`。 [FMI 存檔說明](https://fmi.therollermethod.com/contribute) · [FMI 0.8.78 發佈包](https://edge.forgecdn.net/files/10004/541/FMI-0.8.78.zip) · [現有 Mac 同步流程](owner-sync.md#推送)

**留在遊戲內時，按資料來源選出口。**

- **僅存在插件記憶體的掃描、背包或配方**可由插件序列化到多行 `EditBox`，讓玩家手動複製，由 Mac 本機程式存檔。FMI 0.8.78 未提供這類掃描匯出視窗。永恆的 `CopyToClipboard` 標為 `HasRestrictions`，設計匯出時採用玩家複製的流程。 [SimulationCraft 匯出範例](https://github.com/simulationcraft/simc-addon/blob/master/core.lua) · [永恆剪貼簿 API 文件](https://github.com/reckhou/WoWBlzCode/blob/main/Forever/BlizzardInterfaceCode/Interface/AddOns/Blizzard_APIDocumentationGenerated/OsDocumentation.lua)
- **台服公開拍賣掛價**可從 Mac 直接讀 [Battle.net 官方掛單與快照](auction-market.md#現價用哪個來源)。
- **戰鬥事件**可用 `/combatlog` 在遊玩中寫出客戶端戰鬥日誌。 [永恆內建指令原始碼](https://github.com/reckhou/WoWBlzCode/blob/main/Forever/BlizzardInterfaceCode/Interface/AddOns/Blizzard_ChatFrameBase/Shared/SlashCommands.lua#L856-L865)

**`C_AddOns.SaveAddOns()` 的驗證範圍。** 2026-12-04 核對永恆 1.60.1.71139 的 UI 原始碼，插件清單會用它儲存啟用設定。附帶的 API 文件未說明會寫出 `SavedVariables`，也尚未在遊戲中驗證。若要驗證當前版本，先更改測試插件一個可辨識的存檔值，在不重載、不登出的情況下呼叫並核對檔案內容，再用正常登出做對照。 [插件清單原始碼](https://github.com/reckhou/WoWBlzCode/blob/main/Forever/BlizzardInterfaceCode/Interface/AddOns/Blizzard_AddOnList/AddonList.lua#L674-L685) · [永恆 AddOns API 文件](https://github.com/reckhou/WoWBlzCode/blob/main/Forever/BlizzardInterfaceCode/Interface/AddOns/Blizzard_APIDocumentationGenerated/AddOnsDocumentation.lua)

## 台服拍賣買點插件

此專案的方向是獨立繁中插件。在拍賣場開著時取得全場價階，掃完就在遊戲內顯示歷史低價、指定價與分解利潤。FMI 只供參考冷卻管理與分批讀取掛單的做法。台服測試遇到 FMI 的伺服器識別問題，見 [FMI 掃描卡在市場識別](addon-feature-guide.md#fmi-掃描卡在市場識別)。

**原始碼與安裝。** 2026-12-07 起 ForeverAH 在本 repo 的 `addons/ForeverAH/` 開發，測試是 `scripts/forever-ah.test.lua`。改版先更新 `.toc` 版本，再照 [README](../../../../README.md#永恆拍賣買點插件) 執行 `node scripts/forever-ah.mjs install` 裝到客戶端，遊戲內 `/reload` 後生效。`local.md` 記的私人 repo 停在 12/04 的 0.1.1 交接版。

- **遊戲內掃描。** 使用無限副本手冊已在台服驗證的 `C_AuctionHouse.ReplicateItems`，收到 `REPLICATE_ITEM_LIST_UPDATE` 後逐筆把整疊一口價換成單價，按物品與價位加總件數，保留可辨識的隨機詞綴。裝備在客戶端快取前讀不到連結，0.1.2 起先請客戶端載入物品資料，掃完再補讀連結，最多多等 10 秒。仍讀不到的件數照算進價階，記在 `unknown[物品 ID]`。用客戶端區域、PvP 規則、角色陣營與已核對的拍賣場位置確認台服 PvP 部落市場。只用同市場的完整掃描更新快照。Auctionator 的最低價與總件數不足以還原價階。 [台服掃描紀錄](profession-addon-workflow.md#取得完整行情) · [各來源的價階](auction-market.md#拍賣小幫手的價階與功能回報)
- **遊戲外建立歷史基準，遊戲內重算。** 從既有台服 PvP 部落 113 號歷史行情產生 Lua 資料檔，附市場與觀測時間，帶入近七天價格基準、指定價、分解掉落表與現有估價規則。登入或 `/reload` 載入歷史資料，每輪掃描完成就以當輪價階重算，並顯示掃描和歷史來源的時間。需要在 Discord 或 Codex 查看新一輪時，可沿用存檔同步。 [台服拍賣歷史](auction-market.md#官方拍賣-api-每小時資料) · [分解估價](auction-market.md#分解採購) · [Mac 同步](owner-sync.md#推送)
- **驗證順序。** 先在奧格瑪驗證一鍵全場掃描，核對同一輪的材料、綠裝與隨機詞綴裝價階。以同一份價階和歷史基準比對遊戲內排行與現有腳本。再維持拍賣場開啟，觀察自動掃描完成。Lua 模擬掃描及估價比對已通過，私人 Discord 驗收待完成。 [安裝與驗證](../../../../README.md#永恆拍賣買點插件)

### 自動掃描驗收與排錯

- **驗收看遊戲內面板。** 開著奧格瑪拍賣場並確認「自動掃描：開」。倒數刷新只表示請求已送出。要判定完成，等「掃描完成」顯示掛單筆數，並核對「遊戲掃描」時間是否前進。面板會即時更新，`/reload` 或正常登出才會把快照寫入磁碟。
- **判讀落盤紀錄。** `SavedVariables/ForeverAH.lua` 的 `ForeverAHDB.scan` 是最後一份完整快照，`nextAt` 是共用冷卻到期時間。0.1.1 起的 `scanLog` 保留最近 12 次請求，`source` 記手動、自動或其他插件，`responseAt` 記收到全場掛單事件的時間。`outcome=complete` 表示成功，`no-event` 表示逾時前未觀察到事件，`no-data` 表示收到事件但沒有可讀掛單。未落盤的紀錄可能隨斷線消失。0.1.0 缺逐輪紀錄，較晚的快照只能證明該輪完成。0.1.2 起，完成的紀錄另有 `deferred`（第一次讀不到連結的裝備掛單數）與 `unlinked`（補讀後仍缺連結的掛單數）。
- **排查共用冷卻。** 無限副本手冊 2.2.16 的計時器只更新倒數。手動按「掃描行情」會使用同一個全場冷卻，可用時按「讀取快取」會讀同一批掛單。若拍賣小幫手開著「打開拍賣場時執行自動掃描」且使用複製模式，開拍賣場時也可能觸發。兩個插件的倒數一起重設是共用請求的表現，發起來源要看 `scanLog.source`。 [取得完整行情](profession-addon-workflow.md#取得完整行情)
- **台服實測。** 2026-12-04 在奧格瑪，0.1.0 於 18:46 自動送出，90 秒後顯示逾時，繼續使用 18:31 快照。0.1.1 以上次請求與收到事件的較晚時間計算共用冷卻，滿 15 分鐘再等 10 秒。重載後於 19:01 自動掃完 **31,598 筆掛單**，畫面當場更新。冷卻邊界仍是逾時的可能原因。

### 讀快照的詞綴與買點

- **詞綴價階。** `scan.depths[物品 ID]` 是全部詞綴合計的價階，`scan.variations[物品 ID]` 依詞綴分組，0.1.2 起 `scan.unknown[物品 ID]` 記讀不到詞綴的件數。0.1.1 快照沒有 `unknown`，`depths` 件數減各詞綴件數就是詞綴不明的件數。練功採買標「底名行情僅供參考，需核對同詞綴」時，先查最低那張單是哪個詞綴；查不到就請玩家在遊戲內搜底名。2026-12-08 11:05 的 0.1.1 快照中，大酋長頭冠 1.39g ×2、十字軍護甲 2.44g、鐵皮腿甲 2.93g 都屬於詞綴不明。從 repo 根目錄列出指定物品：

  ```sh
  python3 -c '
  import re, sys; sys.path.insert(0, ".agents/skills/wow-forever/scripts"); import auctionator_prices as ap
  t = open(sys.argv[1], encoding="utf-8-sig").read(); r = ap.LuaReader(t); r.i = re.search(r"^ForeverAHDB\s*=\s*", t, re.M).end(); s = r.value()["scan"]
  for i in map(int, sys.argv[2:]):
      print(i, [tuple(v.values()) for _, v in sorted(s["depths"].get(i, {}).items())], "讀不到詞綴", (s.get("unknown") or {}).get(i, "未記"))
      for v in (s.get("variations") or {}).get(i, {}).values(): print("  ", re.search(r"\[(.*?)\]", v["link"])[1], [tuple(x.values()) for _, x in sorted(v["tiers"].items())])
  ' "<永恆目錄>/WTF/Account/<帳號>/SavedVariables/ForeverAH.lua" 14961 10193
  ```

  價階是 `(單價銅, 件數)`。
- **歷史低價排除崩跌品與撐高的冷門貨。** 遊戲內「歷史低價」依折扣排序，存檔摘要只留前三名，Discord 整點報告只取第一名。歷史基準由 `scripts/forever-ah.mjs` 產生：`medians` 是七天中位數，`day` 是近一天中位數（至少 6 小時有掛單），`low` 是七天裡最便宜兩成時段的價格。入選要同時符合：
  - 現價在七天中位數 8 折以下，且每件至少便宜 1g（`AH.dealSpread`）。
  - 0.1.3 起，近一天中位數不低於七天中位數的 8 折，排除連跌幾天的物品，例如工匠令狀與本尼迪克的鑰匙。
  - 0.1.4 起，現價也在 `low` 的 8 折以下。冷門貨的中位數常被一張賣不掉的高價單撐高：木工手套平常沒貨或 5s，一張 2.05g 掛了一天多，七天中位數就變成 2.05g。「門檻內」件數照最嚴的上限算。
  - 回放 2026-12-08 15:39 的掃描：0.1.3 列 208 項，前三名是木工手套 10s、藍色亞麻襯衣 15s、拋光圓盾 11s；0.1.4 剩 26 項，前三名是圖樣：邪惡皮甲頭環 76s、圖樣：灰布外衣 46s、黑暗幻影斗篷 4g，喬丹法杖 99.54g 和設計圖：聖劍 200g 也在清單內。
  - 歷史基準缺 `day` 或 `low` 時略過對應條件。插件版本或歷史時間不明時，轉述前用 `auction_changes.py --ids <物品 ID> --since "<七天前> 00" --live` 看每日走勢。存檔的 `names` 不一定有每項物品，缺名稱時用物品 ID 查。

## 插件串接本機 AI

永恆插件的 Lua 沒有能連任意端點的 HTTP 或 WebSocket API，`localhost` 也一樣。由遊戲外的本機程式發送模型請求。2026-12-04 核對永恆 1.60.1.71139 的 API 匯出索引，以及 FMI 0.8.78 的 `.toc` 與資料檔載入。 [永恆 API 匯出索引](https://github.com/reckhou/WoWBlzCode/blob/main/index/Forever/functions.txt) · [FMI Companion 查證](addon-feature-guide.md#14-forever-market-intelligence)

- **讀取輸入資料**時按[插件存檔與匯出](#插件存檔與匯出)選來源。已寫出的個人存檔可沿用[現有資料流程](../../../../ARCHITECTURE.md)與 [SavedVariables 資料來源](owner-sync.md#推送)。
- **遊戲外呼叫模型**。本機程式讀行情與個人資料，沿用 `auction_brief.py` 等既有腳本計算掛價、缺料、買足成本及預估淨利，附資料來源和觀測時間，再把結構化結果交給模型整理。Mac 可用 oMLX 的 OpenAI 相容端點，實際位址依本機設定。結果可以直接顯示在終端機或本機網頁。 [oMLX API](https://github.com/jundot/omlx/blob/main/README.md#cli)
- **要回到遊戲內顯示**，本機程式把模型回應依固定欄位序列化成資料表，例如 `GeneratedData.lua`。在插件 `.toc` 預先列出該檔並放在顯示邏輯之前，等產物寫完後登入或 `/reload` 才會載入。要在同一段遊戲時間用最新資料分析，第一次 `/reload` 寫出存檔，模型完成後再 `/reload` 載入摘要。FMI 的 `FMI_Data.lua` 是同樣的檔案交換方式。

以上是可採用的設計。專案已能在遊戲外讀取存檔，本機模型呼叫與遊戲內結果顯示尚未實作。

## 測試循環

改檔後 `/reload`。開發期間開 `/console scriptErrors 1` 或用 BugSack＋BugGrabber 收錯誤。`/dump <表達式>` 印值，`/fstack` 看滑鼠下的框架，`/etrace` 看即時事件。回報時區分「讀原始碼推得」與「遊戲內跑過」。

ForeverAH 從 repo 根目錄用 Lua 5.1 跑 `scripts/forever-ah.test.lua`。電腦沒裝 Lua 時，把 Python 的 `lupa` 裝到暫存目錄，它內含 Lua 5.1。改了掃描流程，要確認新測試在舊版程式會失敗：

```sh
python3 -m pip install --target "$TMPDIR/lupa" lupa
PYTHONPATH="$TMPDIR/lupa" python3 -c 'import sys; from lupa import lua51; lua51.LuaRuntime().execute(open(sys.argv[1], encoding="utf-8").read())' scripts/forever-ah.test.lua
```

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
