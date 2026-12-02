import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadRiserHours, rankRisers } from '../market/risers.mjs';

const directory = process.argv[2] ?? 'auction-data';
const record = JSON.parse(await readFile(join(directory, 'auctions.json'), 'utf8'));
if (record.region !== 'tw' || record.ruleset !== 1 || record.house !== 113
  || !Number.isFinite(Date.parse(record.updatedAt))) {
  throw new Error('預期台服 PvP 部落官方行情');
}

const hours = await loadRiserHours(record, async day => {
  try {
    return await readFile(join(directory, 'hourly', day + '.jsonl'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
});
const catalog = JSON.parse(await readFile(new URL('../market/data.json', import.meta.url), 'utf8'));
const idIndex = catalog.fields.indexOf('id');
const nameIndex = catalog.fields.indexOf('name');
const names = new Map(catalog.items.map(row => [row[idIndex], row[nameIndex]]));
const result = rankRisers(record, hours, names);
const items = result.stackables.slice(0, 3).map(({ id, name, price, gain }) => ({ id, name, price, gain }));
const summary = { schema: 1, updatedAt: result.updatedAt, ready: result.stackReady, items };

const staged = join(directory, 'home-risers.tmp');
try {
  await writeFile(staged, JSON.stringify(summary) + '\n');
  await rename(staged, join(directory, 'home-risers.json'));
} finally {
  await rm(staged, { force: true });
}
