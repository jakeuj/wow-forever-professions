import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { historicalData } from './build-forever-ah-history.mjs';
import { disenchantValue, rankDisenchants, recentMaterialPrices } from '../market/disenchant.mjs';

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

test('Burnside Rifle normalizes its 102 weight and prices every outcome in both modes', () => {
  const rifle = { ...catalog, gear: catalog.gear.filter(([id]) => id === 15324) };
  const depth = { 15324: [[37700, 1]], 16204: [[2428, 69]], 16203: [[46567, 10]], 14344: [[32099, 11]] };
  for (const [mode, average, dustValue] of [['sale', 51033, 4613], ['use', 53719, 4856]]) {
    const [row] = rankDisenchants(rifle, depth, mode);
    assert.equal(row.value, average);
    assert.equal(row.spread, average - 37700);
    assert.equal(row.breakEvenRate, 75 / 102);
    assert.equal(row.details.length, 5);
    assert.deepEqual(row.details.find(d => d.material === 16204 && d.quantity === 2),
      { material: 16204, quantity: 2, probability: 11 / 102, value: dustValue, spread: dustValue - 37700 });
  }
  assert.deepEqual(rankDisenchants(rifle, depth), rankDisenchants(rifle, depth, 'use'));
});

test('99.9 weight totals, break-even ties and the sale fee use the same outcome values', () => {
  const rule = { gear: [[1, '測試裝備', 2, 0]], yields: [[33.3, 1, 9, 66.6, 2, 9]], conversions: {} };
  const depth = { 1: [[100, 1]], 9: [[100, 1]] };
  const [use] = rankDisenchants(rule, depth);
  assert.equal(use.value, 166);
  assert.equal(use.breakEvenRate, 1);
  const [sale] = rankDisenchants(rule, depth, 'sale');
  assert.equal(sale.value, 158);
  assert.ok(Math.abs(sale.breakEvenRate - 2 / 3) < 1e-12);
  assert.deepEqual(sale.details.map(d => d.spread), [-5, 90]);
  assert.equal(disenchantValue([100, 2, 9], { 9: [[101, 1]] }, {}, 'sale'), 191);
  assert.equal(disenchantValue([100, 1, 22447], { 22447: [[200, 1]], 22446: [[500, 1]] }, catalog.conversions, 'sale'), 157);
  assert.deepEqual(rankDisenchants(rule, { 1: [[100, 1]] }, 'sale'), []);
});

test('a lone dear material listing is capped at the seven-day median of hourly lows', () => {
  // 2026-12-03: one small glowing shard at 1.99g while the week's hourly lows centred on 12s.
  const rule = { gear: [[2565, '熔岩魔棒', 3, 0]], yields: [[100, 1, 11138]], conversions: {} };
  const depth = { 2565: [[6000, 2]], 11138: [[19900, 1]] };
  const [plain] = rankDisenchants(rule, depth, 'sale');
  assert.equal(plain.value, 18905);
  assert.equal(plain.breakEvenRate, 1);
  const [capped] = rankDisenchants(rule, depth, 'sale', { 11138: 1200 });
  assert.equal(capped.value, 1140);
  assert.equal(capped.spread, 1140 - 6000);
  assert.equal(capped.breakEvenRate, 0);
  assert.deepEqual(capped.details, [{ material: 11138, quantity: 1, probability: 1, value: 1140, spread: -4860, capped: true }]);
  // A recent price above the current lowest leaves today's cheaper listing in charge.
  const [cheap] = rankDisenchants(rule, depth, 'sale', { 11138: 30000 });
  assert.deepEqual(cheap, plain);
});

test('the greater essence conversion uses its capped price too', () => {
  const { conversions } = catalog;
  const depth = { 22447: [[200, 1]], 22446: [[5000, 1]] };
  assert.equal(disenchantValue([100, 1, 22447], depth, conversions), 200);
  assert.equal(disenchantValue([100, 1, 22447], depth, conversions, 'use', { 22446: 450 }), 150);
  const [row] = rankDisenchants({ gear: [[1, '測試', 2, 0]], yields: [[100, 1, 22447]], conversions },
    { ...depth, 1: [[100, 1]] }, 'use', { 22446: 450 });
  assert.equal(row.details[0].capped, true);
});

