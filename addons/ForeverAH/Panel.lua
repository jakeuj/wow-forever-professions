local _, AH = ...

local panel, launcher
local selected, offset = "deals", 0
local rowCount = 9

local function money(raw)
    if not raw then return "—" end
    local n = math.floor(math.abs(raw))
    local amount = ("%d金 %02d銀 %02d銅"):format(math.floor(n / 10000), math.floor(n / 100) % 100, n % 100)
    if math.abs(raw) % 1 ~= 0 then amount = "約 " .. amount end
    return (raw < 0 and "−" or "") .. amount
end

local function taipei(value)
    return value and date("!%m/%d %H:%M", value + 28800) or "尚無資料"
end

local function nameOf(id, other)
    local saved = AH.settings.scan
    return saved and saved.names[id] or other or C_Item.GetItemNameByID(id) or ("物品 #" .. id)
end

local function button(parent, label, width, callback)
    local b = CreateFrame("Button", nil, parent, "UIPanelButtonTemplate")
    b:SetText(label)
    b:SetSize(width, 24)
    b:SetScript("OnClick", callback)
    return b
end

local function label(parent, text, template)
    local font = parent:CreateFontString(nil, "ARTWORK", template or "GameFontNormal")
    font:SetText(text)
    return font
end

local function rowText(row)
    local name = nameOf(row.id, row.name)
    if selected == "watch" then
        return ("%s   %s｜上限 %s｜門檻內 %d 件"):format(name, money(row.price), money(row.limit), row.count)
    elseif selected == "deals" then
        return ("%s   %s｜近七天 %s｜低 %.0f%%｜門檻內 %d 件")
            :format(name, money(row.price), money(row.median), row.discount * 100, row.count)
    end
    return ("%s   %s ×%d｜淨利 +%s｜回本 %.0f%%%s"):format(
        name, money(row.price), row.count, money(row.profit), row.breakEven * 100,
        row.evidence and "" or "｜觀察：歷史不足")
end

local function showDepth(row)
    panel.watchID:SetText(tostring(row.id))
    panel.detailID = row.id
    AH.updatePanel()
end

