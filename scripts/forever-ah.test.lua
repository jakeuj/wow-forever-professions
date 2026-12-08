-- Run from the repo root with Lua 5.1 or a compatible runtime.
unpack = unpack or table.unpack
local AH = {}
assert(loadfile("addons/ForeverAH/Core.lua"))("ForeverAH", AH)

local now = 1000000
local link = "|Hitem:4380:::::::::::::|h[材質]|h"
local sword = "|Hitem:9966::::::5::::::2:112:111|h[裝備]|h"
local variant = "|Hitem:9966::::::9::::::1:113|h[裝備]|h"
local book = AH.newBook()
assert(AH.addListing(book, 4380, 2, 160000, link, "材質"))
assert(AH.addListing(book, 4380, 1, 80000, link, "材質"))
assert(AH.addListing(book, 4380, 3, 270000, link, "材質"))
-- Sixty percent off, but 6s a unit is not worth a trip.
assert(AH.addListing(book, 2589, 1, 400, "|Hitem:2589:::::::::::::|h[布]|h", "布"))
assert(AH.addListing(book, 4380, 1, 1, link, "材質", true))
assert(AH.addListing(book, 4380, 1, 0, link, "材質"))
assert(AH.addListing(book, 9966, 1, 10000, sword, "裝備"))
assert(AH.addListing(book, 9966, 1, 20000, variant, "裝備"))
assert(AH.addListing(book, 20725, 1, 990000, "|Hitem:20725:::::::::::::|h[材料]|h", "材料"))
assert(AH.addListing(book, 9966, 2, 30000, nil, "裝備"))
assert(not AH.addListing(book, 1, nil, nil))
AH.finishBook(book, now)
assert(book.depths[4380][1][1] == 80000 and book.depths[4380][1][2] == 3)
assert(book.depths[4380][2][1] == 90000 and book.depths[4380][2][2] == 3)
assert(book.variations[9966]["suffix:5:bonus:111,112"].tiers[1][1] == 10000)
assert(book.variations[9966]["suffix:9:bonus:113"].tiers[1][1] == 20000)
assert(book.unknown[9966] == 2 and book.variable[9966] and book.depths[9966][2][2] == 2)
assert(not book.unknown[4380])
local data = { schema = 1, market = AH.market, at = now - 300,
  medians = { [4380] = 100000, [2589] = 1000, [20725] = 30000, [9966] = 40000 },
  catalog = { conversions = {}, yields = { { 100, 1, 20725 } }, gear = { { 9966, "裝備", 2, 0 } } } }
