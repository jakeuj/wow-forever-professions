import test from 'node:test';
import assert from 'node:assert/strict';
import { historyOf, levelingBrief } from '../market/leveling-brief.mjs';
import { gearCost, gearCostText, vendorSellPrices } from '../market/gear-cost.mjs';

const end = 500000;
const now = end * 3600000;
const at = new Date(now - 60000).toISOString();
const hours = Array.from({ length: 150 }, (_, i) => end - 150 + i);
const history = ids => ({ hours, hourlyFrom: hours[0], updatedAt: at,
  items: Object.fromEntries(ids.map(id => [id, [50, [[hours[0], 100]]]])) });
const person = { slug: '甲-乙', level: 40, money: 100000, bags: [], equipped: [], mail: [], bank: [] };
const owner = { syndicator: { at, characters: [person] } };
const run = (ids, options = {}) => levelingBrief({ record: history(ids), now,
  pick: id => ({ at, source: 'api', ladder: ids.includes(id) ? [[80, 2], [100, 2], [110, 9]] : [] }),
  owner, character: person.slug, ...options });

test('七天統計用真實收錄小時，排除缺貨與日折疊', () => {
  const record = { hourlyFrom: end - 8, hours: [end - 20, end - 8, end - 7, end - 4, end - 1, end],
    items: { 1: [2, [[end - 20, 10], [end - 6, null], [end - 1, 80]]] } };
  const h = historyOf(record, 1, now);
  assert.deepEqual([h.samples, h.observed, h.median], [3, 4, 10]);
});

test('實際補貨走價階，包含等於上限的一檔，當一件特價時只買一件', () => {
  const [row] = run([8364]).buy;
  assert.deepEqual([row.quantity, row.total, row.limit, row.limitUnits], [4, 360, 100, 4]);
  const one = run([8364], { pick: () => ({ at, ladder: [[90, 1], [110, 18]] }), category: '料理' }).buy[0];
  assert.deepEqual([one.quantity, one.total], [1, 90]);
});

test('20 瓶一組的藥劑合併同類庫存，少於 19 瓶時按低價件數補到 20', () => {
  const agility = 8949;
  const mongoose = 13452;
  const firewater = 12820;
  const price = { [agility]: 90, [mongoose]: 110, [firewater]: 90 };
  const result = (count, lowStock) => run([agility, mongoose, firewater], {
    category: '藥劑',
    owner: { syndicator: { at, characters: [{ ...person, level: 46, bags: [[agility, count]],
      bank: [[mongoose, 1], [firewater, 1]] }] } },
    pick: id => ({ at, ladder: price[id] ? [[price[id], lowStock], [125, 20]] : [] }),
  });

  const short = result(17, 1);
  assert.deepEqual(short.buy.map(row => [row.id, row.need, row.quantity]), [[agility, 2, 1]]);
  assert.deepEqual(result(17, 10).buy.map(row => [row.id, row.quantity]), [[agility, 2]]);
  const enough = result(18, 10);
  assert.deepEqual(enough.buy, []);
  assert.equal(enough.watch.find(row => row.id === agility).need, 0);
  assert.equal(enough.watch.find(row => row.id === firewater).target, 1);
});

test('已備齊同類食物、已學圖紙、已交任務與未達等級均不列採買', () => {
  const data = { syndicator: { at, characters: [{ ...person, bank: [[13932, 4]] }] },
    professions: { character: person.slug, skills: { 164: { skill: 300, cap: 300, known: [5321] } } },
    quests: { character: person.slug, completed: [4244] } };
  assert.deepEqual(run([8364, 7976, 10561, 9206], { owner: data }).buy, []);
});

test('已學的採礦訓練項目不再提醒', () => {
  const training = known => run([], { owner: { ...owner,
    professions: { character: person.slug, skills: { 186: { skill: 251, cap: 300, known } } } } }).training.map(r => r.name);
  assert.deepEqual(training([]), ['熔煉瑟銀', '磁石']);
  assert.deepEqual(training([8796]), ['磁石']);
  assert.deepEqual(training([8796, 52643]), []);
});

test('缺歷史、只有最低價、過期與現金不足都不能建議購買', () => {
  assert.equal(run([8364], { record: null }).buy.length, 0);
  assert.equal(run([8364], { pick: () => ({ at, depthUnknown: true, ladder: [[80, 10]] }) }).buy.length, 0);
  assert.equal(run([8364], { now: now + 4 * 3600000 }).buy.length, 0);
  assert.equal(run([8364], { owner: { syndicator: { characters: [{ ...person, money: 0 }] } } }).buy.length, 0);
});

