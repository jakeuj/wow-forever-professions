local _, AH = ...

local events = CreateFrame("Frame")
local open, ticker, request, scan, sending
local requestTimeout = 90
local cooldownBuffer = 10
local scanLogLimit = 12
local rowWait = 10
local linkWait = 10
local settings

function AH.now()
    return GetServerTime()
end

local function inOrgrimmar()
    local map = C_Map.GetBestMapForUnit("player")
    for _ = 1, 5 do
        if map == 1454 or map == 85 then return true end
        local info = map and C_Map.GetMapInfo(map)
        if not info or info.parentMapID == map then return false end
        map = info.parentMapID
    end
    return false
end

local function verified()
    if not open or not C_AuctionHouse or not C_AuctionHouse.ReplicateItems
        or not C_Map or not C_Map.GetBestMapForUnit or not C_Map.GetMapInfo
        or not C_GameRules or not C_GameRules.IsGameRuleActive or not Enum or not Enum.GameRule then return false end
    local rules = Enum.GameRule
    if not (rules.PvPRuleset and rules.RPRuleset and rules.HardcoreRuleset) then return false end
    return select(4, GetBuildInfo()) == 16001 and GetCurrentRegion() == 2
        and UnitFactionGroup("player") == "Horde" and inOrgrimmar()
        and C_GameRules.IsGameRuleActive(rules.PvPRuleset) == true
        and C_GameRules.IsGameRuleActive(rules.RPRuleset) == false
        and C_GameRules.IsGameRuleActive(rules.HardcoreRuleset) == false
end

local function generated()
    local data = AH.history
    return type(data) == "table" and data.schema == 1 and data or nil
end

local function sameSave(book, now)
    return type(book) == "table" and book.schema == 1 and AH.sameMarket(book.market)
        and type(book.at) == "number" and book.at > 0 and book.at <= now + 60
        and type(book.depths) == "table"
end

local function announce(status)
    AH.status = status
    if AH.updatePanel then AH.updatePanel() end
end

function AH.recalculate()
    local now = AH.now()
    local book = settings and settings.scan
    AH.result = sameSave(book, now) and now - book.at < 3 * 3600
        and AH.analyze(book, generated(), settings.watch, now) or nil
    if AH.result then
        book.summary = AH.summary(AH.result)
    end
    if AH.updatePanel then AH.updatePanel() end
end

-- GetServerTime is rounded to seconds, and the response can follow the request
-- by several frames. Leave time for the server cooldown before querying again.
local function readyAt()
    return settings.nextAt > 0 and settings.nextAt + cooldownBuffer or 0
end

function AH.statusLine()
    if open and not verified() then return "請在台服 PvP 部落的奧格瑪拍賣場使用" end
    if not open then return "開啟奧格瑪拍賣場即可掃描" end
    local remaining = settings and math.max(0, readyAt() - AH.now()) or 0
    local timing = remaining > 0 and ("｜約 %d:%02d 後可掃"):format(math.floor(remaining / 60), remaining % 60) or "｜可掃描"
    return (AH.status or "等待掃描") .. timing
end

local function finishAttempt(outcome)
    if not request or request.outcome ~= "pending" then return end
    request.outcome = outcome
    request.finishedAt = AH.now()
end

local function stop(reason, outcome)
    finishAttempt(outcome)
    scan, request = nil, nil
    announce(reason)
end

local function markRequest(source)
    if not settings then return end
    local now = AH.now()
    settings.nextAt = math.max(settings.nextAt, now + AH.cooldown)
    if not verified() then return end
    finishAttempt("replaced")
    scan = nil
    request = { at = now, source = source, outcome = "pending" }
    table.insert(settings.scanLog, request)
    if #settings.scanLog > scanLogLimit then table.remove(settings.scanLog, 1) end
    announce("等待全場掛單")
end

local function startScan(source)
    if not verified() then return announce("目前無法確認拍賣市場") end
    if request or scan or AH.now() < readyAt() then return end
    if C_AuctionHouse.IsThrottledMessageSystemReady and not C_AuctionHouse.IsThrottledMessageSystemReady() then
        return announce("拍賣行忙碌，等待可用")
    end
    markRequest(source)
    sending = true
    local ok = pcall(C_AuctionHouse.ReplicateItems)
    sending = false
    if not ok then stop("客戶端拒絕掃描請求", "rejected") end
end

function AH.scanOnce()
    startScan("manual")
