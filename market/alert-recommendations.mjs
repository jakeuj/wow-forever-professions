import { buyFromDepth, money } from './quotes.mjs';
import { mergeItems, raidPresets } from '../raid/model.mjs';

const gold = 10_000;
const hour = 3_600_000;
const personalCategories = new Set(['救急', '料理', '藥劑', '營地']);
const equipment = [
  { id: 22383, name: '聖劍', level: 59, role: '防騎法傷主手',
    reagents: [[12360, 12], [20725, 2], [13512, 2], [12810, 4]] },
  { id: 1168, name: '骨火', level: 54, role: '防騎副本盾牌' },
  { id: 7960, name: '真銀聖劍', level: 47, role: '懲戒練等雙手劍' },
];

const validDate = value => Number.isFinite(Date.parse(value));
const fresh = (value, now, limit) => validDate(value) && Date.parse(value) <= now && now - Date.parse(value) < limit;
const moneyText = amount => money(amount).replace(/^0金 /u, '').replace(/^0銀 /u, '');

export function matchingAlertTrends(snapshot, trends) {
  return trends?.schema === 1 && snapshot?.region === 'tw' && trends.region === snapshot.region
    && snapshot.source === 'official' && trends.ruleset === snapshot.ruleset && trends.house === snapshot.house
    && validDate(snapshot.updatedAt) && validDate(trends.updatedAt)
    && Math.floor(Date.parse(snapshot.updatedAt) / 60000) === Math.floor(Date.parse(trends.updatedAt) / 60000)
    && trends.items && typeof trends.items === 'object' && !Array.isArray(trends.items) ? trends : null;
}

const placeNames = { bags: '背包', bank: '銀行本體', mail: '信箱', auctions: '拍賣掛單' };
const maxPlaces = 4;

export function placeName(place) {
  const bag = /^bankBag(\d+)$/u.exec(place);
  return bag ? '第' + bag[1] + '個銀行背包' : placeNames[place] ?? place;
}

const shortDate = seconds => new Date(seconds * 1000 + 8 * hour).toISOString().slice(5, 10).replace('-', '/');

// "名字：背包 5、信箱 2（12/05 到期）；名字：銀行本體 3": mail expiring within a week gets its date.
export function whereText(where, now) {
  if (!where?.length) return '';
  const byOwner = new Map();
  for (const spot of where.slice(0, maxPlaces)) {
    const expiring = spot.place === 'mail' && spot.expires * 1000 - now < 7 * 24 * hour
      ? '（' + shortDate(spot.expires) + ' 到期）' : '';
    const list = byOwner.get(spot.owner) ?? [];
    list.push(placeName(spot.place) + ' ' + spot.count + expiring);
    byOwner.set(spot.owner, list);
  }
  return [...byOwner].map(([owner, list]) => owner + '：' + list.join('、')).join('；')
    + (where.length > maxPlaces ? ' 等' : '');
}

function rowText(row, now) {
  const prefix = row.action + '｜' + row.name;
  const percent = row.trend?.prior > 0 && row.trend?.current > 0
    ? Math.round((row.trend.current / row.trend.prior - 1) * 100) : null;
  const change = percent === null ? '' : '，較昨日同時段 ' + (percent > 0 ? '+' : '') + percent + '%';
  const where = whereText(row.where, now);
  const place = where ? '｜' + where : '';
  if (row.cost) return prefix + ' ×' + row.quantity + '，合計 ' + moneyText(row.cost)
    + '，單價上限 ' + moneyText(row.limit) + '（' + row.reason + change + '）' + place;
  return prefix + (row.quantity ? ' ×' + row.quantity : '')
    + (row.price ? '，一口價 ' + moneyText(row.price) : '') + '（' + row.reason + change + '）' + place;
}

function compareRank(a, b) {
  return a.priority - b.priority || (b.savings ?? 0) - (a.savings ?? 0) || a.id - b.id;
}

function ownerItems(person) {
  const owned = new Map();
  for (const part of ['equipped', 'bags', 'bank', 'mail']) {
    for (const [id, count] of person[part] ?? []) owned.set(id, (owned.get(id) ?? 0) + count);
  }
  return owned;
}

// Tradable stacks of every Horde character in the save, and where each one sits. The bank and
// mail are as of each character's last visit there.
function holdings(characters) {
  const totals = new Map();
  const where = new Map();
  for (const person of characters) {
    if (person.faction && person.faction !== 'Horde') continue;
    for (const [id, count] of person.tradable ?? []) totals.set(id, (totals.get(id) ?? 0) + count);
    for (const [key, rows] of Object.entries(person.places ?? {})) {
      const list = where.get(Number(key)) ?? [];
      for (const [place, count, expires] of rows) list.push({ owner: person.name ?? person.slug, place, count, expires });
      where.set(Number(key), list);
    }
  }
  return { totals, where };
}

