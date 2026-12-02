import { priceAt } from './model.mjs?v=20261201-scan-first';

export const auctionDataUrl = 'https://raw.githubusercontent.com/jakeuj/wow-forever-professions/refs/heads/auction-data/';
const hourMs = 3600e3;
const hoursPerWindow = 6;
const minimumSamples = 5;
const minimumGain = 0.25;
const minimumCopper = 500;
const stackSize = 20;

export function riserPriceText(copper) {
  if (copper >= 10000) return `${(copper / 10000).toFixed(2)} 金`;
  if (copper >= 100) return `${(copper / 100).toFixed(2)} 銀`;
  return `${Number(copper.toFixed(1))} 銅`;
}

function windows(hour) {
  const endingAt = end => Array.from({ length: hoursPerWindow }, (_, index) => end - hoursPerWindow + 1 + index);
  return { recent: endingAt(hour), baseline: endingAt(hour - 24) };
}

function dayAt(hour) {
  return new Date((hour + 8) * hourMs).toISOString().slice(0, 10);
}

export async function loadRiserHours(record, readDay) {
  const hour = record.hours.at(-1);
  if (!Number.isSafeInteger(hour)) throw new Error('官方快照尚未建立。');
  const { recent, baseline } = windows(hour);
  const dates = [...new Set([...baseline, ...recent].map(dayAt))];
  const files = await Promise.all(dates.map(readDay));
  return files.flatMap(text => text.trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line)));
}

function median(values) {
  const prices = values.filter(price => Number.isFinite(price) && price > 0).sort((a, b) => a - b);
  if (prices.length < minimumSamples) return null;
  const middle = Math.floor(prices.length / 2);
  return prices.length % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2;
}

function roseEnough(price, baseline, gain = minimumGain) {
  return baseline > 0 && price - baseline >= minimumCopper && price >= baseline * (1 + gain);
}

const byGain = (a, b) => b.gain - a.gain || (b.price - b.baseline) - (a.price - a.baseline) || a.id - b.id;

export function rankRisers(record, snapshots, catalog, depth) {
  const hour = record.hours.at(-1);
  const { recent, baseline } = windows(hour);
  const recorded = new Set(record.hours);
  const hourly = new Map(snapshots.filter(({ hour: time }) => recorded.has(time)).map(row => [row.hour, row]));
  const latest = hourly.get(hour);
  const samples = {
    recent: recent.filter(time => hourly.has(time)).length,
    baseline: baseline.filter(time => hourly.has(time)).length,
  };
  const stackables = [];
  const singles = [];
  const spikes = [];
  const hasStackHistory = latest && samples.recent >= minimumSamples && samples.baseline >= minimumSamples;
  const hasSingleHistory = recent.filter(time => recorded.has(time)).length >= minimumSamples
    && baseline.filter(time => recorded.has(time)).length >= minimumSamples;
  const currentDepth = depth?.source === 'official'
    && Math.floor(Date.parse(depth.updatedAt) / 60000) === Math.floor(Date.parse(record.updatedAt) / 60000)
    ? depth.depth : null;
  const makeRow = (id, startingPrice, recentPrice, price, units, lowest, lowestUnits) => ({
    id: Number(id), name: catalog.get(Number(id)) ?? `物品 ${id}`, baseline: startingPrice, recent: recentPrice,
    price, gain: price / startingPrice - 1, units, lowest, lowestUnits,
  });
  const stackAt = (id, time) => {
    const item = hourly.get(time)?.items[id];
    return item?.[1] >= stackSize ? item[2] : null;
  };

  if (hasStackHistory) {
    for (const [id, [lowest, units, price]] of Object.entries(latest.items)) {
      if (units < stackSize) continue;
      const startingPrice = median(baseline.map(time => stackAt(id, time)));
      const recentPrice = median(recent.map(time => stackAt(id, time)));
      const lowestTier = currentDepth?.[id]?.[0];
      const lowestUnits = lowestTier?.[0] === lowest ? lowestTier[1] : null;
      if (roseEnough(price, startingPrice) && roseEnough(recentPrice, startingPrice)) {
        stackables.push(makeRow(id, startingPrice, recentPrice, price, units, lowest, lowestUnits));
      } else {
        const previous = stackAt(id, hour - 1);
        if (recentPrice !== null && roseEnough(price, startingPrice) && roseEnough(price, previous, 1)) {
          spikes.push(makeRow(id, previous, recentPrice, price, units, lowest, lowestUnits));
        }
      }
    }
  }

  // Without this hour's commodity file, the two markets cannot be separated by item ID.
  if (latest && hasSingleHistory) {
    for (const [id, [units, series]] of Object.entries(record.items)) {
      if (units < 3 || Object.hasOwn(latest.items, id)) continue;
      const observedPrice = time => recorded.has(time) ? priceAt(series, time) : null;
      const startingPrice = median(baseline.map(observedPrice));
      const recentPrice = median(recent.map(observedPrice));
      const price = observedPrice(hour);
      if (!roseEnough(price, startingPrice) || !roseEnough(recentPrice, startingPrice)) continue;
      const lowestTier = currentDepth?.[id]?.[0];
      const lowestUnits = lowestTier?.[0] === price ? lowestTier[1] : null;
      singles.push(makeRow(id, startingPrice, recentPrice, price, units, price, lowestUnits));
    }
  }

  return {
    updatedAt: record.updatedAt,
    baselineFrom: hourly.get(baseline[0])?.at ?? new Date(baseline[0] * hourMs).toISOString(),
    baselineTo: hourly.get(baseline.at(-1))?.at ?? new Date(baseline.at(-1) * hourMs).toISOString(),
    previousAt: hourly.get(hour - 1)?.at ?? null,
    stackReady: Boolean(hasStackHistory), singlesReady: Boolean(latest && hasSingleHistory), samples,
    stackables: stackables.sort(byGain), singles: singles.sort(byGain), spikes: spikes.sort(byGain),
  };
}