test('recent material prices need a day of hourly samples inside the last seven days', () => {
  const rule = { yields: [[50, 1, 9, 50, 1, 8]], conversions: { 8: 7 } };
  const last = 1000;
  const hours = Array.from({ length: 200 }, (_, index) => last - 199 + index);
  const record = {
    hourlyFrom: last - 199, hours,
    items: {
      // 160 hours at 10, then 40 hours at 100: only the last 168 hours count, so the median stays 10.
      9: [3, [[last - 199, 10], [last - 39, 100]]],
      // Listed only in the last 20 hours: too few samples to trust.
      8: [1, [[last - 300, null], [last - 19, 50]]],
      // The greater essence it converts into: 68 hours at 300 inside the window, then 10 hours at 900.
      7: [2, [[last - 199, 300], [last - 99, null], [last - 9, 900]]],
    },
  };
  assert.deepEqual(recentMaterialPrices(record, rule), { 9: 10, 7: 300 });
  assert.deepEqual(recentMaterialPrices({ hours: [] }, rule), {});
  // Hours before hourlyFrom were folded daily lows, not hourly samples.
  assert.deepEqual(recentMaterialPrices({ ...record, hourlyFrom: last - 10 }, rule), {});
});

test('插件基準採同市場七天逐時資料且每物品至少要 24 個有效價', () => {
  const last = 498999;
  const record = { region: 'tw', ruleset: 1, house: 113, updatedAt: new Date(last * 3600_000).toISOString(),
    hourlyFrom: last - 100, hours: Array.from({ length: 30 }, (_, i) => last - 29 + i),
    items: { 2589: [4, [[last - 29, 90], [last - 8, 100]]], 20725: [1, [[last - 22, 900]]]} };
  const data = historicalData(record);
  assert.deepEqual(data, {
    schema: 1, market: { region: 'tw', ruleset: 1, house: 113 }, at: last * 3600,
    medians: { 2589: 90 }, day: { 2589: 90 }, low: { 2589: 90 },
  });
  assert.throws(() => historicalData({ ...record, house: 116 }), /台服/u);
});

test('插件基準另記近一天中位數，至少要 6 個有效價', () => {
  const last = 498999;
  const record = { region: 'tw', ruleset: 1, house: 113, updatedAt: new Date(last * 3600_000).toISOString(),
    hourlyFrom: last - 99, hours: Array.from({ length: 100 }, (_, i) => last - 99 + i),
    items: {
      // 84 hours at 1000, then 16 at 20: the week still reads 1000, the last day 20.
      4882: [2, [[last - 99, 1000], [last - 15, 20]]],
      // Unlisted for most of the last day: a week's median but too few hours for a day's.
      2589: [1, [[last - 99, 300], [last - 23, null], [last - 4, 300]]],
    } };
  const data = historicalData(record);
  assert.deepEqual(data.medians, { 4882: 1000, 2589: 300 });
  assert.deepEqual(data.day, { 4882: 20 });
});

test('插件基準另記七天低檔價，一張賣不掉的高價單撐不起它', () => {
  const last = 498999;
  const record = { region: 'tw', ruleset: 1, house: 113, updatedAt: new Date(last * 3600_000).toISOString(),
    hourlyFrom: last - 99, hours: Array.from({ length: 100 }, (_, i) => last - 99 + i),
    items: {
      // Listed at 500 for 30 hours, then a 20500 ask sat unsold for 70: the median reads the ask.
      1945: [1, [[last - 99, 500], [last - 69, 20500]]],
      // A slide younger than a fifth of the window leaves the low alone; the day's median catches it.
      4882: [2, [[last - 99, 1000], [last - 15, 20]]],
      2589: [1, [[last - 99, 300]]],
      // Too few hours for a week's figures.
      4306: [1, [[last - 10, 100]]],
    } };
  const data = historicalData(record);
  assert.deepEqual(data.medians, { 1945: 20500, 4882: 1000, 2589: 300 });
  assert.deepEqual(data.low, { 1945: 500, 4882: 1000, 2589: 300 });
});