function raidNeeds(level, plan, now) {
  if (level < 57) return [];
  const preset = raidPresets[plan?.preset ?? 'onyxia'] ?? raidPresets.onyxia;
  const role = plan?.role === 'damage' ? 'damage' : 'tank';
  const deadline = Date.parse(plan?.at);
  const urgent = level >= 60 && deadline >= now && deadline - now <= 72 * hour;
  const consumables = [
    { id: 13444, name: '極效法力藥水', quantity: role === 'tank' ? 8 : 5 },
    { id: 20452, name: '沙漠肉丸子', quantity: 10 },
    role === 'damage' ? { id: 13452, name: '貓鼬藥劑', quantity: 6 }
      : { id: 13445, name: '強效防禦藥劑', quantity: 3 },
    ...(role === 'tank' ? [{ id: 20750, name: '巫師之油', quantity: 2 }] : []),
  ];
  return mergeItems([...preset.common, ...preset[role], ...consumables]).map(row => ({
    ...row, reason: preset.title + '，一晚用量', raid: true, urgent, deadline, available: level >= 60,
  }));
}

function upgradeCandidates(owner, person, now) {
  if (owner.gear?.character !== person.slug) return [];
  const candidates = [];
  for (const [spec, label] of [['ret', '懲戒'], ['prot', '防護'], ['holy', '神聖']]) {
    const data = owner.gear?.specs?.[spec];
    if (!data || data.level !== person.level || !fresh(data.characterData?.at, now, 24 * hour)) continue;
    for (const slot of data.slots) {
      for (const item of [...slot.now, ...slot.later]) {
        if (item.req > person.level + 3 || item.bonus?.length || item.gain < Math.max(2, slot.baseline * 0.05)) continue;
        candidates.push({ ...item, quantity: 1, available: item.req <= person.level, family: label + '/' + slot.slot,
          reason: label + slot.slot + '提升 ' + item.gain + ' ' + data.unit, score: item.score,
          alternatives: slot.crafts });
      }
    }
  }
  return candidates;
}

function substitutions(snapshot, candidate, owned) {
  if (candidate.reagents) {
    const quotes = candidate.reagents.map(([id, quantity]) => buyFromDepth(snapshot, id, quantity));
    if (quotes.every(quote => !quote.missing && !quote.unknown)) {
      return { value: quotes.reduce((sum, quote) => sum + quote.spent, 0), text: '代工材料可更省，另計工錢' };
    }
  }
  const costs = (candidate.alternatives ?? []).filter(row => row.score >= candidate.score && row.reagents).map(row => {
    const quotes = row.reagents.map(([id, quantity]) => buyFromDepth(snapshot, id, Math.max(0, quantity - (owned.get(id) ?? 0))));
    return quotes.every(quote => !quote.missing && !quote.unknown)
      ? quotes.reduce((sum, quote) => sum + quote.spent, 0) : Infinity;
  });
  const value = Math.min(candidate.craftCost ?? Infinity, ...costs);
  return { value, text: '自製可更省' };
}

