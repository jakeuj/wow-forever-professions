import { priceAt } from '../model.mjs';
import { buyFromDepth, currentDepth, quoteLifetime } from '../quotes.mjs';

// Camp stations the crafter works beside. Battle.net recipes leave them out, so their price is added separately.
export const stations = { 279955: '主熔爐', 279945: '縫紉機', 279959: '織布機' };

// Public, tradable items only. A player can track a subset with ?items=id.id…
// The last field is the station ID.
export const gear = [
  [22383, '聖劍', 'both', '主手', 'inv_sword_51', '鑄劍大師', 279955],
  [14552, '牢獄肩甲', 'prot', '肩部', 'inv_shoulder_20'],
  [18511, '移形披風', 'prot', '背部', 'inv_misc_cape_20', '元素製皮', 279945],
  [12620, '魔法瑟銀頭盔', 'prot', '頭部', 'inv_helmet_02', '護甲鍛造師', 279955],
  [23203, '熱情聖契', 'prot', '聖物', 'inv_relics_libramoftruth'],
  [279262, '長青盾牌', 'holy', '副手', 'inv_shield_1h_raidhyjalc60_d_01', '鍛造', 279955],
  [18510, '野性之皮', 'holy', '背部', 'inv_misc_cape_01', '製皮', 279945],
  [252561, '生命頭冠', 'holy', '頭部', 'inv_helmet_32', '製皮', 279945],
  [1443, '凱威恩的珠寶護符', 'holy', '頸部', 'inv_jewelry_amulet_01'],
  [18405, '大法師腰帶', 'holy', '腰部', 'inv_belt_31', '裁縫', 279959],
  [19050, '木喉襯肩', 'holy', '肩部', 'inv_shoulder_19', '裁縫', 279959],
  [250600, '殉難者腿鎧', 'holy', '腿部', 'inv_pants_plate_21', '鍛造', 279955],
  [250601, '救贖胸甲', 'holy', '胸部', 'inv_chest_plate09', '鍛造', 279955],
  [16722, '光鑄護腕', 'quest', '手腕', 'inv_bracer_14'],
  [16723, '光鑄腰帶', 'quest', '腰部', 'inv_belt_11'],
  [16724, '光鑄護手', 'quest', '手部', 'inv_gauntlets_19'],
].map(([id, name, spec, slot, icon, profession, station]) => ({ id, name, spec, slot, icon, profession, station }));

export function matchesSpec(item, spec) {
  if (spec === 'craft') return Boolean(item.profession);
  return spec === 'all' || item.spec === spec || (item.spec === 'both' && ['prot', 'holy'].includes(spec));
}

export function marketSources(snapshot, archive, now = Date.now()) {
  const record = archive?.region === 'tw' && archive.ruleset === 1 && archive.house === 113
    && archive.hours?.length && archive.items ? archive : null;
  const stamp = Date.parse(record?.updatedAt);
  const fresh = stamp <= now && now - stamp < quoteLifetime;
  const depth = currentDepth(snapshot, now);
  // The archive contains the minimum and total supply, but no price ladder.
  // Never compare a fresh item with materials quoted from an older batch.
  if (fresh && (!depth || stamp > Date.parse(depth.updatedAt))) {
    return { record, latest: record, depth: null };
  }
  return { record, latest: null, depth };
}

export function listing({ latest, depth }, id) {
  if (latest) {
    const [units, series] = latest.items[id] ?? [0, []];
    const price = priceAt(series, latest.hours.at(-1));
    return { price: price || null, units: price ? units : 0, atPrice: price && units === 1 ? 1 : null };
  }
  const levels = depth?.depth[id];
  if (!depth || levels === null) return { price: null, units: null, atPrice: null };
  return { price: levels?.[0]?.[0] ?? null, atPrice: levels?.[0]?.[1] ?? null,
    units: (levels ?? []).reduce((sum, [, n]) => sum + n, 0) };
}

export function historyStats(record, id) {
  if (!record) return null;
  const end = record.hours.at(-1);
  const series = record.items[id]?.[1] ?? [];
  let best = null;
  for (const [hour, price] of series) {
    if (price > 0 && (!best || price < best.price)) best = { hour, price };
  }
  // Keep the last seven days on an hourly axis. A skipped scan is not a new observation.
  const observed = new Set(record.hours.filter(h => h > end - 168 && h >= (record.hourlyFrom ?? 0)));
  const points = Array.from({ length: 168 }, (_, index) => {
    const hour = end - 167 + index;
    const scanned = observed.has(hour);
    return { hour, scanned, price: scanned ? priceAt(series, hour) ?? null : null };
  });
  const prices = points.map(p => p.price).filter(p => p > 0).sort((a, b) => a - b);
  const middle = Math.floor(prices.length / 2);
  const median = prices.length ? (prices[middle] + prices[Math.floor((prices.length - 1) / 2)]) / 2 : null;
  const cheap = prices.length >= 24 ? prices[Math.ceil(prices.length / 4) - 1] : null;
  return { best, points, prices, observed: observed.size, low: prices[0] ?? null, median, cheap };
}

export function goldInput(value) {
  if (!/^\d{1,8}(?:\.\d{1,4})?$/u.test(value)) return null;
  return Math.round(Number(value) * 10000);
}

// Bind-on-pickup materials the artisan must already hold.
const boundMaterials = new Set([12753, 12662]);
const materialNames = { 12753: '暗影之皮', 12662: '惡魔符文', 274030: '延展自然精華' };

export function gearRecipes(library) {
  const recipes = new Map();
  for (const profession of Object.values(library.professions)) {
    for (const r of Object.values(profession.recipes)) {
      if (r.output !== 1 || !r.reagents?.length || !gear.some(item => item.id === r.product && item.profession)) continue;
      const materials = r.reagents.map(([id, quantity]) => ({
          id, quantity, name: materialNames[id] ?? library.items[id],
        bound: boundMaterials.has(id), vendor: library.supplies[id],
      }));
      recipes.set(r.product, { id: r.battle_net_recipe_id, materials });
    }
  }
  return recipes;
}

// One station, in copper. When none is listed, the seven-day median stands in for the price.
export function stationQuote(sources, id) {
  if (!id) return null;
  const { price } = listing(sources, id);
  const median = price ? null : historyStats(sources.record, id)?.median;
  return { id, name: stations[id], price: price ?? (median ? Math.ceil(median) : null), estimated: Boolean(median) };
}

// One piece, in copper. The artisan supplies any bind-on-pickup materials as part of their fee.
export function craftQuote(recipe, depth, fee, inventory = {}, station = 0) {
  const materials = recipe.materials.map(item => {
    const { id, quantity, vendor, bound } = item;
    if (bound) return { ...item, spent: 0, bought: 0, missing: 0 };
    const owned = Math.min(quantity, Math.max(0, Math.trunc(inventory[id]) || 0));
    const limit = vendor ? vendor[0] / vendor[1] : Infinity;
    const quote = buyFromDepth(depth, id, quantity - owned, limit);
    const npc = vendor ? quote.missing : 0;
    return { ...item, owned, npc, bought: quote.bought, missing: quote.missing - npc,
      spent: quote.spent + (npc ? Math.ceil(npc * limit) : 0) };
  });
  const subtotal = materials.reduce((sum, item) => sum + item.spent, 0);
  const missing = materials.some(item => item.missing > 0);
  const supplies = subtotal + station;
  const total = missing || fee == null ? null : supplies + fee;
  return { materials, subtotal, supplies, total, missing };
}
