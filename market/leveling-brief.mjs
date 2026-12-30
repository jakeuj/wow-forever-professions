import { guide, weapons, gearAlternatives, questNotes } from './leveling-guide.mjs';
import { gearCost } from './gear-cost.mjs';
import { supplyOptions } from './leveling-supplies.mjs';
import { shoppingText } from './tools.mjs';
import { priceAt } from './model.mjs';
import { take } from '../waylaid/optimizer.mjs';

export function ownerCharacter(owner) {
  return owner?.professions?.character ?? owner?.gear?.character ?? owner?.favorites?.character;
}

const HOUR = 3600000;
export function quantile(sorted, share) {
  const pos = (sorted.length - 1) * share;
  return sorted.length ? Math.round(sorted[Math.floor(pos)] + (sorted[Math.ceil(pos)] - sorted[Math.floor(pos)]) * (pos % 1)) : null;
}

export function historyOf(record, id, now) {
  const end = Math.floor(now / HOUR);
  const series = record?.items?.[id]?.[1] || [];
  const hours = (record?.hours || []).filter(h => h >= (record.hourlyFrom ?? 0) && h >= end - 168 && h < end);
  const daily = new Map();
  const prices = [];
  for (const hour of hours) {
    const p = priceAt(series, hour);
    if (!(p > 0)) continue;
    prices.push(p);
    const day = Math.floor((hour + 8) / 24);
    const list = daily.get(day) || [];
    list.push(p);
    daily.set(day, list);
  }
  prices.sort((a, b) => a - b);
  const dailyMedians = [...daily].map(([day, list]) => [day, quantile(list.sort((a, b) => a - b), 0.5)]);
  return { low: quantile(prices, 0.25), median: quantile(prices, 0.5), days: daily.size,
    samples: prices.length, observed: hours.length, pricesSeen: new Set(prices).size, dailyMedians };
}

function holdings(person) {
  const counts = new Map();
  for (const part of ['bags', 'bank', 'mail', 'equipped']) {
    for (const [id, count] of person?.[part] || []) counts.set(id, (counts.get(id) || 0) + count);
  }
  return id => counts.get(id) || 0;
}

function gearEntries(spec, level, completed) {
  const entries = [];
  for (const slot of spec?.slots || []) {
    for (const row of [...slot.now, ...slot.later]) {
      if (row.req > level + 3 || !(row.gain > 0)) continue;
      const alternatives = gearAlternatives.filter(a => level >= a.from && level <= a.to && slot.slot.includes(a.slot) && !completed.has(a.questId));
      entries.push({ ...row, category: '裝備', target: 1, family: slot.slot, search: row.search || row.name,
        baseline: slot.owned, level: row.req, alternatives, craftOptions: slot.crafts,
        nextUpgradeLevel: slot.later.filter(later => later.req > Math.max(level, row.req) && later.score > row.score)
          .map(later => later.req).sort((a, b) => a - b)[0] ?? null, purpose: slot.slot + '提升 ' + row.gain + ' ' + spec.unit,
        check: row.gain < Math.max(2, slot.baseline * 0.05) ? '提升幅度小，先用現有裝備' : row.bonus?.length ? '需重新核對同詞綴掛單與歷史價' : alternatives.some(a => a.score >= row.score) ? '附近有更強或同級的任務獎勵，先比取得時間' : null });
    }
  }
  return entries;
}

