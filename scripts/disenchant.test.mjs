import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { disenchantValue, rankDisenchants } from '../market/disenchant.mjs';

const catalog = JSON.parse(readFileSync(new URL('../market/disenchant.json', import.meta.url)));
function valueFor(id, prices) {
  const [, , , rule] = catalog.gear.find(([item]) => item === id);
  const depth = Object.fromEntries(Object.entries(prices).map(([key, price]) => [key, [[price, 3]]]));
  return disenchantValue(catalog.yields[rule], depth, catalog.conversions);
}

test('Auctionator uses item level and different yields for armor and weapons', () => {
  const prices = { 11176: 100, 11175: 1000, 11178: 750 };
  assert.equal(valueFor(7931, prices), 450);  // ilvl 46 helmet, requires level 41
  assert.equal(valueFor(7945, prices), 1192); // ilvl 46 mace
  assert.equal(valueFor(7943, prices), null); // ilvl 45 sword, different materials
  assert.equal(valueFor(7943, { 11137: 100, 11174: 1000, 11177: 750 }), 1232);
  assert.equal(valueFor(13000, { 14344: 1000, 20725: 10000 }), 1045); // rare, 0.5% crystal
  assert.ok(!catalog.gear.some(([id]) => id === 11287)); // no-disenchant wand
});

test('only fully priced yields count, including Auctionator lesser essence conversions', () => {
  const yields = [100, 1, 22447];
  const { conversions } = catalog;
  assert.equal(disenchantValue(yields, { 22447: [[200, 1]], 22446: [[500, 1]] }, conversions), 166);
  assert.equal(disenchantValue(yields, { 22447: [[200, 1]] }, conversions), 200);
  assert.equal(disenchantValue(yields, { 22446: [[500, 1]] }, conversions), null);
  assert.equal(valueFor(7931, { 11176: 100, 11175: 1000 }), null);
});

test('rank by signed per-item spread, using only the quantity at the lowest tier', () => {
  const single = { ...catalog, gear: catalog.gear.filter(([id]) => [7931, 7932, 7945, 7943].includes(id)) };
  const rows = rankDisenchants(single, {
    7931: [[300, 2], [700, 8]], 7932: [[450, 1]], 7945: [[1193, 4]], 7943: null,
    11176: [[100, 8], [500, 9]], 11175: [[1000, 7]], 11178: [[750, 5]],
  });
  assert.deepEqual(rows.map(({ id, count, spread }) => [id, count, spread]), [[7931, 2, 150], [7932, 1, 0], [7945, 4, -1]]);
});