function buyCandidate(snapshot, trends, owned, candidate, budget, now) {
  const { id, name, available, urgent, family } = candidate;
  const quantity = candidate.need ?? candidate.quantity - (owned.get(id) ?? 0);
  const trend = trends[id];
  const [price] = snapshot.depth[id]?.[0] ?? [];
  if (quantity <= 0 || !price || !trend) return null;
  const base = { id, name, family, trend, price, priority: 5 };
  if (!trend.median) return candidate.raid ? { ...base, action: '觀察', reason: candidate.reason + '，近期價量樣本不足' } : null;
  const limit = Math.min(candidate.limit ?? Infinity, urgent ? trend.high : trend.low, urgent ? Infinity : Math.floor(trend.median * 0.8));
  const substitute = substitutions(snapshot, candidate, owned);
  if (substitute.value < price) return { ...base, action: '等／比替代品', reason: substitute.text + '，約 ' + moneyText(substitute.value) };
  const currentHour = Math.floor(now / hour);
  const taipeiHour = (currentHour + 8) % 24;
  const untilCheaperHour = (trend.cheaperHour + 24 - taipeiHour) % 24 || 24;
  const cheaperBeforeRaid = Number.isInteger(trend.cheaperHour)
    && (currentHour + untilCheaperHour) * hour < candidate.deadline;
  const confirmedRise = trend.movement === 'rise' && Number.isFinite(trend.supply)
    && trend.supply <= -0.2 && !trend.weekdayNormal && !cheaperBeforeRaid;
  const buyable = price <= limit && budget >= price;
  if (!available || !buyable || trend.movement === 'spike' || (trend.movement === 'fall' && !urgent)
    || (urgent && !confirmedRise && price > trend.low)) {
    if (trend.movement || trend.relisted || price > trend.high || (buyable && !available)) {
      const reason = !available ? candidate.reason + '，等達到使用等級'
        : Number.isInteger(trend.cheaperHour)
          ? '近七日較便宜時段多落在台灣時間 ' + String(trend.cheaperHour).padStart(2, '0') + ':00 起'
          : trend.movement === 'spike' ? '單輪跳價，等下一份官方快照'
            : trend.movement === 'fall' ? '仍在下跌，觀察下一輪'
              : '建議上限 ' + moneyText(limit) + '，可等回落';
      return { ...base, action: '等等看', reason };
    }
    return null;
  }

  // Determine affordable quantity from actual tiers. buyFromDepth treats its limit as exclusive.
  let remaining = budget;
  let affordable = 0;
  for (const [unit, stock] of snapshot.depth[id]) {
    if (unit > limit || affordable >= quantity) break;
    const count = Math.min(Math.floor(remaining / unit), stock, quantity - affordable);
    affordable += count;
    remaining -= count * unit;
  }
  const quote = buyFromDepth(snapshot, id, affordable, limit + 1);
  if (!quote.bought) return null;
  const rush = urgent && confirmedRise;
  return { ...base, action: rush ? '提早補貨' : trend.relisted ? '補上架了' : '買',
    priority: rush ? 0 : 1, limit, quantity: quote.bought, cost: quote.spent,
    reason: candidate.reason, immediate: true, direction: 'buy',
    savings: trend.median * quote.bought - quote.spent };
}

function sellCandidate(id, stock, keep, snapshot, trends, name, vendorPrices) {
  const trend = trends[id];
  const [price] = snapshot.depth[id]?.[0] ?? [];
  const excess = stock - keep;
  if (excess <= 0 || !price || !trend?.median || !name) return null;
  const base = { id, name, price, trend, priority: 5, quantity: excess };
  if (vendorPrices[id] >= price * 0.95) return { ...base, action: '可賣 NPC',
    reason: '商人每件收 ' + moneyText(vendorPrices[id]) };
  if (trend.movement === 'spike' || trend.weekdayNormal
    || (price <= trend.low && (trend.rebound || Number.isInteger(trend.dearerHour)))) {
    const reason = Number.isInteger(trend.dearerHour)
      ? '近七日較高掛價時段多落在台灣時間 ' + String(trend.dearerHour).padStart(2, '0') + ':00 起'
      : '短期變動或處於低檔，等下一輪';
    return { ...base, action: '晚點再賣', reason };
  }

  const quantity = Math.max(1, Math.ceil(excess / 3));
  const net = Math.floor(price * 0.95) * quantity;
  if (net < gold) return null;
  if (trend.movement === 'fall' && trend.down && trend.supply >= 0.2 && !trend.rebound) {
    return { ...base, action: '考慮先賣一部分', priority: 2, direction: 'sell', immediate: true, quantity,
      reason: '連續下跌、掛量增加，照價賣出約收 ' + moneyText(net) };
  }
  if (price <= trend.low) {
    return { ...base, action: '晚點再賣', reason: '掛價在近期低檔，等下一輪確認是否回升' };
  }
  if (trend.movement !== 'fall' && price >= Math.max(trend.high, trend.median * 1.2)) {
    return { ...base, action: '高檔試掛', priority: 4, quantity,
      savings: Math.floor((price - trend.median) * 0.95) * quantity,
      reason: '先試售部分剩餘庫存，照價賣出約收 ' + moneyText(net) };
  }
  return null;
}

function vendorCandidates(snapshot, nameOf, vendorPrices, budget) {
  const picks = [];
  for (const [key, value] of Object.entries(vendorPrices)) {
    const id = Number(key);
    const [price, count] = snapshot.depth[id]?.[0] ?? [];
    const name = nameOf(id);
    if (!name || !(price > 0) || !(value > price) || price > budget) continue;
    const quantity = Math.min(count, Math.floor(budget / price), 20);
    const savings = (value - price) * quantity;
    if (savings < gold) continue;
    picks.push({ id, name, action: '買來賣 NPC', priority: 3, direction: 'vendor', immediate: true,
      price, limit: price, quantity, cost: price * quantity, savings, reason: '賣 NPC 可多收 ' + moneyText(savings) });
  }
  return picks.sort(compareRank);
}