test('不同角色的收藏、已學配方及任務進度不混用', () => {
  const data = { ...owner, favorites: { character: '丙-丁', items: [{ id: 1982, name: '夜刃' }] },
    quests: { character: '丙-丁', completed: [4244] } };
  const result = run([10561], { owner: data });
  assert.equal(result.favoritesCount, 0);
  assert.equal(result.buy[0].id, 10561);
});

test('令狀算滿交貨數量並套用交付地區與已交清單', () => {
  const ids = [264045, 4254];
  const a = run(ids, { category: '令狀', zone: '千針石林' }).supplies.writs;
  assert.equal(a[0].id, 264045);
  assert.equal(a[0].cost, 160);
  assert.equal(run(ids, { category: '令狀', zone: '菲拉斯' }).supplies.writs.length, 0);
  assert.equal(run(ids, { category: '令狀', zone: '千針石林', done: [264045] }).supplies.writs.length, 0);
});

test('裝備使用淨成本只影響顯示，現金、同部位排序和匯入仍看原價', () => {
  const id = 252581;
  const lowerRank = id + 1;
  const equip = money => ({ syndicator: { at, characters: [{ ...person, money }] },
    gear: { character: person.slug, specs: { ret: { level: 40, unit: '分', slots: [{ slot: '頭部', baseline: 20,
      owned: [], now: [{ id, name: '充能蠍殼頭盔', gain: 20 }, { id: lowerRank, name: '替代頭盔', gain: 10 }], later: [] }] } } } });
  const options = { category: '裝備', owner: equip(400000),
    pick: itemId => ({ at, ladder: itemId === id ? [[49977, 2]] : itemId === lowerRank ? [[35000, 2]] : [] }),
    record: { ...history([]), items: { [id]: [2, [[hours[0], 50000]]], [lowerRank]: [2, [[hours[0], 40000]]] } } };
  const before = run([], options);
  const priced = { ...options, vendorSellOf: itemId => itemId === id ? 12363 : itemId === lowerRank ? 34999 : null };
  const after = run([], priced);
  const [bought] = after.buy;
  assert.deepEqual([bought.id, bought.buyoutCopper, bought.vendorSellCopper, bought.netCostCopper, bought.total, bought.limit],
    [id, 49977, 12363, 37614, 49977, 50000]);
  assert.match(gearCostText(bought), /使用淨成本 3金 76銀 14銅/u);
  assert.deepEqual(after.buy.map(({ id, quantity }) => [id, quantity]), before.buy.map(({ id, quantity }) => [id, quantity]));
  assert.deepEqual(after.watch.map(row => row.id), before.watch.map(row => row.id));
  assert.equal(after.shopping, before.shopping);
  const constrained = run([], { ...priced, owner: equip(300000) });
  assert.equal(constrained.watch.find(row => row.id === id).status, '升級費用超過現金的 15%');
});

test('只對已核對的隨機詞綴價格算淨成本，舊目錄與負值可用', () => {
  const id = 11978;
  const priceAt = at;
  const brief = offer => run([id], { category: '裝備',
    owner: { ...owner, gear: { character: person.slug, specs: { ret: { level: 40, slots: [
      { slot: '手指', baseline: 10, owned: [], now: [{ id, name: '長者之碧玉戒指', gain: 9,
        bonus: [12746], priceCopper: 150, vendorSellCopper: 200, ...offer }], later: [] },
    ] } } } } });
  assert.equal(brief({}).watch.find(row => row.id === id).netCostCopper, null);
  const row = brief({ priceAt }).watch.find(row => row.id === id);
  assert.deepEqual([row.low, row.buyoutCopper, row.netCostCopper], [80, 150, -50]);
  assert.equal(brief({ priceAt, priceCopper: 75 }).watch.find(row => row.id === id).netCostCopper, null);
  assert.deepEqual(gearCost(100, 0), { buyoutCopper: 100, vendorSellCopper: 0, netCostCopper: 100 });
  const old = { fields: ['id', 'name'], items: [[id, '碧玉戒指']] };
  assert.equal(vendorSellPrices(old).size, 0);
  assert.equal(vendorSellPrices({ fields: [...old.fields, 'vendorSellCopper'],
    items: [[id, '碧玉戒指', 200], [id + 1, '碧玉戒指', 150]] }).get(id), 200);
});
