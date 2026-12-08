local _, AH = ...

AH.cooldown = 900
AH.market = { region = "tw", ruleset = 1, house = 113 }
AH.defaultWatch = { [23203] = 750000 }
-- A deal must save at least 1g a unit against the seven-day median; smaller gaps are not worth a trip.
AH.dealSpread = 10000

function AH.sameMarket(market)
    return type(market) == "table" and market.region == AH.market.region
        and market.ruleset == AH.market.ruleset and market.house == AH.market.house
end

local function positive(value)
    return type(value) == "number" and value > 0 and value < math.huge
end

function AH.variantKey(link)
    local itemString = type(link) == "string" and link:match("item:([%d:%-]+)")
    if not itemString then return nil end
    local fields = {}
    for field in (itemString .. ":"):gmatch("([^:]*):") do
        fields[#fields + 1] = tonumber(field) or 0
    end
    local suffix, count = fields[7] or 0, fields[13] or 0
    if count < 0 or count > 32 or (count > 0 and #fields < 13 + count) then return nil end
    if suffix == 0 and count == 0 then return "base" end
    local bonuses = {}
    for index = 1, count do
        bonuses[index] = fields[13 + index]
    end
    table.sort(bonuses)
    return "suffix:" .. suffix .. ":bonus:" .. table.concat(bonuses, ",")
end

-- unknown[itemID] counts units whose random suffix could not be read from a link.
function AH.newBook()
    return { depths = {}, variations = {}, variable = {}, names = {}, unknown = {} }
end

local function addTier(book, price, count)
    book[price] = (book[price] or 0) + count
end

function AH.validListing(itemID, count, buyout)
    return positive(itemID) and itemID % 1 == 0 and positive(count) and count % 1 == 0
        and type(buyout) == "number" and buyout == buyout and buyout >= 0 and buyout ~= math.huge
end

-- Return false only when a row cannot be accounted for, so the scanner can retry it.
function AH.addListing(book, itemID, count, buyout, link, name, owned, base)
    if not AH.validListing(itemID, count, buyout) then return false end
    if buyout == 0 or owned then return true end
    local price = buyout / count
    local tiers = book.depths[itemID] or {}
    book.depths[itemID] = tiers
    addTier(tiers, price, count)
    if type(name) == "string" and name ~= "" then book.names[itemID] = name end

    local variant = base and "base" or AH.variantKey(link)
    if variant ~= "base" then book.variable[itemID] = true end
    if not variant then
        book.unknown[itemID] = (book.unknown[itemID] or 0) + count
    elseif variant ~= "base" then
        local variants = book.variations[itemID] or {}
        book.variations[itemID] = variants
        local row = variants[variant] or { tiers = {}, link = link }
        variants[variant] = row
        addTier(row.tiers, price, count)
    end
    return true
end

local function sortTiers(tiers)
    local rows = {}
    for price, count in pairs(tiers) do rows[#rows + 1] = { price, count } end
    table.sort(rows, function(a, b) return a[1] < b[1] end)
    return rows
end

function AH.finishBook(book, at)
    for id, tiers in pairs(book.depths) do book.depths[id] = sortTiers(tiers) end
    for _, variants in pairs(book.variations) do
        for _, row in pairs(variants) do row.tiers = sortTiers(row.tiers) end
    end
    book.at = at
    book.market = AH.market
    book.schema = 1
    return book
end

local function within(tiers, limit)
    local units = 0
    for _, tier in ipairs(tiers or {}) do
        if tier[1] > limit then break end
        units = units + tier[2]
    end
    return units
end

local function minimum(depths, id, medians)
    local tiers = depths[id]
    if not tiers or not tiers[1] then return nil end
    local live = tiers[1][1]
    local median = medians[id]
    return median and math.min(live, median) or live, median ~= nil
end

-- Keep the rounding and conversion rules aligned with market/disenchant.mjs.
local function estimate(rule, depths, medians, conversions)
    local values, weighted, total, evidence = {}, 0, 0, true
    for i = 1, #rule, 3 do
        local weight, count, material = rule[i], rule[i + 1], rule[i + 2]
        if weight > 0 then
            local unit, hasHistory = minimum(depths, material, medians)
            if not unit then return nil end
            local converted, hasConvertedHistory = minimum(depths, conversions[material], medians)
            if converted and unit * 3 > converted then
                unit = math.floor(converted / 3)
                hasHistory = hasHistory and hasConvertedHistory
            end
            local value = math.floor(unit * count * 95 / 100)
            values[#values + 1] = { weight, value }
            weighted = weighted + weight * value
            total = total + weight
            evidence = evidence and hasHistory
        end
    end
    if total <= 0 then return nil end
    local average = weighted / total
    return { value = math.floor(average + average * 2^-52), total = total, values = values, evidence = evidence }
end

function AH.analyze(book, generated, watch, now)
    generated = generated or {}
    local historyAt = AH.sameMarket(generated.market) and generated.at or nil
    local historyAvailable = positive(historyAt) and historyAt <= now + 60 and now - historyAt < 86400
    local result = { historyAt = historyAt, historyAvailable = historyAvailable, deals = {}, watch = {}, disenchant = {} }
    local depths, medians = book.depths, (historyAvailable and generated.medians) or {}
    -- A falling price drags the last day's median below the seven-day one; that is a slide, not a deal.
    -- A lone overpriced ask that sits unsold lifts a thin market's median, so the price must also beat
    -- the cheapest fifth of the week's hours. History built before either field skips that check.
    local days = historyAvailable and generated.day
    local lows = historyAvailable and generated.low

    for id, tiers in pairs(depths) do
        local median = medians[id]
        local day = days and days[id]
        local low = lows and lows[id]
        local limit = median and math.min(median * 0.8, median - AH.dealSpread)
        if limit and lows then limit = low and math.min(limit, low * 0.8) or -1 end
        if limit and not book.variable[id] and tiers[1][1] <= limit
            and (not days or (day and day >= median * 0.8)) then
            result.deals[#result.deals + 1] = {
                id = id, price = tiers[1][1], count = within(tiers, limit), median = median,
                discount = 1 - tiers[1][1] / median,
            }
        end
    end
    table.sort(result.deals, function(a, b)
        if a.discount ~= b.discount then return a.discount > b.discount end
        return a.id < b.id
    end)

    for id, limit in pairs(watch) do
        local tiers = depths[id]
        result.watch[#result.watch + 1] = { id = id, limit = limit, price = tiers and tiers[1][1],
            count = within(tiers, limit) }
    end
    table.sort(result.watch, function(a, b)
        if (a.count > 0) ~= (b.count > 0) then return a.count > 0 end
        return a.id < b.id
    end)

    local catalog = generated.catalog
    if not AH.sameMarket(generated.market) or not catalog then return result end
    local rules = {}
    for i, rule in ipairs(catalog.yields) do
        rules[i] = estimate(rule, depths, medians, catalog.conversions)
    end
    for _, gear in ipairs(catalog.gear) do
        local id, name, _, rule = unpack(gear)
        local tiers, valuation = depths[id], rules[rule + 1]
        if tiers and valuation then
            local price, count = unpack(tiers[1])
            local profit = valuation.value - price
            if price < 50000 and profit > 10000 then
                local breakEven = 0
                for _, outcome in ipairs(valuation.values) do
                    if outcome[2] >= price then breakEven = breakEven + outcome[1] end
                end
                if breakEven == valuation.total then
                    result.disenchant[#result.disenchant + 1] = { id = id, name = name, price = price,
                        count = count, profit = profit, breakEven = breakEven / valuation.total,
                        evidence = valuation.evidence }
                end
            end
        end
    end
    table.sort(result.disenchant, function(a, b)
        if a.evidence ~= b.evidence then return a.evidence end
        if a.profit ~= b.profit then return a.profit > b.profit end
        return a.id < b.id
    end)
    return result
end

function AH.summary(result)
    local summary = { historyAt = result.historyAt, deals = {}, watch = {}, disenchant = {} }
    for _, key in ipairs({ "deals", "watch", "disenchant" }) do
        for _, row in ipairs(result[key]) do
            if #summary[key] >= 3 then break end
            if key ~= "watch" or row.count > 0 then
                local saved = { id = row.id, price = row.price, count = row.count }
                if key == "deals" then saved.median = row.median
                elseif key == "watch" then saved.limit = row.limit
                else
                    saved.profit = row.profit
                    saved.evidence = row.evidence
                end
                summary[key][#summary[key] + 1] = saved
            end
        end
    end
    return summary
end
