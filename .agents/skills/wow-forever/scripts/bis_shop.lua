-- Offline adapter for the installed addon's own tooltip verdict. No auction prices here.
local T = ns.Tooltip
local function worn(_, slot) return equipment[slot] end
GetInventoryItemLink = worn
function GetInventoryItemID(unit, slot)
    local link = worn(unit, slot)
    return link and tonumber(link:match("item:(%d+)"))
end
C_Container = {
    GetContainerNumSlots = function(bag) return bag == 0 and #carried or 0 end,
    GetContainerItemLink = function(_, i) return carried[i] end,
}
C_Item = {
    IsItemDataCachedByID = function() return true end,
    GetItemUniquenessByID = function(id) return ns.Items[id] and ns.Items[id].unique end,
}
-- Syndicator supplied all three containers. Never count the addon's saved copies twice.
ns.charDB.bankGear, ns.charDB.mailGear = nil, nil
local owned = {}
local function count(link)
    local id = tonumber(link:match("item:(%d+)"))
    if id then owned[id] = (owned[id] or 0) + 1 end
end
for _, link in pairs(equipment) do count(link) end
for _, link in ipairs(carried) do count(link) end

local slots, sets = {}, {}
for _, g in ipairs(ns.SlotGroups) do slots[g.key] = g.equip end
for _, list in ipairs({ns.ItemSets, ns.EndgameSets}) do
    for _, set in ipairs(list) do
        if set.stats then
            for _, id in ipairs(set.items) do sets[id] = set end
        end
    end
end
local function add(total, stats)
    local s = stats or {}
    total.def = total.def + (s.defrtng or 0)
    total.sta = total.sta + (s.sta or 0)
    total.armor = total.armor + (s.armor or 0) + (s.armorbonus or 0)
    total.sp = total.sp + (s.splpwr or 0) + (s.spldmg or 0)
end
-- Keep the best-owned and actually worn stat changes distinct.
local function totals(gear, removed, item, id)
    local ranks = ns.charDB.talentRanks or {}
    local total = { def=300 + 4 * (ranks[20096] or 0), sta=0, armor=0, sp=0 }
    local n = {}
    local function equip(i, data)
        if not data then total.partial = true; return end
        add(total, data.stats)
        local set = sets[i]
        if set then n[set] = (n[set] or 0) + 1 end
    end
    if id then equip(id, item) end
    for key, group in pairs(gear) do
        for _, w in ipairs(group) do
            if not removed[w] then
                equip(w.id, w.item)
                local ench, effect = ns.EnchantOn(w.link, key, w.item)
                if ench then add(total, ench.stats) elseif effect then total.partial = true end
            end
        end
    end
    for set, num in pairs(n) do
        while num > 0 and not set.stats[num] do num = num - 1 end
        add(total, set.stats[num])
    end
    return total
end
local function change(gear, before, removed, item, id)
    local t = totals(gear, removed, item, id)
    return { before.def, t.def, t.sta-before.sta, t.armor-before.armor, t.sp-before.sp,
             (before.partial or t.partial) and 1 or 0 }
end
local function label(id, suffix)
    return (ns.SuffixText(suffix) or "") .. ns.ItemName(id)
end
local function inspect(p, spec)
    local prot = spec == "protection"
    local f = ns.db.auctionFilter or {}
    local low = math.max(1, 60 - (f.below or 20))
    local profile = T.Profile(p, spec, p.setup)
    profile.level, profile.compare = 60, "mail"
    local state = assert(T.State(profile), "missing tooltip state")
    local best, actual = state.gear, ns.GetEquipped(profile)
    local beforeBest, beforeActual = totals(best, {}), totals(actual, {})
    local result = {}
    local function consider(id, item, suffix)
        local r = T.ItemVerdict(profile, item, id, true, nil, true)
        if not r or r.cant or r.reason or r.lighter or r.worn or r.loading or not r.delta
           or (r.unlock and r.unlock > 60) or (r.unlock or item.reqLevel or 1) < low then return end
        local gain = r.empty and math.max(r.delta, T.UPGRADE) or r.delta
        local base = not r.empty and (r.best or r).base or 0
        if gain < T.UPGRADE or (base > 0 and gain * 100 < (f.gain or 0) * base) then return end
        local key, vs = r.scoreKey, r.vs or {}
        if not slots[key] then return end
        local names, removed = {}, {}
        for _, w in ipairs(vs) do
            names[#names+1] = label(w.id, w.suffix)
            removed[w] = true
        end
        local both = item.slot == 17 or #vs > 1 or (r.best and r.best.moved)
        local row = {id=id, bonus=suffix or 0, name=label(id, suffix), slot=key,
            req=item.reqLevel or 0, gain=gain, base=base, replaces=table.concat(names,"＋"),
            vs=vs[1] and vs[1].id, both=both and true or nil}
        if prot then
            row.best = change(best, beforeBest, removed, item, id)
            local replace, group = {}, actual[key] or {}
            local old = group[1]
            for _, w in ipairs(group) do
                if row.vs == w.id then old = w; break end
                if (w.score or 0) < (old.score or 0) then old = w end
            end
            if old then replace[old]=true; row.worn=label(old.id, old.suffix) end
            if item.slot == 17 then for _, w in ipairs(actual.offhand or {}) do replace[w]=true end end
            row.actual = change(actual, beforeActual, replace, item, id)
        end
        result[#result + 1] = row
    end
    for id, item in pairs(ns.Items) do
        local q = item.quality or 0
        local quality = q == 2 and "uncommon" or q == 3 and "rare" or "epic"
        local armor = item.class == 4 and item.slot ~= 16 and (item.subclass == 1 or item.subclass == 2)
        if item.slot and q >= 2 and f[quality] ~= false and not (prot and armor)
            and (item.reqLevel or 0) <= 60 and ns.AuctionSearch.Tradeable(id)
            and not (item.unique and owned[id]) then
            if item.rand then
                for _, s in ipairs(ns.ItemSuffixes(item)) do consider(id, ns.SuffixedItem(item,s.id),s.id) end
            else consider(id, item) end
        end
    end
    return result
end
function SHOP(spec, setup)
    local player = ns.GetPlayer()
    for _, p in ipairs(T.SpecLines(player)) do
        if p.spec == spec then return inspect(p, spec) end
    end
    return inspect(T.Profile(player, spec, setup), spec)
end