export function alertRecommendations(snapshot, summary, input, raidPlan, now) {
  const trends = matchingAlertTrends(snapshot, summary);
  if (!trends || !fresh(snapshot.updatedAt, now, 3 * hour)) return null;
  const { owner, nameOf = () => undefined, character, brief } = input ?? {};
  const person = owner?.syndicator?.characters.find(row => row.slug === character);
  const knownInventory = person && fresh(owner.syndicator.at, now, 24 * hour) && Number.isSafeInteger(person.money);
  const vendorPrices = trends.vendorPrices ?? {};
  const picks = new Map();
  if (knownInventory) {
    const owned = ownerItems(person);
    const focused = person.level === 60 && owner.favorites?.character === character && owner.favorites.source === 'price-watch';
    const reserves = new Map();
    const supplies = raidNeeds(person.level, raidPlan, now);
    const mana = supplies.find(row => row.id === 13444);
    const alternatives = [];
    if (mana) {
      const reserve = (owned.get(13444) ?? 0) + (owned.get(13443) ?? 0);
      const shortage = Math.max(0, mana.quantity - reserve);
      mana.family = '團本法力藥水';
      mana.need = shortage;
      if (!focused) alternatives.push({ ...mana, id: 13443, name: '超強法力藥水',
        quantity: mana.quantity, reason: '極效法力藥水的低階替代，回魔較少' });
    }
    const personal = [...(brief?.buy ?? []), ...(brief?.watch ?? [])].filter(row => personalCategories.has(row.category));
    const levelRows = personal.filter(row => row.need > 0).map(row => ({ id: row.id, name: row.name, available: true, reason: row.purpose, family: row.family,
        quantity: (owned.get(row.id) ?? 0) + Math.min(row.need, row.batch ?? row.need),
        limit: row.vendorCopper,
      craftCost: Math.floor(Date.parse(row.at) / 60000) === Math.floor(Date.parse(snapshot.updatedAt) / 60000)
        ? row.craftCost : null }));
    // The focused list already reports the chosen upgrades at their individual price ceilings.
    const upgrades = focused ? [] : upgradeCandidates(owner, person, now).map(row => {
      const localized = nameOf(row.id);
      const name = localized && !localized.startsWith('[') ? localized : row.name.replace(/^\[(.*)\]$/u, '$1');
      return { ...row, name };
    });
    const raidGear = !focused && person.classId === 2 ? equipment.filter(row => !upgrades.some(gear => gear.id === row.id))
      .map(row => ({ ...row, available: false, quantity: 1, reason: row.role })) : [];
    const idsByName = new Map();
    if (person.routeNeeds?.length) {
      const ids = new Set([...Object.keys(trends.items).map(Number), ...owned.keys()]);
      for (const id of ids) {
        const name = nameOf(id);
        if (name) idsByName.set(name, idsByName.has(name) ? null : id);
      }
    }
    const route = (person.routeNeeds ?? []).filter(([name]) => idsByName.get(name))
      .map(([name, quantity, limit]) => ({ id: idsByName.get(name), name, quantity,
        limit, available: true, reason: '目前鍛造路線缺料' }));
    for (const row of [...personal, ...supplies, ...alternatives, ...route]) {
      reserves.set(row.id, Math.max(reserves.get(row.id) ?? 0, row.target ?? row.quantity));
    }

    const candidates = [...supplies, ...alternatives, ...upgrades, ...levelRows, ...route, ...raidGear];
    let budget = Math.floor(person.money * 0.15);
    const scored = candidates.map(row => buyCandidate(snapshot, trends.items, owned, row, budget, now)).filter(Boolean).sort(compareRank);
    const usedFamilies = new Set();
    for (const row of scored) {
      if (picks.has(row.id) || (row.family && usedFamilies.has(row.family)) || (row.cost ?? 0) > budget) continue;
      picks.set(row.id, row);
      if (row.cost) {
        if (row.family) usedFamilies.add(row.family);
        budget -= row.cost;
      }
    }

    // Sell what every character holds, keeping the main character's reserves for the active route
    // or other uses present in the personal brief.
    const held = holdings(owner.syndicator.characters);
    for (const [id, count] of held.totals) {
      if (picks.has(id)) continue;
      const row = sellCandidate(id, count, reserves.get(id) ?? 0, snapshot, trends.items, nameOf(id), vendorPrices);
      if (row) picks.set(id, { ...row, where: held.where.get(id) });
    }
    for (const row of vendorCandidates(snapshot, nameOf, vendorPrices, budget)) {
      if (picks.has(row.id) || row.cost > budget) continue;
      picks.set(row.id, row);
      budget -= row.cost;
    }
  }

  const rows = [...picks.values()].sort(compareRank).map(row => ({
    ...row, key: 'market/' + row.direction + '/' + row.id, text: rowText(row, now),
  }));
  return { at: trends.updatedAt, knownInventory: !!knownInventory, rows };
}