local function depthText(id)
    if not id or not AH.result then return "" end
    local book = AH.settings.scan
    local tiers = book.depths[id] or {}
    local levels = {}
    for index = 1, math.min(#tiers, 5) do
        levels[index] = ("%s ×%d"):format(money(tiers[index][1]), tiers[index][2])
    end
    local header = nameOf(id) .. "｜" .. (#levels > 0 and table.concat(levels, "、") or "無掛單")
    if #tiers > #levels then header = header .. ("（共 %d 檔）"):format(#tiers) end
    local variants = {}
    for _, variant in pairs(book.variations[id] or {}) do variants[#variants + 1] = variant end
    table.sort(variants, function(a, b)
        if a.tiers[1][1] ~= b.tiers[1][1] then return a.tiers[1][1] < b.tiers[1][1] end
        return a.link < b.link
    end)
    local more = {}
    for index = 1, math.min(#variants, 3) do
        local variant = variants[index]
        local lines = {}
        for tier = 1, math.min(#variant.tiers, 3) do
            lines[tier] = ("%s ×%d"):format(money(variant.tiers[tier][1]), variant.tiers[tier][2])
        end
        more[index] = variant.link .. " " .. table.concat(lines, "、")
    end
    if #more > 0 then
        header = header .. "\n" .. table.concat(more, "\n") .. (#variants > #more and ("（共 %d 種詞綴）"):format(#variants) or "")
    end
    local unknown = book.unknown and book.unknown[id]
    if unknown then header = header .. ("\n另有 %d 件讀不到詞綴"):format(unknown) end
    return header
end

local function edit(parent, width, displayText)
    local input = CreateFrame("EditBox", nil, parent, "InputBoxTemplate")
    input:SetSize(width, 24)
    input:SetAutoFocus(false)
    input:SetMaxLetters(24)
    input:SetScript("OnEscapePressed", input.ClearFocus)
    local title = label(parent, displayText)
    title:SetPoint("BOTTOMLEFT", input, "TOPLEFT", 0, 0)
    return input
end

local function updateWatch(remove)
    local id = tonumber(panel.watchID:GetText())
    local gold = tonumber(panel.watchPrice:GetText())
    local copper = gold and math.floor(gold * 10000 + 0.5)
    if not id or id < 1 or id > 2147483647 or id % 1 ~= 0
        or (not remove and (not copper or not (copper >= 1 and copper <= 2147483647))) then
        panel.notice:SetText("請輸入物品 ID 和有效金額，例如 75 代表 75 金。")
        return
    end
    AH.settings.watch[id] = not remove and copper or nil
    panel.watchID:ClearFocus()
    panel.watchPrice:ClearFocus()
    panel.notice:SetText(remove and "已移除指定價" or "已儲存指定價")
    selected, offset, panel.detailID = "watch", 0, id
    AH.recalculate()
end

local function createPanel()
    panel = CreateFrame("Frame", "ForeverAHPanel", UIParent, "BasicFrameTemplateWithInset")
    panel:SetSize(750, 555)
    panel:SetPoint("CENTER")
    panel:SetFrameStrata("DIALOG")
    panel:SetClampedToScreen(true)
    panel:SetMovable(true)
    panel:RegisterForDrag("LeftButton")
    panel:SetScript("OnDragStart", panel.StartMoving)
    panel:SetScript("OnDragStop", panel.StopMovingOrSizing)
    table.insert(UISpecialFrames, panel:GetName())
    local title = label(panel, "永恆拍賣買點")
    title:SetPoint("TOP", 0, -6)

    panel.state = label(panel, "")
    panel.state:SetPoint("TOPLEFT", 18, -38)
    panel.source = label(panel, "", "GameFontHighlightSmall")
    panel.source:SetPoint("TOPLEFT", 18, -62)

    panel.scan = button(panel, "掃描一次", 90, AH.scanOnce)
    panel.scan:SetPoint("TOPRIGHT", -230, -31)
    panel.auto = button(panel, "自動掃描：關", 111, AH.toggleAuto)
    panel.auto:SetPoint("LEFT", panel.scan, "RIGHT", 4, 0)
    panel.sync = button(panel, "重載並同步", 95, function() ReloadUI() end)
    panel.sync:SetPoint("LEFT", panel.auto, "RIGHT", 4, 0)

    local left = 18
    panel.tabs = {}
    for _, tab in ipairs({ { "deals", "歷史低價" }, { "watch", "指定價" }, { "disenchant", "分解排行" } }) do
        local key = tab[1]
        local b = button(panel, tab[2], 108, function()
            selected, offset, panel.detailID = key, 0, nil
            AH.updatePanel()
        end)
        panel.tabs[key] = b
        b:SetPoint("TOPLEFT", left, -91)
        left = left + 112
    end
    panel.rows = {}
    for index = 1, rowCount do
        local b = button(panel, "", 710, function(self) showDepth(self.row) end)
        b:SetPoint("TOPLEFT", 18, -122 - (index - 1) * 25)
        local font = b:GetFontString()
        font:ClearAllPoints()
        font:SetPoint("LEFT", 8, 0)
        panel.rows[index] = b
    end
    panel.previous = button(panel, "上一頁", 75, function() offset = offset - rowCount; AH.updatePanel() end)
    panel.previous:SetPoint("TOPLEFT", 18, -352)
    panel.next = button(panel, "下一頁", 75, function() offset = offset + rowCount; AH.updatePanel() end)
    panel.next:SetPoint("LEFT", panel.previous, "RIGHT", 4, 0)
    panel.page = label(panel, "")
    panel.page:SetPoint("LEFT", panel.next, "RIGHT", 12, 0)

    panel.detail = label(panel, "", "GameFontHighlightSmall")
    panel.detail:SetPoint("TOPLEFT", 18, -385)
    panel.detail:SetWidth(709)
    panel.detail:SetJustifyH("LEFT")
    panel.detail:SetMaxLines(6)

    panel.watchID = edit(panel, 95, "物品 ID")
    panel.watchID:SetPoint("BOTTOMLEFT", 24, 22)
    panel.watchPrice = edit(panel, 95, "最高單價（金）")
    panel.watchPrice:SetPoint("LEFT", panel.watchID, "RIGHT", 15, 0)
    local add = button(panel, "加入／更新", 90, function() updateWatch(false) end)
    add:SetPoint("LEFT", panel.watchPrice, "RIGHT", 10, 0)
    local remove = button(panel, "移除", 64, function() updateWatch(true) end)
    remove:SetPoint("LEFT", add, "RIGHT", 4, 0)
    local inspect = button(panel, "查價階", 74, function()
        panel.detailID = tonumber(panel.watchID:GetText())
        AH.updatePanel()
    end)
    inspect:SetPoint("LEFT", remove, "RIGHT", 4, 0)
    panel.notice = label(panel, "", "GameFontHighlightSmall")
    panel.notice:SetWidth(230)
    panel.notice:SetJustifyH("LEFT")
    panel.notice:SetPoint("LEFT", inspect, "RIGHT", 9, 0)
    panel:Hide()
end

function AH.attachPanel()
    if not AuctionHouseFrame then return end
    if not panel then createPanel() end
    if not launcher then
        launcher = button(AuctionHouseFrame, "拍賣買點", 91, function()
            panel:SetShown(not panel:IsShown())
            AH.updatePanel()
        end)
        launcher:SetPoint("TOPRIGHT", AuctionHouseFrame, "BOTTOMRIGHT", -3, -3)
    end
    panel:SetShown(AH.settings.auto or AH.result ~= nil)
    AH.updatePanel()
end

function AH.hidePanel()
    if panel then panel:Hide() end
end

function AH.updateClock()
    if not panel or not panel:IsShown() then return end
    panel.state:SetText(AH.statusLine())
    panel.scan:SetEnabled(AH.canScan() == true)
end

function AH.updatePanel()
    if not panel or not panel:IsShown() then return end
    AH.updateClock()
    local settings, result = AH.settings, AH.result
    local stamp = settings.scan and settings.scan.at
    local historical = result and result.historyAt or (AH.history and AH.history.at)
    panel.source:SetText("遊戲掃描 " .. taipei(stamp) .. (stamp and not result and "（已過期）" or "")
        .. "｜官方歷史 " .. taipei(historical) .. (historical and AH.now() - historical >= 86400 and "（已過期）" or "")
        .. "｜台灣時間")
    panel.auto:SetText(settings.auto and "自動掃描：開" or "自動掃描：關")
    panel.sync:SetEnabled(result ~= nil)
    for key, tab in pairs(panel.tabs) do tab:SetEnabled(key ~= selected) end
    local rows = result and result[selected] or {}
    offset = math.max(0, math.min(offset, math.floor((#rows - 1) / rowCount) * rowCount))
    for index, buttonFrame in ipairs(panel.rows) do
        local row = rows[offset + index]
        buttonFrame.row = row
        buttonFrame:SetShown(row ~= nil)
        if row then buttonFrame:SetText(rowText(row)) end
    end
    panel.previous:SetEnabled(offset > 0)
    panel.next:SetEnabled(offset + rowCount < #rows)
    local empty = not result and "等待新一輪完整掃描"
        or selected == "deals" and not result.historyAvailable and "歷史基準待更新"
        or "本輪無符合項目"
    panel.page:SetText(#rows > 0 and ("%d–%d／%d 項"):format(offset + 1, math.min(offset + rowCount, #rows), #rows) or empty)
    panel.detail:SetText(depthText(panel.detailID))
end
