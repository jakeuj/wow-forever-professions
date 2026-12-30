import { priceSources, pickPrice, randomRows, readOwner, SAME_VISIT } from './owner.mjs';
import { buyFromDepth } from '../../market/quotes.mjs';
import { gear } from '../../market/gear/model.mjs';

const HOUR = 3600000;
const slots = { head: '頭部', neck: '頸部', shoulder: '肩部', back: '背部', chest: '胸部', wrist: '手腕',
  hands: '手', waist: '腰部', legs: '腿部', feet: '腳', finger: '手指', trinket: '飾品', mainhand: '主手',
  offhand: '副手', ranged: '聖物' };
const stations = new Map([...gear.filter(g => g.station).map(g => [g.id, g.station]), [252486, 279945], [279258, 279945]]);
const stamp = hour => Number.isFinite(hour) ? new Date(hour * HOUR).toISOString() : null;
const fresh = (at, now, n) => Date.parse(at) <= now + 60000 && Date.parse(at) > now - n * HOUR;
const keyOf = (id, bonus) => bonus ? id + '/' + bonus : String(id);
const round = x => Math.round(x * 10) / 10;
const bound = new Set([12753]);

export async function shoppingData(env) {
  const data = await env.SNAPSHOTS.get('market-shopping', 'json');
  return data?.schema === 1 && data.region === 'tw' && data.house === 113 && data.ruleset === 1 ? data : null;
}

function inventory(owner) {
  const person = owner?.syndicator?.characters?.find(c => c.slug === (owner.shop?.character ?? owner.gear?.character));
  const counts = new Map();
  for (const part of ['bags', 'bank', 'mail', 'equipped']) {
    for (const [id, n] of person?.[part] || []) counts.set(id, (counts.get(id) || 0) + n);
  }
  return { person, counts };
}

// Count each component once across the entire batch. Totals include a station only once.
function manufacture(data, id, quantity, pick, counts, fee, details) {
  const entries = data?.products?.[id];
  if (!entries?.length) return { status: gear.some(g => g.id === id && !g.profession) ? '不可製造' : '無已知配方' };
  const quotes = entries.map(([recipe, profession, output, reagents]) => {
    const crafts = Math.ceil(quantity / output);
    const station = stations.get(id);
    const stationUnknown = !station && ['blacksmithing', 'tailoring', 'leatherworking'].includes(profession);
    const needs = new Map();
    for (const [item, n] of reagents) needs.set(item, (needs.get(item) || 0) + n * crafts);
    if (station) needs.set(station, 1);
    const costs = [...needs].map(([item, n]) => {
      const { ladder, depthUnknown, source, at } = pick(item);
      const npc = data.npc?.[item];
      const limit = npc?.[1] > 0 ? npc[0] / npc[1] : Infinity;
      const owned = Math.min(n, counts.get(item) ?? 0);
      const spend = amount => {
        if (bound.has(item)) return { spent: 0, missing: amount };
        const q = buyFromDepth({ depth: { [item]: ladder } }, item, amount, limit);
        return { spent: q.spent + (npc ? Math.ceil(q.missing * limit) : 0), missing: npc ? 0 : q.missing };
      };
      const cash = spend(n - owned);
      return { id: item, n, owned, ...spend(n), cash: cash.spent, short: cash.missing,
        bound: bound.has(item), estimated: !!depthUnknown, source, at };
    });
    const total = field => costs.reduce((sum, m) => sum + m[field], 0);
    const missing = costs.filter(m => m.missing > 0).map(({ id, missing, bound }) => ({ id, missing, bound }));
    const estimated = costs.some(m => m.estimated);
    const incomplete = missing.length > 0 || stationUnknown;
    return { recipe, profession, output, crafts, station: station ?? null, stationUnknown, missing, estimated,
      status: incomplete ? '部分成本' : estimated ? '估算' : fee == null ? '備料費，未含工錢' : '含工錢',
      subtotal: total('spent'), afterStock: total('cash'), short: total('short'), fee: fee ?? null,
      total: incomplete || fee == null ? null : total('spent') + fee,
      payable: stationUnknown || total('short') || fee == null ? null : total('cash') + fee,
      ...(details ? { materials: costs } : {}) };
  });
  return quotes.sort((a, b) => Number(!!(a.missing.length || a.stationUnknown)) - Number(!!(b.missing.length || b.stationUnknown))
    || a.subtotal - b.subtotal)[0];
}

function stats(values, talentsKnown) {
  if (!values) return null;
  const [defense, after, stamina, armor, spellPower, partial] = values;
  return { defense, after, change: after - defense, gap440: Math.max(0, 440 - after),
    stamina, armor, spellPower, estimated: true, partial: !!partial || !talentsKnown };
}