export function levelingBrief({ record, pick, now = Date.now(), owner, character, level, category = '全部',
  zone = '', stars = [], nameOf = id => String(id), vendorSellOf = () => null, done = [], privateView = false }) {
  const person = owner?.syndicator?.characters.find(p => p.slug === character);
  const part = key => character && owner?.[key]?.character === character ? owner[key] : null;
  const specs = part('gear')?.specs;
  level ??= person?.level ?? specs?.prot?.level ?? specs?.ret?.level ?? 40;
  const focused = level === 60 && part('favorites')?.source === 'price-watch';
  const books = part('professions')?.skills;
  const learned = new Set(Object.values(books || {}).flatMap(p => p.known));
  const completed = new Set(part('quests')?.completed || []);
  const held = holdings(person);
  const favorites = part('favorites')?.items || stars;
  const compareAt = new Map(favorites.filter(f => !f.suffix && !f.petSpeciesID).map(f => [f.id, f]));
  const starred = new Set(favorites.filter(f => !f.suffix && !f.petSpeciesID).map(f => f.id));
  const plans = (focused ? [specs?.prot, specs?.holy] : [specs?.ret]).filter(s => s?.level === level);
  const entries = focused && ['全部', '星號', '裝備'].includes(category) ? [] : [...guide];
  for (const plan of plans) {
    for (const row of gearEntries(plan, level, completed)) {
      if (focused) {
        if (!starred.has(row.id) || row.bonus?.length || entries.some(e => e.id === row.id)) continue;
        const purpose = compareAt.get(row.id).purpose;
        row.purpose = purpose ? purpose + '，提升 ' + row.gain + ' ' + plan.unit : plan.label + row.purpose;
        row.family = plan.label + '/' + row.family;
      }
      entries.push(row);
    }
  }
  for (const [id, name, req, dps] of focused ? [] : weapons) {
    if (req > level + 3 || req < level - 5 || entries.some(e => e.id === id)) continue;
    entries.push({ id, name, category: '裝備', level: req, target: 1, purpose: '雙手武器，每秒傷害 ' + dps,
      check: '需要比對身上裝備、自製武器及任務獎勵' });
  }
  const baseIds = new Set(entries.map(e => e.id));
  for (const f of favorites) {
    if (baseIds.has(f.id) && !f.suffix && !f.petSpeciesID) continue;
    entries.push({ id: f.id, name: f.name || nameOf(f.id), suffix: f.suffix, itemLevel: f.itemLevel, favoriteObservation: f,
      category: '星號', target: focused ? held(f.id) + f.need : 1, purpose: f.purpose || '個人收藏追價',
      check: focused ? null : '尚未指定採買用途' });
  }
  const familyOwned = new Map();
  for (const g of guide.filter(e => e.family && (!e.level || e.level <= level))) {
    familyOwned.set(g.family, (familyOwned.get(g.family) || 0) + held(g.id));
  }
  const rows = [];
  for (const entry of entries) {
    if (category !== '全部' && category !== entry.category && !(category === '星號' && starred.has(entry.id))) continue;
    if (entry.level > level + (entry.category === '裝備' ? 3 : 0)) continue;
    const starView = category === '星號';
    if (!starView && completed.has(entry.questId)) continue;
    const skill = books?.[entry.profession];
    const unavailable = books && entry.profession && (!skill || skill.skill < entry.skill);
    const known = learned.has(entry.recipe) || (entry.cap && skill?.cap >= entry.cap);
    if (!starView && (unavailable || known)) continue;
    const owned = held(entry.id);
    const stock = familyOwned.get(entry.family) ?? owned;
    const need = stock < (entry.restockBelow ?? entry.target) ? entry.target - stock : 0;
    const hist = historyOf(record, entry.id, now);
    const quote = pick(entry.id);
    const levels = quote.ladder || [];
    const [low = null, units = 0] = levels[0] || [];
    const limit = (focused && compareAt.get(entry.id)?.maxCopper)
      || (hist.low === null ? null : Math.min(hist.low, entry.vendorCopper ?? Infinity));
    let check = entry.check;
    if (known) check = '已學';
    if (unavailable) check = '未達專業門檻';
    if (completed.has(entry.questId)) check = '任務已完成';
    if (entry.recipe && !books) check = '需確認已學配方與技能';
    if (privateView && (!person || !Number.isFinite(person.money))) check = '角色庫存或金額待同步';
    if (entry.category === '裝備' && !plans.length) check = '需要更新裝備比較';
    if (entry.level > level) check = '再升 ' + (entry.level - level) + ' 級可穿';
    if (entry.suffix || entry.bonus?.length) check = '底名行情僅供參考，需核對同詞綴';
    const rare = levels.length === 1 && units === 1 && hist.pricesSeen < 3;
    const fresh = Date.parse(quote.at) <= now + 60000 && now - Date.parse(quote.at) < 3 * HOUR;
    let reason = check;
    if (!need) reason = '庫存已足';
    else if (!fresh || quote.unreadable) reason = '行情待更新';
    else if (!low) reason = '目前無掛單';
    else if (quote.depthUnknown) reason = '只有最低價與總量，價階待確認';
    else if (hist.days < 3 || hist.samples < 12) reason = '有貨歷史樣本不足';
    else if (rare) reason = '單件稀有掛單，歷史價格變化有限';
    else if (low > limit) reason = entry.vendorCopper < low ? 'NPC 較便宜' : '等價格回落';
    const craft = entry.craft;
    let craftCost = null;
    if (craft && learned.has(craft.recipe)) {
      const lines = craft.reagents.map(([id, n]) => {
        const q = pick(id);
        return q.depthUnknown || q.unreadable ? null : take(q.ladder, 0, n);
      });
      if (lines.every(Boolean)) craftCost = lines.reduce((sum, l) => sum + l.cost, 0);
      if (need && low && craftCost !== null && craftCost < low) reason = '自製材料較便宜';
    }
    const craftedUpgrades = (entry.craftOptions || []).filter(c => c.level <= Math.max(level, entry.level)).map(c => {
      const parts = c.reagents.map(([id, n]) => {
        const q = pick(id);
        return q.depthUnknown || q.unreadable ? null : take(q.ladder, 0, n);
      });
      return { name: c.name, score: c.score, level: c.level,
        fullCost: parts.every(Boolean) ? parts.reduce((sum, p) => sum + p.cost, 0) : null };
    }).sort((a, b) => b.score - a.score);
    if (!reason && craftedUpgrades.some(c => c.score >= entry.score && c.fullCost !== null && c.fullCost <= low)) {
      reason = '自製同部位裝備更划算';
    }
    const limitUnits = levels.filter(([p]) => limit !== null && p <= limit).reduce((n, [, q]) => n + q, 0);
    const available = reason ? 0 : limitUnits;
    const quantity = Math.min(need, entry.batch ?? need, available);
    const fill = take(levels, 0, quantity);
    const { craftOptions, ...details } = entry;
    const gear = entry.category === '裝備' ? gearCostForEntry(entry, quote, fresh ? low : null, now, vendorSellOf) : {};
    rows.push({ ...details, ...gear, craftedUpgrades, search: entry.search || entry.name, starred: starred.has(entry.id) || Boolean(entry.favoriteObservation), owned, need,
      favoriteObservation: entry.favoriteObservation || compareAt.get(entry.id),
      low, units, limitUnits: quote.depthUnknown ? null : limitUnits, depthUnknown: Boolean(quote.depthUnknown), next: levels[1] ?? null, limit, history: hist, quantity, total: fill?.cost ?? 0, craftCost,
      hourly: entry.minutes && low ? Math.ceil(low * 60 / entry.minutes) : null,
      status: reason || '可買', source: quote.source, at: quote.at });
  }
  const priority = { '救急': 0, '料理': 1, '裝備': 2, '營地': 3, '藥劑': 4, '圖紙工具': 5, '任務備料': 6 };
  const order = (a, b) => (priority[a.category] ?? 7) - (priority[b.category] ?? 7)
    || (a.category === '裝備' && b.category === '裝備' ? b.gain / b.low - a.gain / a.low : 0)
    || (a.category === '任務備料' && b.category === '任務備料' ? Number(a.zone !== zone) - Number(b.zone !== zone)
      || (questNotes.find(q => q.id === a.questId)?.minimumLevel ?? 60) - (questNotes.find(q => q.id === b.questId)?.minimumLevel ?? 60) : 0)
    || (a.hourly ?? a.low ?? Infinity) - (b.hourly ?? b.low ?? Infinity);
  rows.sort(order);
  let cash = person?.money ?? Infinity;
  const bought = new Set();
  const buy = [];
  for (const row of rows.filter(r => r.quantity)) {
    const family = row.family || row.id;
    if (bought.has(family)) row.status = '同用途替代';
    else if (row.category === '任務備料' && row.total > cash * 0.05) row.status = '遠期材料先留現金';
    else if (row.category === '裝備' && row.total > cash * 0.15) row.status = '升級費用超過現金的 15%';
    else if (row.total > cash) row.status = '超出本次可用金額';
    else if (buy.length >= 5) row.status = '其他到價項目';
    else {
      buy.push(row);
      bought.add(family);
      cash -= row.total;
      continue;
    }
    row.quantity = row.total = 0;
  }
  const supplyPick = id => {
    const q = pick(id);
    const age = now - Date.parse(q.at);
    return age >= -60000 && age < 3 * HOUR ? q : { ladder: [], unreadable: true };
  };
  const supplies = ((!focused && category === '全部') || ['木箱', '令狀'].includes(category))
    ? supplyOptions({ level, zone, held, pick: supplyPick, nameOf, done, money: person?.money }) : null;
  const watch = rows.filter(r => r.status !== '可買').sort((a, b) => {
    const priority = r => r.status === '庫存已足' || r.status === '已學' ? 3 : r.starred && r.low > r.limit && r.limit ? 0 : r.low ? 1 : 2;
    return priority(a) - priority(b) || order(a, b);
  });
  return { level, category, zone, buy, watch, supplies,
    // recipe 是 Battle.net 角色專業的 known_recipes ID，學過的訓練項目不再提醒。
    training: focused ? [] : [
      { profession: '採礦', skill: 250, name: '熔煉瑟銀', recipe: 8796, location: '奧格瑪榮譽谷，馬卡魯（73, 27）', source: '訓練師' },
      { profession: '採礦', skill: 20, name: '磁石', recipe: 52643, location: '採礦訓練師', source: '訓練師' },
    ].filter(r => !learned.has(r.recipe)),
    quests: focused ? [] : questNotes.filter(q => !completed.has(q.id)), inventoryAt: owner?.syndicator?.at ?? null,
    gearAt: plans[0]?.characterData?.at ?? null, weightsSource: focused
      ? plans.map(s => s.label + ' ' + s.weightsSource).join('、') : plans[0]?.weightsSource ?? null,
    professionsAt: part('professions')?.at ?? null, questsAt: part('quests')?.at ?? null,
    favoritesAt: part('favorites')?.at ?? null, favoritesCount: favorites.length, ...(category === '星號' ? { favorites } : {}), historyAt: record?.updatedAt ?? null,
    shopping: shoppingText(focused ? '坦補採買' : '練功採買', buy.map(r => ({ name: r.search, quantity: r.quantity }))) };
}

function gearCostForEntry(entry, quote, low, now, vendorSellOf) {
  const bonus = entry.bonus?.length > 0;
  const vendorSell = bonus && entry.vendorSellCopper != null
    ? entry.vendorSellCopper : vendorSellOf(entry.id) ?? entry.vendorSellCopper;
  if (!bonus) return gearCost(quote.unreadable ? null : low, vendorSell);

  // The quoted ladder is for the base item. A suffix price must be from a verified
  // offer that is at least as recent, and cannot be below the latest base price.
  const at = Date.parse(entry.priceAt);
  const current = low && !quote.unreadable && at >= Date.parse(quote.at) && at <= now + 60000 && now - at < 3 * HOUR;
  return gearCost(current && entry.priceCopper >= low ? entry.priceCopper : null, vendorSell);
}