local result = AH.analyze(book, data, { [4380] = 90000, [999] = 1000 }, now)
assert(result.deals[1].id == 4380 and result.deals[1].count == 3 and #result.deals == 1)
-- With the last day's medians, a dip in a steady market stays a deal and a slide does not.
data.day = { [4380] = 80000 }
assert(AH.analyze(book, data, {}, now).deals[1].id == 4380)
data.day = { [4380] = 79999 }
assert(#AH.analyze(book, data, {}, now).deals == 0)
data.day = {}
assert(#AH.analyze(book, data, {}, now).deals == 0)
data.day = nil
-- With the week's low, the price must also beat the cheapest fifth of the hours by a fifth.
data.low = { [4380] = 100000, [2589] = 1000 }
assert(AH.analyze(book, data, {}, now).deals[1].id == 4380)
data.low = { [4380] = 99999 }
assert(#AH.analyze(book, data, {}, now).deals == 0)
data.low = {}
assert(#AH.analyze(book, data, {}, now).deals == 0)
-- The units counted stop at the strictest of the limits.
data.medians[4380] = 112500
data.low = nil
assert(AH.analyze(book, data, {}, now).deals[1].count == 6)
data.low = { [4380] = 100000 }
assert(AH.analyze(book, data, {}, now).deals[1].count == 3)
data.low, data.medians[4380] = nil, 100000
assert(result.watch[1].count == 6 and result.watch[2].price == nil)
assert(result.disenchant[1].profit == 18500 and result.disenchant[1].evidence)
assert(AH.summary(result).disenchant[1].profit == 18500)
local stale = AH.analyze(book, data, {}, now + 86400)
assert(#stale.deals == 0 and not stale.disenchant[1].evidence)
book.depths[20725] = nil
assert(#AH.analyze(book, data, {}, now).disenchant == 0)

-- Exercise the client-facing scheduler with deterministic time and auction events.
local handler, timers = nil, {}
local sent, rows, city, loads = 0, {}, 1454, {}
local function queue(delay, callback, interval)
    local scheduled = { at = now + delay, callback = callback, interval = interval }
    function scheduled:Cancel() self.cancelled = true end
    timers[#timers + 1] = scheduled
    return scheduled
end
local function advance(seconds)
    local ending = now + seconds
    while true do
        local earliest, index
        for i, timer in ipairs(timers) do
            if not timer.cancelled and timer.at <= ending and (not earliest or timer.at < earliest.at) then
                earliest, index = timer, i
            end
        end
        if not earliest then break end
        table.remove(timers, index)
        now = earliest.at
        earliest.callback()
        if earliest.interval and not earliest.cancelled then
            earliest.at = now + earliest.interval
            timers[#timers + 1] = earliest
        end
    end
    now = ending
end
function CreateFrame()
    return { RegisterEvent = function() end, SetScript = function(_, _, callback) handler = callback end }
end
function GetServerTime() return math.floor(now) end
function GetCurrentRegion() return 2 end
function GetBuildInfo() return nil, nil, nil, 16001 end
function UnitFactionGroup() return "Horde" end
function UnitFullName() return "玩家", "伺服器" end
function debugprofilestop() return 0 end
function hooksecurefunc(object, key, hook)
    local original = object[key]
    object[key] = function(...)
        original(...)
        hook(...)
    end
end
C_Map = { GetBestMapForUnit = function() return city end, GetMapInfo = function() end }
Enum = { GameRule = { PvPRuleset = 1, RPRuleset = 2, HardcoreRuleset = 3 } }
C_GameRules = { IsGameRuleActive = function(rule) return rule == 1 end }
C_Timer = { After = queue, NewTicker = function(interval, callback) return queue(interval, callback, interval) end }
C_AuctionHouse = {
    ReplicateItems = function() sent = sent + 1 end,
    GetNumReplicateItems = function() return #rows end,
    GetReplicateItemInfo = function(index)
        local row = rows[index + 1]
        return row.name or "材質", nil, row[1], nil, nil, nil, nil, nil, nil, row[2], nil, nil, nil, "別人", nil, nil, row.id or 4380
    end,
    GetReplicateItemLink = function(index)
        local row = rows[index + 1]
        if row and row.linkAt and now < row.linkAt then return nil end
        return row and row.link or link
    end,
}
C_Item = {
    GetItemInfoInstant = function(id) return id, "", "", "", 0, id == 9966 and 4 or 7 end,
    RequestLoadItemDataByID = function(id) loads[id] = (loads[id] or 0) + 1 end,
}
local function event(name) handler(nil, name) end

assert(loadfile("addons/ForeverAH/Scanner.lua"))("ForeverAH", AH)
event("PLAYER_LOGIN")
event("AUCTION_HOUSE_SHOW")
assert(sent == 0)
AH.scanOnce()
AH.scanOnce()
assert(sent == 1)
rows = { { 2, 160 }, { 1, 80 } }
event("REPLICATE_ITEM_LIST_UPDATE")
advance(0)
assert(AH.settings.scan.depths[4380][1][2] == 3)
AH.toggleAuto()
advance(900)
assert(sent == 1)
advance(10)
assert(sent == 2)
rows = { { 3, 240 } }
event("REPLICATE_ITEM_LIST_UPDATE")
advance(0)
local complete = AH.settings.scan
advance(910)
assert(sent == 3)
rows = { { nil, nil } }
event("REPLICATE_ITEM_LIST_UPDATE")
advance(10)
assert(AH.settings.scan == complete and AH.status:find("無法讀取"))
assert(AH.settings.scanLog[1].source == "manual" and AH.settings.scanLog[1].outcome == "complete")
assert(AH.settings.scanLog[2].source == "auto" and AH.settings.scanLog[2].outcome == "complete")
assert(AH.settings.scanLog[3].source == "auto" and AH.settings.scanLog[3].outcome == "incomplete")
event("AUCTION_HOUSE_CLOSED")
advance(1800)
assert(sent == 3)
city = 210
event("AUCTION_HOUSE_SHOW")
advance(3)
assert(sent == 3 and AH.settings.scan == complete)
city = 1454
event("AUCTION_HOUSE_CLOSED")
AH.toggleAuto()
event("AUCTION_HOUSE_SHOW")
C_AuctionHouse.ReplicateItems()
rows = { { 10, 800 } }
event("REPLICATE_ITEM_LIST_UPDATE")
advance(0)
assert(sent == 4 and AH.settings.scan.depths[4380][1][2] == 10)
assert(AH.settings.scanLog[4].source == "external" and AH.settings.scanLog[4].outcome == "complete")
AH.toggleAuto()
advance(910)
assert(sent == 5)
advance(90)
assert(AH.settings.scanLog[5].outcome == "no-event" and AH.settings.scanLog[5].responseAt == nil)
assert(AH.settings.scan.depths[4380][1][2] == 10)
advance(820)
assert(sent == 6)
rows = {}
event("REPLICATE_ITEM_LIST_UPDATE")
advance(1)
rows = { { 11, 880 } }
advance(1)
assert(sent == 6 and AH.settings.scan.depths[4380][1][2] == 11)
assert(AH.settings.scanLog[6].outcome == "complete" and AH.settings.scanLog[6].responseAt)
assert(AH.settings.scanLog[6].deferred == 0 and AH.settings.scanLog[6].unlinked == 0)

-- Gear links can arrive after the pass; wait for them instead of dropping the suffix.
local before = AH.settings.scan
advance(910)
assert(sent == 7)
rows = { { 1, 5000, id = 9966, name = "裝備", link = sword, linkAt = now + 1 },
    { 1, 7000, id = 9966, name = "裝備", link = variant, linkAt = now + 1 }, { 2, 160 } }
event("REPLICATE_ITEM_LIST_UPDATE")
advance(0)
assert(AH.settings.scan == before and AH.status:find("補讀詞綴"))
advance(2)
local linked = AH.settings.scan
assert(linked ~= before and loads[9966] == 1 and not loads[4380])
assert(linked.variations[9966]["suffix:5:bonus:111,112"].tiers[1][1] == 5000)
assert(linked.variations[9966]["suffix:9:bonus:113"].tiers[1][1] == 7000)
assert(not linked.unknown[9966] and linked.depths[4380][1][2] == 2)
assert(AH.settings.scanLog[7].deferred == 2 and AH.settings.scanLog[7].unlinked == 0)

-- A link that never loads still counts toward the tiers, flagged as an unknown suffix.
advance(910)
assert(sent == 8)
rows = { { 3, 9000, id = 9966, name = "裝備", linkAt = math.huge }, { 1, 80 } }
event("REPLICATE_ITEM_LIST_UPDATE")
advance(9)
assert(AH.settings.scan == linked)
advance(2)
local unknown = AH.settings.scan
assert(unknown ~= linked and unknown.depths[9966][1][1] == 3000 and unknown.depths[9966][1][2] == 3)
assert(unknown.unknown[9966] == 3 and unknown.variable[9966] and not unknown.variations[9966])
assert(AH.settings.scanLog[8].outcome == "complete")
assert(AH.settings.scanLog[8].deferred == 1 and AH.settings.scanLog[8].unlinked == 1)
print("ForeverAH：價階、異常保留、估價、兩輪掃描與補讀詞綴檢查通過")
