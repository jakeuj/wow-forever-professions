// Craft profit on the Horde auction house, the same sums as the skill's craft_profit.py:
//   profit = product's lowest buyout × output × 0.95 (AH cut) − reagents
// Reagents are bought up the listing ladder until an unlimited NPC offer is cheaper; the rest
// comes from the NPC. A product with listings is tradable, so bind-on-pickup needs no lookup.
// Listing deposits are not counted.

export const CUT = 0.95;
export const THIN = 2; // this many units or fewer: one seller can hold the price up
export const BELOW_COST = 0.25; // share of the window's hours the lowest buyout sat under cost
export const MIN_PROFIT = 10_000; // 1 gold

// Python's round(): halves go to the even neighbour.
export function roundHalfEven(value) {
  const rounded = Math.round(value);
  return Math.abs(value % 1) === 0.5 && rounded % 2 !== 0 ? rounded - 1 : rounded;
}

// [copper, units] for up to qty units from [[unit price, units]], stopping at prices >= cap.
export function ladder(levels, qty, cap = null) {
  let cost = 0;
  let got = 0;
  for (const [price, units] of levels ?? []) {
    if (cap !== null && price >= cap) break;
    const take = Math.min(qty - got, units);
    cost += take * price;
    got += take;
    if (got === qty) break;
  }
  return [cost, got];
}

// [copper, source] for qty units: listings first, an NPC offer [copper, pack, vendor] once
// cheaper; [null, '無貨'] when neither covers them.
export function reagentCost(qty, levels, offer = null) {
  const unit = offer ? offer[0] / offer[1] : null;
  const [cost, got] = ladder(levels, qty, unit);
  if (got === qty) return [cost, 'AH'];
  if (offer) return [cost + (qty - got) * unit, got ? 'AH+NPC' : 'NPC'];
  return [null, '無貨'];
}

// The lowest buyout in force each hour after since up to now (auctions.json change points),
// sold-out and unseen hours left out.
export function priceWindow(series, since, now) {
  let current = 'absent';
  for (const [when, price] of series) {
    if (when > since) break;
    current = price;
  }
  const points = series.filter(([when]) => since < when && when <= now);
  const prices = [];
  let next = 0;
  for (let hour = since + 1; hour <= now; hour++) {
    while (next < points.length && points[next][0] <= hour) current = points[next++][1];
    if (Number.isInteger(current)) prices.push(current);
  }
  return prices;
}

// One recipe priced against a ladder map {item id: [[price, units]]}; supplies are the recipe
// library's NPC offers {item id: [copper, pack, vendor]}; history the product's hourly lows.
export function priceRecipe(recipe, depth, supplies, history = []) {
  const output = recipe.output || 1;
  const mats = [];
  const missing = [];
  let cost = 0;
  for (const [id, qty] of recipe.reagents) {
    const [copper, source] = reagentCost(qty, depth[id], supplies[id] ?? null);
    mats.push({ id, qty, cost: copper, source });
    if (copper === null) missing.push(id);
    else cost += copper;
  }
  const product = recipe.product ?? null;
  const listing = (product && depth[product]) || [];
  const low = listing.length ? listing[0][0] : null;
  const units = listing.reduce((total, [, count]) => total + count, 0);
  const complete = !missing.length;
  const row = { name: recipe.name, product, output, learn: recipe.learn ?? null, mats, missing,
    cost: complete ? cost : null, low, units,
    profit: complete && low ? roundHalfEven(low * output * CUT - cost) : null,
    low7: history.length ? Math.min(...history) : null, high7: history.length ? Math.max(...history) : null,
    belowCost: null, warnings: [] };
  if (missing.length) row.warnings.push('缺料');
  if (!product) row.warnings.push('成品不是物品');
  if (row.profit !== null && units <= THIN) row.warnings.push(`只有 ${units} 件掛單`);
  if (row.profit !== null && history.length) {
    row.belowCost = history.filter(price => price * output * CUT < cost).length / history.length;
    if (row.belowCost >= BELOW_COST) row.warnings.push(`期間 ${Math.round(row.belowCost * 100)}% 的時間低於成本`);
  }
  return row;
}

// Every library recipe (crafting-leveling/auto-recipes.json) whose product is listed and whose
// reagents can all be bought, netting at least minProfit, best first. record is auctions.json.
export function profitableCrafts({ library, depth, record, nameOf = () => null, minProfit = MIN_PROFIT,
  days = 7, limit = 300 }) {
  const now = record?.hours?.at(-1);
  const since = Number.isInteger(now) ? now - Math.round(days * 24) : null;
  const rows = [];
  for (const [profession, { recipes = {} } = {}] of Object.entries(library.professions ?? {})) {
    for (const recipe of Object.values(recipes)) {
      if (!Number.isSafeInteger(recipe.battle_net_recipe_id) || !recipe.product || !recipe.reagents?.length) continue;
      const series = record?.items?.[recipe.product]?.[1] ?? [];
      const history = since !== null && series.length ? priceWindow(series, since, now) : [];
      const row = priceRecipe(recipe, depth, library.supplies ?? {}, history);
      if (row.profit === null || row.profit < minProfit) continue;
      rows.push({ recipe: recipe.battle_net_recipe_id, profession, product: row.product,
        name: nameOf(row.product) || recipe.name, output: row.output, cost: Math.round(row.cost),
        low: row.low, units: row.units, profit: row.profit, low7: row.low7, high7: row.high7,
        belowCost: row.belowCost === null ? null : Math.round(row.belowCost * 1000) / 1000 });
    }
  }
  return rows.sort((a, b) => b.profit - a.profit || a.recipe - b.recipe).slice(0, limit);
}

// The rows a character can make: known holds Battle.net recipe ids. Thin listings and products
// that often sat under cost are counted apart, as the skill's "有價無市" rule says.
export function knownCrafts(crafts, known) {
  const mine = (crafts?.rows ?? []).filter(row => known.has(row.recipe));
  const doubtful = row => row.units <= THIN || (row.belowCost ?? 0) >= BELOW_COST;
  return { picks: mine.filter(row => !doubtful(row)), doubtful: mine.filter(doubtful) };
}
