import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeAlertTrends } from '../market/alert-trends.mjs';
import { alertRecommendations } from '../market/alert-recommendations.mjs';

const hour = 3_600_000;
const now = Date.parse('2026-12-09T06:18:00Z');
const at = new Date(now - 18 * 60_000).toISOString();
const market = { schema: 1, region: 'tw', ruleset: 1, house: 113, updatedAt: at, source: 'official' };
const common = { low: 8000, median: 12000, high: 16000, materialLow: 7500 };
const names = { 13457: '強效火焰防護藥水', 13444: '極效法力藥水', 7075: '大地之核', 7076: '大地精華', 12359: '瑟銀錠' };

function person(extra = {}) {
  return { slug: 'main', level: 60, classId: 2, money: 1_000_000, ...extra };
}

function decide({ depth, items, profile = person(), gear, inventoryAt = at, plan, vendorPrices }) {
  return alertRecommendations({ ...market, depth }, { ...market, items, vendorPrices }, {
    character: 'main', nameOf: id => names[id], brief: { buy: [], watch: [], favoritesCount: 0 },
    owner: { syndicator: { at: inventoryAt, characters: [profile] }, gear },
  }, plan, now);
}

test('沒有星號仍比較裝備和揪出一晚的耗材缺口，整批預算上限為 15%', () => {
  const gear = { character: 'main', specs: { prot: { level: 60, unit: '坦度分', characterData: { at },
    slots: [{ slot: '盾牌', baseline: 20, later: [], now: [
      { id: 1168, name: '骨火', req: 54, gain: 5, score: 25 },
      { id: 15, name: '隨機詞綴盾牌', req: 54, gain: 25, bonus: [42] },
    ] }] } } };
  const result = decide({ depth: { 13457: [[7600, 10]], 1168: [[20000, 1]], 15: [[100, 2]] },
    items: { 13457: common, 1168: { ...common, low: 25000, median: 30000 }, 15: common }, gear,
    profile: person({ bags: [[13457, 3]] }) });
  const buys = result.rows.filter(row => row.immediate);
  assert.equal(buys.find(row => row.id === 13457).quantity, 5);
  assert.match(buys.find(row => row.id === 1168).text, /防護盾牌提升/u);
  assert.equal(buys.some(row => row.id === 15), false);
  assert.ok(buys.reduce((total, row) => total + row.cost, 0) <= 150000);
});

test('急漲限實際報名時間、缺口及供給縮減，單輪跳價與超價走觀察', () => {
  const plan = { preset: 'onyxia', role: 'tank', at: '2026-12-10T12:00:00+08:00' };
  const rise = { ...common, movement: 'rise', supply: -0.4, prior: 8000, current: 14000 };
  const result = decide({ plan, depth: { 13457: [[14000, 8]], 13444: [[20000, 10]] },
    items: { 13457: rise, 13444: rise } });
  assert.equal(result.rows.find(row => row.id === 13457).action, '提早補貨');
  assert.equal(result.rows.find(row => row.id === 13444).immediate, undefined);
  const spike = decide({ depth: { 13457: [[1000, 8]] }, items: { 13457: { ...common, movement: 'spike' } } });
  assert.match(spike.rows[0].reason, /單輪跳價/u);
  assert.equal(spike.rows[0].immediate, undefined);
  const usualDip = decide({ plan, depth: { 13457: [[14000, 8]] },
    items: { 13457: { ...rise, cheaperHour: 18 } } });
  assert.equal(usualDip.rows[0].immediate, undefined);
  assert.match(usualDip.rows[0].reason, /18:00/u);
});

