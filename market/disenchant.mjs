// A yield consists of Auctionator triples: chance (%), number of units, material ID.
export function disenchantValue(outcomes, depth, conversions) {
  let total = 0;
  for (let i = 0; i < outcomes.length; i += 3) {
    const [chance, quantity, material] = outcomes.slice(i, i + 3);
    if (!chance) continue;
    let price = depth[material]?.[0]?.[0];
    if (!(price > 0)) return null;
    const greater = depth[conversions[material]]?.[0]?.[0];
    if (greater > 0 && price * 3 > greater) price = Math.floor(greater / 3);
    total += chance * quantity * price;
  }
  return Math.floor(total / 100);
}

export function rankDisenchants(catalog, depth) {
  const values = catalog.yields.map(outcomes => disenchantValue(outcomes, depth, catalog.conversions));
  const rows = [];
  for (const [id, name, quality, rule] of catalog.gear) {
    const lowest = depth[id]?.[0];
    const value = values[rule];
    if (!lowest || value == null) continue;
    const [price, count] = lowest;
    rows.push({ id, name, quality, price, count, value, spread: value - price });
  }
  return rows.sort((a, b) => b.spread - a.spread || a.id - b.id);
}