export function shoppingView(data, sources, owner, now) {
  const { person, counts } = inventory(owner);
  const shop = owner?.shop;
  const inventoryAt = owner?.syndicator?.at;
  const ready = !!person && fresh(inventoryAt, now, 24);
  const indexReady = ready && shop?.at === inventoryAt && person.level === 60 && person.classId === 2;
  const watches = new Map((owner?.favorites?.source === 'price-watch' ? owner.favorites.items : []).map(w => [w.id, w]));
  const freshHistory = fresh(data?.updatedAt, now, 3);
  const byKind = new Map(sources.filter(s => s.usable).map(s => [s.kind, s]));
  const pick = id => {
    const q = pickPrice(sources, id);
    return { ...q, at: byKind.get(q.source)?.at ?? null };
  };
  // An aggregate low never identifies the price of a specific variant.
  function variant(id, bonus) {
    const q = pick(id);
    if (!q.ladder.length) return q;
    const key = keyOf(id, bonus);
    if (q.source === 'api') {
      const exact = data?.variants?.[key];
      if (Date.parse(q.at) !== Date.parse(data?.updatedAt)) return { ...q, ladder: [], unreadable: true };
      return { ...q, ladder: exact ? [exact] : [] };
    }
    if (q.source === 'scan' && owner?.scan?.origin === 'forever-ah') {
      const exact = owner.scan.variants?.[key];
      if (exact) return { ...q, ladder: [exact] };
      if (owner.scan.covered?.includes(id)) return { ...q, ladder: [] };
    }
    const local = byKind.get('auctionator');
    const suffix = randomRows(owner, id).find(row => row[0] === bonus);
    const verified = owner?.auctionator?.confirmed?.[id];
    if (local && verified && !verified.includes(bonus)
      && Math.abs(Date.parse(q.at) - Date.parse(local.at)) <= SAME_VISIT) return { ...q, ladder: [] };
    if (local && suffix && Math.abs(Date.parse(q.at) - Date.parse(local.at)) <= SAME_VISIT
      && (q.source === 'auctionator' || q.ladder.some(([price]) => price === suffix[1]))) {
      return { source: 'auctionator', at: local.at, ladder: [suffix.slice(1)], depthUnknown: true, confirmed: verified?.includes(bonus) };
    }
    return { ...q, ladder: [], unreadable: true };
  }
  function quote(id, quantity = 1, bonus = 0, fee, details = false) {
    const q = bonus ? variant(id, bonus) : pick(id);
    const price = q.ladder[0]?.[0] ?? null;
    const units = q.ladder.reduce((sum, [, n]) => sum + n, 0);
    const [low7 = null, median7 = null, p25 = null, samples7 = 0, days7 = 0, recordLow = null, recordDate = null]
      = data?.stats?.[keyOf(id, bonus)] ?? [];
    const w = watches.get(id);
    const target = w?.maxCopper ?? (freshHistory ? p25 : null);
    const targetKind = w?.maxCopper ? '指定上限' : target ? '七天 P25' : '觀察';
    const fill = buyFromDepth({ depth: { [id]: q.ladder } }, id, quantity);
    const confirmed = !q.depthUnknown || (quantity === 1 && (bonus ? q.confirmed : owner?.auctionator?.fullCounts));
    const hit = !!(price && target && !fill.missing && fill.tiers.at(-1)?.price <= target);
    const craft = manufacture(data, id, quantity, pick, counts, fee, details);
    const cheaper = !fill.missing && craft.total != null && !craft.estimated && craft.total < fill.spent;
    return { id, bonus, price, units, quantity, buyTotal: fill.missing ? null : fill.spent, at: q.at, source: q.source,
      ...(q.depthUnknown ? { depthUnknown: true, confirmed: !!confirmed } : {}), ...(q.unreadable ? { unreadable: true } : {}),
      low7, median7, p25, samples7, days7, recordLow, recordDate, historyAt: data?.updatedAt ?? null,
      ...(data?.snapshots ? { snapshots7: data.snapshots } : {}),
      historyFrom: stamp(bonus ? data?.variantsFrom : data?.archiveFrom), historyStale: !freshHistory,
      recordMatch: !!(price && recordLow && price <= recordLow), target, targetKind, hit, craft,
      advice: q.unreadable ? '行情待確認' : !price ? '無掛單' : fill.missing ? '數量不足' : cheaper ? '製造較省'
        : craft.subtotal < fill.spent && craft.total == null ? '先問代工' : hit ? '可考慮買入' : target ? '等降價' : '樣本不足，觀察' };
  }
  function build({ spec, slot, maxCopper, mode, sort, limit = 100 } = {}) {
    const pool = [];
    const cleared = new Set();
    const groups = new Map();
    const offers = new Map();
    const seen = new Map();
    const get = (id, bonus) => {
      const key = keyOf(id, bonus);
      if (!seen.has(key)) seen.set(key, quote(id, watches.get(id)?.need || 1, bonus));
      return seen.get(key);
    };
    for (const [role, candidates] of Object.entries(shop?.specs || {})) {
      if (spec && spec !== role) continue;
      for (const row of candidates) {
        if (slot && slot !== row.slot && slot !== slots[row.slot]) continue;
        const q = get(row.id, row.bonus);
        if (!q.price || q.price > (maxCopper ?? Infinity)) continue;
        const net = row.vendor == null ? null : Math.max(0, q.price - row.vendor);
        const entry = { ...q, spec: role, name: row.name, slot: slots[row.slot], slotKey: row.slot, req: row.req,
          gain: round(row.gain), base: round(row.base), replaces: row.replaces, both: row.both, vs: row.vs,
          vendorSellCopper: row.vendor, netCostCopper: net, perGold: round(row.gain * 10000 / Math.max(18000, net ?? q.price)),
          value: sort === 'gold' ? row.gain / Math.max(18000, net ?? q.price) : row.gain,
          ...(row.best ? { bestOwned: stats(row.best, shop.talentsKnown), worn: row.worn, actual: stats(row.actual, shop.talentsKnown) } : {}) };
        pool.push(entry);
        const key = role + '/' + (['mainhand', 'offhand'].includes(row.slot) ? 'weapons' : row.slot);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(entry);
      }
    }
    function merge(q, name, row, tracked) {
      if (!q.price || (maxCopper && q.price > maxCopper)) return;
      const key = keyOf(q.id, q.bonus);
      if (!offers.has(key)) offers.set(key, { ...q, name, upgrades: [] });
      const o = offers.get(key);
      if (row) {
        const { spec, gain, slot, replaces, actual, bestOwned, worn } = row;
        o.upgrades.push({ spec, gain, slot, replaces, actual, bestOwned, worn });
      }
      if (tracked) o.tracked = true;
    }
    const compare = (a, b) => b.value - a.value || a.price - b.price || a.id - b.id;
    const picks = [];
    for (const group of groups.values()) {
      group.sort(compare);
      let best = [group[0]];
      if (group[0].slotKey === 'mainhand' || group[0].slotKey === 'offhand') {
        for (const main of group.filter(x => x.slotKey === 'mainhand' && !x.both)) {
          const off = group.find(x => x.slotKey === 'offhand' && !x.both && (!main.vs || x.vs !== main.vs));
          if (!off) continue;
          const value = best.reduce((n, e) => n + e.value, 0);
          if (main.value + off.value > value || (main.value + off.value === value
            && main.price + off.price < best.reduce((n, e) => n + e.price, 0))) best = [main, off];
        }
      }
      for (const winner of best) {
        const alt = group.find(x => x.slotKey === winner.slotKey && x.price < winner.price && x !== winner);
        if (alt) winner.cheaper = { id: alt.id, bonus: alt.bonus, name: alt.name, price: alt.price, gain: alt.gain,
          saves: winner.price - alt.price, gainDifference: round(winner.gain - alt.gain), low7: alt.low7, recordLow: alt.recordLow, craft: alt.craft };
        picks.push(winner);
      }
    }
    for (const row of pool) merge(get(row.id, row.bonus), row.name, row);
    if (!slot && !spec) for (const w of watches.values()) merge(get(w.id, 0), w.name, null, true);
    for (const [key, q] of seen) if (!q.unreadable && q.at && !q.price && (q.source !== 'auctionator' || owner?.auctionator?.fullCounts)) cleared.add(key);
    for (const offer of offers.values()) {
      for (const up of offer.upgrades) {
        const better = pool.find(other => other.spec === up.spec && other.slot === up.slot
          && other.gain > up.gain && other.price < offer.price);
        if (better) up.better = { name: better.name, price: better.price, gain: better.gain };
      }
      if (offer.upgrades.length && offer.upgrades.every(up => up.better) && !offer.tracked) offer.advice = '有便宜且提升更高的替代品';
    }
    const signals = [...offers.values()].filter(o => o.hit && (!o.depthUnknown || o.confirmed) && ready && (o.tracked || indexReady));
    const header = { market: '台服 PvP 部落 113', unit: '銅', inventoryAt, inventoryFresh: ready, indexReady,
      indexAt: shop?.at, activeSpec: shop?.active, addon: shop?.version, historyAt: data?.updatedAt,
      sources: sources.map(({ kind, at, usable, origin }) => ({ kind, at, usable, origin })),
      ...(!indexReady ? { warning: '角色存檔或評分索引待更新，暫停自動裝備提醒。銀行、信箱依上次開啟內容。' } : {}) };
    const list = mode === 'signals' ? signals : mode === 'bis60' ? picks.sort(compare)
      : [...offers.values()].sort((a, b) => Number(b.hit) - Number(a.hit) || b.upgrades.length - a.upgrades.length || a.price - b.price);
    if (!mode || mode === 'advice') {
      for (const row of list) {
        const options = picks.filter(x => x.id === row.id && x.bonus === row.bonus && x.cheaper);
        if (options.length) row.cheaper = options.map(x => ({ spec: x.spec, ...x.cheaper }));
      }
    }
    return { ...header, total: list.length, items: list.slice(0, limit), cleared: [...cleared] };
  }
  return { quote, build, variant };
}

export async function loadShopping(env, now = Date.now()) {
  const [data, market, owner] = await Promise.all([shoppingData(env), env.SNAPSHOTS.get('market-depth', 'json'), readOwner(env, now)]);
  return { data, market, owner, view: shoppingView(data, priceSources(market, owner, now), owner, now) };
}