test('有持續跌勢只賣未綁定且扣除預留的庫存，低檔回彈先等', () => {
  const fall = { ...common, movement: 'fall', down: true, supply: 0.3, current: 5000, prior: 9000 };
  const profile = person({ bags: [[7075, 9], [7076, 10], [12359, 10]],
    tradable: [[7075, 9], [12359, 10]], routeNeeds: [['瑟銀錠', 10, null]] });
  const depth = { 7075: [[5000, 60]], 7076: [[5000, 50]], 12359: [[5000, 50]] };
  const result = decide({ profile, depth, items: { 7075: fall, 7076: fall, 12359: fall } });
  assert.deepEqual(result.rows.map(({ id, action, quantity }) => [id, action, quantity]), [[7075, '考慮先賣一部分', 3]]);
  const recovery = decide({ profile, depth, items: { 7075: { ...fall, rebound: true } } });
  assert.equal(recovery.rows[0].action, '晚點再賣');
  const stale = decide({ profile, depth, items: { 7075: fall }, inventoryAt: new Date(now - 25 * hour).toISOString() });
  assert.equal(stale.knownInventory, false);
  assert.equal(stale.rows.length, 0);
});

test('賣店按官方收購價、實際同價件數和可用金額計算', () => {
  const result = decide({ profile: person({ money: 100_000 }), depth: { 7075: [[2500, 20]], 7076: [[2600, 5]] },
    items: {}, vendorPrices: { 7075: 4500, 7076: 2500 } });
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].direction, 'vendor');
  assert.equal(result.rows[0].quantity, 6);
  assert.equal(result.rows[0].cost, 15000);
});

test('成交資料缺漏不補數，量價變動要有多輪支持並辨認單輪跳價', () => {
  const anchor = Math.floor(now / hour);
  const previous24 = anchor - 24;
  const hours = Array.from({ length: 169 }, (_, index) => anchor - 168 + index).filter(h => h !== anchor - 11);
  const snapshots = hours.map(h => ({ hour: h, at: new Date(h * hour).toISOString(), items: {
    10: h >= anchor - 5 ? [400, 20, 1600] : [800, 100, 1000],
    20: h === anchor ? [100, 80, 50000] : [950, 94, 1000],
    30: h >= anchor - 5 ? [100, 90, 900] : [1000, 20, 1500],
    40: h >= previous24 ? [100, 3, 900] : [1000, 10, 1500],
  } }));
  const series = Object.fromEntries([10, 20, 30, 40].map(id => [id, [10, [[hours[0], 1000]]]]));
  const result = summarizeAlertTrends({ ...market, hours, hourlyFrom: hours[0], items: series }, snapshots);
  assert.equal(result.items[10].movement, 'rise');
  assert.equal(result.items[10].supply, -0.8);
  assert.equal(result.items[20].movement, 'spike');
  assert.equal(result.items[30].movement, 'fall');
  assert.equal(result.items[40].movement, null);
  assert.equal(result.items[40].current, null);
  assert.equal(alertRecommendations({ ...market, depth: {} }, {
    ...result, updatedAt: new Date(now - hour).toISOString(),
  }, null, null, now), null);
});

test('賣出合計各部落角色可交易庫存，逐項寫出角色、位置與一週內到期的信件', () => {
  const fall = { ...common, movement: 'fall', down: true, supply: 0.3, current: 5000, prior: 9000 };
  const soon = Math.floor((now + 3 * 24 * hour) / 1000);
  const main = person({ name: '主角', faction: 'Horde', tradable: [[7075, 4]],
    places: { 7075: [['bags', 3], ['bankBag2', 1], ['auctions', 5]] } });
  const alt = { slug: 'alt', name: '小號', faction: 'Horde', tradable: [[7075, 5]],
    places: { 7075: [['mail', 5, soon]] } };
  const other = { slug: 'ally', name: '聯盟', faction: 'Alliance', tradable: [[7075, 50]] };
  const result = alertRecommendations({ ...market, depth: { 7075: [[5000, 60]] } },
    { ...market, items: { 7075: fall } }, {
      character: 'main', nameOf: id => names[id], brief: { buy: [], watch: [], favoritesCount: 0 },
      owner: { syndicator: { at, characters: [main, alt, other] } },
    }, null, now);
  const [row] = result.rows;
  assert.equal(row.quantity, 3);
  assert.match(row.text, /主角 背包 3、第2個銀行背包 1、拍賣掛單 5；小號 信箱 5（12\/12 到期）$/u);
});
