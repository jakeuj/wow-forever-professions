// Auctionator stores triples of relative weight, quantity and material ID.
function priceOutcomes(outcomes, depth, conversions, mode) {
  const details = [];
  let totalWeight = 0;
  let weightedValue = 0;
  for (let i = 0; i < outcomes.length; i += 3) {
    const [weight, quantity, material] = outcomes.slice(i, i + 3);
    if (!weight) continue;
    let price = depth[material]?.[0]?.[0];
    if (!(price > 0)) return null;
    const greater = depth[conversions[material]]?.[0]?.[0];
    if (greater > 0 && price * 3 > greater) price = Math.floor(greater / 3);
    const gross = quantity * price;
    const value = mode === 'sale' ? Math.floor(gross * 95 / 100) : gross;
    details.push({ material, quantity, weight, value });
    totalWeight += weight;
    weightedValue += weight * value;
  }
  if (!totalWeight) return null;
  const average = weightedValue / totalWeight;
  // Repeating thirds in the source can put an exact copper just below an integer.
  const value = Math.floor(average + Number.EPSILON * average);
  return { value, totalWeight, details };
}

export function disenchantValue(outcomes, depth, conversions, mode = 'use') {
  return priceOutcomes(outcomes, depth, conversions, mode)?.value ?? null;
}

export function rankDisenchants(catalog, depth, mode = 'use') {
  const rules = catalog.yields.map(outcomes => priceOutcomes(outcomes, depth, catalog.conversions, mode));
  const rows = [];
  for (const [id, name, quality, rule] of catalog.gear) {
    const lowest = depth[id]?.[0];
    const estimate = rules[rule];
    if (!lowest || !estimate) continue;
    const [price, count] = lowest;
    const { value, totalWeight } = estimate;
    let breakEvenWeight = 0;
    const details = estimate.details.map(({ material, quantity, weight, value }) => {
      if (value >= price) breakEvenWeight += weight;
      return { material, quantity, probability: weight / totalWeight, value, spread: value - price };
    });
    rows.push({ id, name, quality, price, count, value, spread: value - price,
      breakEvenRate: breakEvenWeight / totalWeight, details });
  }
  return rows.sort((a, b) => b.spread - a.spread || a.id - b.id);
}
