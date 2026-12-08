import { priceAt } from './model.mjs';

// A material needs a day's worth of hourly samples before its recent price can cap the current one.
const RECENT_HOURS = 168;
const MIN_RECENT_SAMPLES = 24;

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  return Math.round((sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2);
}

function recentListings(record, ids, span, minSamples, summarize) {
  const hours = record?.hours ?? [];
  const last = hours.at(-1);
  if (!Number.isSafeInteger(last)) return {};
  const window = hours.filter(hour => hour >= (record.hourlyFrom ?? 0) && hour > last - span);
  const recent = {};
  for (const id of ids) {
    const series = record.items?.[id]?.[1];
    if (!series) continue;
    const prices = window.map(hour => priceAt(series, hour)).filter(price => price > 0);
    if (prices.length >= minSamples) recent[id] = summarize(prices);
  }
  return recent;
}

// Median of the official hourly lowest buyouts over seven days (or `hours`), with gaps excluded.
export function recentListingMedians(record, ids = Object.keys(record?.items ?? {}),
  { hours = RECENT_HOURS, minSamples = MIN_RECENT_SAMPLES } = {}) {
  return recentListings(record, ids, hours, minSamples, median);
}

// The price the cheapest fifth of those hours reached. A lone overpriced ask that sits unsold
// lifts the median of a thin market but not this, so a normal price never looks like a bargain.
export function recentListingLows(record, ids = Object.keys(record?.items ?? {}),
  { hours = RECENT_HOURS, minSamples = MIN_RECENT_SAMPLES, share = 0.2 } = {}) {
  return recentListings(record, ids, hours, minSamples, prices => {
    const sorted = prices.slice().sort((a, b) => a - b);
    return sorted[Math.floor((sorted.length - 1) * share)];
  });
}

export function recentMaterialPrices(record, catalog) {
  const materials = new Set();
  for (const outcomes of catalog.yields) {
    for (let i = 2; i < outcomes.length; i += 3) materials.add(outcomes[i]);
  }
  for (const material of [...materials]) {
    if (catalog.conversions[material]) materials.add(catalog.conversions[material]);
  }
  return recentListingMedians(record, materials);
}

// The lower of the current lowest buyout and the recent typical price.
function unitPrice(id, depth, recent) {
  const lowest = depth[id]?.[0]?.[0];
  if (!(lowest > 0)) return null;
  const typical = recent[id];
  return typical > 0 && typical < lowest ? { price: typical, capped: true } : { price: lowest, capped: false };
}

// Auctionator stores triples of relative weight, quantity and material ID.
function priceOutcomes(outcomes, depth, conversions, mode, recent) {
  const details = [];
  let totalWeight = 0;
  let weightedValue = 0;
  for (let i = 0; i < outcomes.length; i += 3) {
    const [weight, quantity, material] = outcomes.slice(i, i + 3);
    if (!weight) continue;
    const unit = unitPrice(material, depth, recent);
    if (!unit) return null;
    let { price, capped } = unit;
    const greater = unitPrice(conversions[material], depth, recent);
    if (greater && price * 3 > greater.price) {
      price = Math.floor(greater.price / 3);
      capped = greater.capped;
    }
    const gross = quantity * price;
    const value = mode === 'sale' ? Math.floor(gross * 95 / 100) : gross;
    details.push({ material, quantity, weight, value, capped });
    totalWeight += weight;
    weightedValue += weight * value;
  }
  if (!totalWeight) return null;
  const average = weightedValue / totalWeight;
  // Repeating thirds in the source can put an exact copper just below an integer.
  const value = Math.floor(average + Number.EPSILON * average);
  return { value, totalWeight, details };
}

export function disenchantValue(outcomes, depth, conversions, mode = 'use', recent = {}) {
  return priceOutcomes(outcomes, depth, conversions, mode, recent)?.value ?? null;
}

// `recent` comes from recentMaterialPrices. Without it, materials are valued at the current lowest buyout.
export function rankDisenchants(catalog, depth, mode = 'use', recent = {}) {
  const rules = catalog.yields.map(outcomes => priceOutcomes(outcomes, depth, catalog.conversions, mode, recent));
  const rows = [];
  for (const [id, name, quality, rule] of catalog.gear) {
    const lowest = depth[id]?.[0];
    const estimate = rules[rule];
    if (!lowest || !estimate) continue;
    const [price, count] = lowest;
    const { value, totalWeight } = estimate;
    let breakEvenWeight = 0;
    const details = estimate.details.map(({ material, quantity, weight, value, capped }) => {
      if (value >= price) breakEvenWeight += weight;
      const detail = { material, quantity, probability: weight / totalWeight, value, spread: value - price };
      return capped ? { ...detail, capped } : detail;
    });
    rows.push({ id, name, quality, price, count, value, spread: value - price,
      breakEvenRate: breakEvenWeight / totalWeight, details });
  }
  return rows.sort((a, b) => b.spread - a.spread || a.id - b.id);
}