end

local function reader(index, job)
    local ok, name, _, count, _, _, _, _, _, _, buyout, _, _, _, owner, ownerFull, _, id =
        pcall(C_AuctionHouse.GetReplicateItemInfo, index)
    if not ok then return false end
    local gotLink, link = pcall(C_AuctionHouse.GetReplicateItemLink, index)
    if not gotLink then link = nil end
    local itemID = id and id > 0 and id or (link and tonumber(link:match("item:(%d+)")))
    local base
    if not link and itemID and C_Item and C_Item.GetItemInfoInstant then
        local _, _, _, _, _, class = C_Item.GetItemInfoInstant(itemID)
        base = class ~= nil and class ~= 2 and class ~= 4
    end
    local own = (ownerFull and ownerFull == job.fullName) or (owner and owner == job.name)
    -- Gear links stay empty until the client caches the item. Keep the row and read
    -- its link again after the pass, so the random suffix is not lost.
    if not link and not base and not own and AH.validListing(itemID, count, buyout) and buyout > 0 then
        job.links[#job.links + 1] = { index = index, id = itemID, count = count, buyout = buyout, name = name }
        job.deferred = job.deferred + 1
        if not job.loading[itemID] then
            job.loading[itemID] = true
            if C_Item and C_Item.RequestLoadItemDataByID then pcall(C_Item.RequestLoadItemDataByID, itemID) end
        end
        return true
    end
    return AH.addListing(job.book, itemID, count, buyout, link, name, own, base)
end

local process

-- Read deferred gear links in slices. Rows still without a link after linkWait
-- count toward the price tiers with an unknown suffix.
local function readLinks(job)
    job.linkAt = job.linkAt or AH.now()
    local final = AH.now() - job.linkAt >= linkWait
    local last = math.min(job.linkIndex + 299, #job.links)
    for index = job.linkIndex, last do
        local row = job.links[index]
        local gotLink, link = pcall(C_AuctionHouse.GetReplicateItemLink, row.index)
        if not gotLink then link = nil end
        if link or final then
            local gotInfo, name = pcall(C_AuctionHouse.GetReplicateItemInfo, row.index)
            AH.addListing(job.book, row.id, row.count, row.buyout, link, gotInfo and name or row.name)
            if not link then job.unlinked = job.unlinked + 1 end
        else
            job.linkRetry[#job.linkRetry + 1] = row
        end
    end
    job.linkIndex = last + 1
    local finished = job.linkIndex > #job.links
    if finished then
        job.links, job.linkRetry, job.linkIndex = job.linkRetry, {}, 1
        if #job.links > 0 then announce(("補讀詞綴，剩 %d 筆"):format(#job.links)) end
    end
    C_Timer.After(finished and #job.links > 0 and 0.25 or 0, function() process(job) end)
end

function process(job)
    if scan ~= job then return end
    if not verified() then return stop("拍賣場已關閉或市場已變更", "closed") end
    if C_AuctionHouse.GetNumReplicateItems() ~= job.count then return stop("掛單批次已變更，保留上次完整結果", "replaced") end
    -- Time-budget each slice and cap the number of rows even on fast clients.
    local started, processed = debugprofilestop(), 0
    while job.index < job.count and processed < 300 and debugprofilestop() - started < 4 do
        if not reader(job.index, job) then job.pending[#job.pending + 1] = job.index end
        job.index, processed = job.index + 1, processed + 1
    end
    if job.index < job.count then
        if math.floor(job.index / 3000) > job.progress then
            job.progress = math.floor(job.index / 3000)
            announce(("讀取掛單 %d / %d"):format(job.index, job.count))
        end
        C_Timer.After(0, function() process(job) end)
        return
    end
    if #job.pending > 0 then
        if AH.now() - job.readAt >= rowWait then return stop("部分掛單無法讀取，保留上次完整結果", "incomplete") end
        for index = job.retryIndex, math.min(job.retryIndex + 299, #job.pending) do
            if not reader(job.pending[index], job) then
                job.retry[#job.retry + 1] = job.pending[index]
            end
        end
        job.retryIndex = job.retryIndex + 300
        local finished = job.retryIndex > #job.pending
        if finished then job.pending, job.retry, job.retryIndex = job.retry, {}, 1 end
        C_Timer.After(finished and #job.pending > 0 and 0.25 or 0, function() process(job) end)
        return
    end
    if #job.links > 0 then return readLinks(job) end
    if not next(job.book.depths) then return stop("全場一口價資料為空，保留上次完整結果", "empty") end
    if request then request.deferred, request.unlinked = job.deferred, job.unlinked end
    settings.scan = AH.finishBook(job.book, job.at)
    AH.recalculate()
    stop(("掃描完成，共讀取 %d 筆掛單"):format(job.count), "complete")
end

local function receive()
    if not verified() or scan or not request then return end
    local count = C_AuctionHouse.GetNumReplicateItems()
    if not count or count < 1 then return end
    request.rows = count
    local now = AH.now()
    local name, realm = UnitFullName("player")
    local job = { at = now, readAt = now, count = count, index = 0, progress = 0,
        book = AH.newBook(), pending = {}, retry = {}, retryIndex = 1,
        links = {}, linkRetry = {}, linkIndex = 1, loading = {}, deferred = 0, unlinked = 0,
        name = name, fullName = name and realm and (name .. "-" .. realm) }
    scan = job
    announce(("收到 %d 筆掛單，整理價階中"):format(count))
    C_Timer.After(0, function() process(job) end)
end

local function tick()
    if request and not scan then
        if request.responseAt then receive() end
        if not scan and AH.now() - request.at >= requestTimeout then
            stop("等待掛單逾時，保留上次完整結果", request.responseAt and "no-data" or "no-event")
        end
    end
    if settings.auto and not request and not scan then startScan("auto") end
    if AH.result and (AH.now() - settings.scan.at >= 3 * 3600
        or (AH.result.historyAvailable and AH.now() - AH.result.historyAt >= 86400)) then AH.recalculate() end
    if AH.updateClock then AH.updateClock() end
end

events:RegisterEvent("PLAYER_LOGIN")
events:RegisterEvent("PLAYER_LOGOUT")
events:RegisterEvent("AUCTION_HOUSE_SHOW")
events:RegisterEvent("AUCTION_HOUSE_CLOSED")
events:RegisterEvent("REPLICATE_ITEM_LIST_UPDATE")
events:SetScript("OnEvent", function(_, event)
    if event == "PLAYER_LOGIN" then
        if type(ForeverAHDB) ~= "table" then ForeverAHDB = {} end
        settings = ForeverAHDB
        settings.auto = settings.auto == true
        if type(settings.scanLog) ~= "table" then settings.scanLog = {} end
        while #settings.scanLog > scanLogLimit do table.remove(settings.scanLog, 1) end
        local previous = settings.scanLog[#settings.scanLog]
        if previous and previous.outcome == "pending" then previous.outcome = "interrupted" end
        settings.nextAt = tonumber(settings.nextAt) or 0
        if settings.nextAt > AH.now() + AH.cooldown then settings.nextAt = 0 end
        if type(settings.watch) ~= "table" then
            settings.watch = {}
            for id, limit in pairs(AH.defaultWatch) do settings.watch[id] = limit end
        end
        AH.settings = settings
        if C_AuctionHouse and C_AuctionHouse.ReplicateItems then
            hooksecurefunc(C_AuctionHouse, "ReplicateItems", function()
                if not sending then markRequest("external") end
            end)
        end
        AH.recalculate()
    elseif event == "PLAYER_LOGOUT" then
        finishAttempt("interrupted")
    elseif event == "AUCTION_HOUSE_SHOW" and settings then
        open = true
        if AH.attachPanel then C_Timer.After(0, function() if open then AH.attachPanel() end end) end
        if ticker then ticker:Cancel() end
        ticker = C_Timer.NewTicker(1, tick)
        announce(nil)
        tick()
    elseif event == "AUCTION_HOUSE_CLOSED" then
        open = false
        if ticker then ticker:Cancel() end
        ticker = nil
        stop(nil, "closed")
        if AH.hidePanel then AH.hidePanel() end
    elseif event == "REPLICATE_ITEM_LIST_UPDATE" and request and not request.responseAt then
        request.responseAt = AH.now()
        settings.nextAt = math.max(settings.nextAt, request.responseAt + AH.cooldown)
        receive()
    end
end)

function AH.toggleAuto()
    if not settings then return end
    settings.auto = not settings.auto
    if open then tick() end
    if AH.updatePanel then AH.updatePanel() end
end

function AH.canScan()
    return settings and verified() and not request and not scan and readyAt() <= AH.now()
end
