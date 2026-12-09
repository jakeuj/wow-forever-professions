import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { recentListingLows, recentListingMedians } from '../market/disenchant.mjs';

export function historicalData(record) {
  const market = { region: 'tw', ruleset: 1, house: 113 };
  const updated = Date.parse(record?.updatedAt);
  if (Object.entries(market).some(([key, value]) => record?.[key] !== value)
    || !Number.isFinite(updated) || !Array.isArray(record?.hours) || !record.hours.length
    || record.hours.at(-1) !== Math.floor(updated / 3600_000)) {
    throw new Error('預期台服 PvP 部落 113 號的有效逐時行情');
  }
  const medians = recentListingMedians(record);
  if (!Object.keys(medians).length) throw new Error('近七天的有效行情樣本不足');
  // The last day's median tells a fresh cheap listing from a price that has been falling for days.
  const day = recentListingMedians(record, Object.keys(medians), { hours: 24, minSamples: 6 });
  const low = recentListingLows(record, Object.keys(medians));
  return { schema: 1, market, at: Math.floor(updated / 1000), medians, day, low };
}

async function main() {
  const [input, output, ...extra] = process.argv.slice(2);
  if (!input || !output || extra.length) {
    throw new Error('用法：node scripts/build-forever-ah-history.mjs <auctions.json> <輸出檔>');
  }

  const baseline = historicalData(JSON.parse(await readFile(input, 'utf8')));
  const temporary = output + '.' + process.pid + '.tmp';
  try {
    await writeFile(temporary, JSON.stringify(baseline) + '\n', { flag: 'wx' });
    await rename(temporary, output);
  } finally {
    await rm(temporary, { force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
