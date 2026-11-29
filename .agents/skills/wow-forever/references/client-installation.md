# 永恆客戶端與版本管理

查核日期：2026-11-11（建角 Region 一節為 2026-11-28，好友上線提示音為 2026-11-29）。適用於只保留 Forever、停用 CurseForge Retail 管理、Battle.net 解除安裝問題、建角畫面的 Region 與玩法規則，以及好友上線提示音。

## CurseForge 停用 Retail

[CurseForge 官方 FAQ](https://support.curseforge.com/support/solutions/articles/9000198422-addons-faq) 說明：遊戲安裝項目無法完全從 App 刪除，但可以停用其插件管理。

操作路徑：設定齒輪 → **World of Warcraft** → **Game Instance 選 Retail** → 關閉 **Manage addons for this instance**。Forever 的管理保持開啟，並核對其路徑為 `_forever_`。

此設定停用的是 Retail 插件管理，不會解除安裝 Retail 遊戲。官方說明沒有保證所有安裝對話框都會隱藏該項目；操作後依實際畫面確認效果。

## Battle.net 只保留永恆

永恆有自己的客戶端，可只安裝 Forever，無須保留 Retail 正式服作為主程式。[暴雪官方安裝步驟](https://worldofwarcraft.blizzard.com/en-gb/news/24303866/sichert-euch-eure-charakternamen-in-world-of-warcraft-forever) 是在 Battle.net 的 Game Version 選 **World of Warcraft: Forever**，再按 Install。

需要移除已安裝的 Retail 時，先正常退出所有 WoW 客戶端，包括永恆；再於 Battle.net 選 **魔獸世界／Retail 正式服**，從開始遊戲旁的齒輪選 **解除安裝**。確認目標是 Retail，保留 Forever。暴雪客服的[按遊戲版本解除安裝說明](https://us.forums.blizzard.com/en/wow/t/how-to-uninstall-classic-and-keep-retail/309374) 以 Classic 為例；當前介面仍須依實際版本名稱核對。

同根目錄的 WoW 版本會使用共用 `Data`。移除單一版本交由 Battle.net 處理，保留 `_forever_`、其中的 `Interface`／`WTF` 及根目錄共用 `Data`；不能把整個 `World of Warcraft` 或 `Data` 當作 Retail 專屬檔案刪除。共用資料的存在不等於必須保留 Retail 客戶端，也不能用 `_retail_` 資料夾大小推算解除安裝可回收的容量。

## 「永恆執行中，無法解除安裝魔獸世界」

遇到「抱歉，你無法在《魔獸世界：永恆》執行中時解除安裝《魔獸世界》」與 `BLZBNTAGT0000096A` 時，核對執行中的 `Wow.exe` 是否來自 `_forever_`。

遇到相同訊息，依完整文字確認是哪個版本仍在執行，請使用者正常離開遊戲後重試；若已退出仍受阻，再檢查程序是否殘留。執行中阻擋本身不能證明永恆依賴 Retail；此錯誤碼亦曾用於其他安裝／更新衝突，不能只憑代碼推定原因。

操作完成後回讀管理器、程序與安裝狀態，分別回報已完成的動作；建議步驟不代表實際已停用管理或解除安裝。

## 建角的 Region 與玩法規則無法預設

2026-11-28 查核。建角時的「選擇你的玩法規則」畫面有 Region 下拉選單（例：`Region 92`、`Region 94`），下面是「普通」和「PvP」兩張卡。這兩項都不能設定成預設值，每次建角都要手動選。

- **客戶端不保存選擇。** `_forever_\WTF\Config.wtf` 只有 `portal`、`lastCharacterIndex` 這類設定。帳號層的 `config-cache.wtf` 只有 `showCreateCharacterRealmConfirmDialog`，都沒有記錄子區域或玩法規則的項目。
- **Region 是登入流程的子區域。** `Wow.exe` 裡相關的 Lua API 是 `C_Login.GetSubRegions`、`C_Login.SetCurrentSubRegion` 和 `C_Login.GetSubRegionDisplayName`，客戶端收到 Battle.net 的子區域清單後才列出選項。程式裡找不到「上次選的子區域」這類可寫進 `Config.wtf` 的設定名稱，預設值應是清單第一項。
- **插件也做不到。** 這個畫面屬於登入與建角階段（Glue）的介面，一般插件要進入遊戲世界才會載入。強制改預設只能修改客戶端檔案或記憶體，這違反使用條款，不要建議。
- **已有角色在哪個 Region。** 看 `WTF\Account\<帳號>\<Region 編號>\<角色名-姓氏>\`。資料夾名稱就是子區域編號，可用來判斷玩家平常用哪一區。

使用者問「能不能預設某個 Region 或 PvP」時，直接回答不行，並說明建角時先選 Region 再點玩法規則。客戶端更新後若出現新的設定名稱，再用上面的檔案與字串重新查核。

## 好友上線提示音

2026-11-29 查核。好友上線時會「叮」一聲，這是 Battle.net 好友通知的音效。預設介面對遊戲內好友和公會成員上線，只會在聊天框顯示一行字，不會播音效。

- **指令**：
  - `/console showToastOnline 0` 關掉好友上線通知。
  - `/console showToastOffline 0` 關掉好友下線通知。
  - 把 `0` 改回 `1` 就恢復。
  - 永恆的 `Wow.exe` 裡另有 `showToastBroadcast`、`showToastFriendRequest`、`showToastConversation`、`showToastClubInvitation`、`showToastWindow`、`toastDuration`。
  - 這只確認了用戶端有這些設定，關掉後是否真的不響，還沒在遊戲內實測，回答時要照實說。
- **選單**：Esc → 選項 → 社交分類下的 Battle.net 通知。繁中選項名稱沒有逐字核對過，找不到時就給指令。
- **先排除插件**：在 `_forever_\Interface\AddOns` 的 Lua 檔裡搜上線事件，像 `ERR_FRIEND_ONLINE_SS`、`BN_FRIEND_ACCOUNT_ONLINE` 或「上線」，再看附近有沒有 `PlaySound`。2026-11-29 檢查站主裝的插件，沒有一個在有人上線時播音效。
- **切到別的視窗也會響**：`Config.wtf` 的 `Sound_EnableSoundWhenGameIsInBG` 設成 `1` 時，遊戲在背景也會照樣播音效。如果遊戲關掉了還會響，那是 Battle.net 桌面程式自己的通知，要到它的設定裡關。
