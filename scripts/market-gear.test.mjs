import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { craftQuote, gear, gearRecipes, goldInput, historyStats, listing, marketSources, matchesSpec, stationQuote, stations } from '../market/gear/model.mjs';

const market = { schema: 1, region: 'tw', house: 113, ruleset: 1, updatedAt: '2026-12-01T01:00:00Z' };
const now = Date.parse(market.updatedAt);
const snapshot = { ...market, depth: { 1: [[115, 2], [130, 3]], 2: null } };
const archive = { ...market, hours: [31, 32, 33, 34, 36, 37, 39, 40, 200],
  items: { 1: [6, [[2, 10], [30, 90], [36, null], [39, 150], [200, 200]]] } };

test('七天只取觀測時點，保留進入區間時的價格，分開缺貨與漏抓', () => {
  const stats = historyStats(archive, 1);
  assert.deepEqual(stats.best, { price: 10, hour: 2 });
  assert.equal(stats.observed, 7);
  assert.deepEqual(stats.prices, [90, 90, 150, 150, 200]);
  assert.equal(stats.median, 150);
  assert.equal(stats.low, 90);
  assert.equal(stats.cheap, null);
  assert.deepEqual(stats.points[2], { hour: 35, price: null, scanned: false });
  assert.deepEqual(stats.points[3], { hour: 36, price: null, scanned: true });
  assert.equal(historyStats(archive, 9).best, null);
  assert.equal(historyStats(null, 9), null);
});

test('有貨至少 24 次才計算低檔，金額保留至銅', () => {
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const stats = historyStats({ hours, items: { 4: [1, hours.map(i => [i, i + 1])] } }, 4);
  assert.equal(stats.cheap, 6);
  assert.equal(stats.median, 12.5);
  assert.equal(goldInput('499.9999'), 4999999);
  assert.equal(goldInput('0'), 0);
  for (const s of ['', '-1', '8.00003', '1e8']) assert.equal(goldInput(s), null);
});

test('成品最低價件數、全部件數、掃描不明、無貨和過期各自處理', () => {
  const current = marketSources(snapshot, archive, now);
  assert.deepEqual(listing(current, 1), { price: 115, units: 5, atPrice: 2 });
  assert.equal(listing(current, 2).units, null);
  assert.equal(listing(current, 3).units, 0);
  const stale = marketSources(snapshot, archive, now + 3 * 3600000);
  assert.equal(listing(stale, 1).units, null);
  assert.equal(stale.record, archive);
  assert.equal(marketSources(null, { ...archive, house: 112 }, now).latest, null);
});

test('較新歷史可報現價，不能混入舊價階或推定最低價件數', () => {
  const current = marketSources({ ...snapshot, updatedAt: '2026-12-01T00:00:00Z' }, archive, now);
  assert.equal(current.depth, null);
  assert.deepEqual(listing(current, 1), { price: 200, units: 6, atPrice: null });
});

test('材料按價位買足，商人較低時補餘量，扣自備與工錢', () => {
  const recipe = { materials: [{ id: 1, quantity: 5, vendor: [120, 1] }] };
  const q = craftQuote(recipe, snapshot, 70, { 1: 1 });
  assert.equal(q.total, 115 * 2 + 120 * 2 + 70);
  assert.equal(q.materials[0].bought, 2);
  assert.equal(q.materials[0].npc, 2);
  assert.equal(craftQuote(recipe, snapshot, 30, { 1: 10 }).total, 30);
});

test('缺料不可比較，拾取綁定須有含材料的代工報價', () => {
  const recipe = { materials: [{ id: 1, quantity: 2 }, { id: 2, quantity: 1 }] };
  assert.equal(craftQuote(recipe, snapshot, 20).total, null);
  recipe.materials[1].bound = true;
  assert.equal(craftQuote(recipe, snapshot, null).total, null);
  assert.equal(craftQuote(recipe, snapshot, 20).total, 250);
});

test('工作台另計一座，缺貨時用七天中位數並標為估價', () => {
  const recipe = { materials: [{ id: 1, quantity: 2 }] };
  const quote = craftQuote(recipe, snapshot, 70, {}, 35);
  assert.equal(quote.subtotal, 230);
  assert.equal(quote.supplies, 265);
  assert.equal(quote.total, 335);
  const listed = { record: null, latest: null, depth: { depth: { 279945: [[499, 3]] } } };
  assert.deepEqual(stationQuote(listed, 279945), { id: 279945, name: '縫紉機', price: 499, estimated: false });
  const history = { hours: [1, 2, 3], items: { 279959: [0, [[1, 10], [2, 15], [3, null]]] } };
  const sold = { record: history, latest: null, depth: { depth: {} } };
  assert.deepEqual(stationQuote(sold, 279959), { id: 279959, name: '織布機', price: 13, estimated: true });
  assert.equal(stationQuote({ ...sold, record: null }, 279959).price, null);
  assert.equal(stationQuote(sold, undefined), null);
});

test('製造分頁列出所有製造裝，工作台依專業對應', () => {
  const crafted = gear.filter(item => matchesSpec(item, 'craft'));
  assert.deepEqual(crafted.map(item => item.id), gear.filter(item => item.profession).map(item => item.id));
  const byProfession = { 鑄劍大師: '主熔爐', 鍛造: '主熔爐', 護甲鍛造師: '主熔爐', 製皮: '縫紉機', 元素製皮: '縫紉機', 裁縫: '織布機' };
  for (const item of crafted) {
    assert.equal(stations[item.station], byProfession[item.profession], item.name);
  }
});

test('坦補共用聖劍，神聖可試算長青盾牌，製造裝都能對到配方、材料與綁定', async () => {
  const library = JSON.parse(await readFile(new URL('../crafting-leveling/auto-recipes.json', import.meta.url)));
  const recipes = gearRecipes(library);
  assert.deepEqual([...recipes.keys()].sort(), gear.filter(item => item.profession).map(item => item.id).sort());
  for (const recipe of recipes.values()) {
    assert.ok(recipe.id);
    for (const mat of recipe.materials) assert.ok(mat.name && !mat.name.startsWith('物品 '));
  }
  assert.equal(recipes.get(18511).materials.find(m => m.bound).quantity, 4);
  assert.deepEqual(recipes.get(250601).materials.filter(m => m.bound).map(m => [m.name, m.quantity]), [['惡魔符文', 20]]);
  assert.equal(recipes.get(22383).id, 13844);
  const shield = recipes.get(279262);
  assert.equal(shield.id, 58893);
  assert.deepEqual(shield.materials.map(m => [m.name, m.quantity, m.bound]), [
    ['延展自然精華', 2, false], ['軍團鋼錠', 1, false], ['沉重瑟銀錠', 10, false],
  ]);
  assert.equal(new Set(gear.map(item => item.id)).size, gear.length);
  for (const spec of ['prot', 'holy']) assert.equal(gear.filter(item => matchesSpec(item, spec) && item.id === 22383).length, 1);
  assert.deepEqual(gear.filter(item => matchesSpec(item, 'quest')).map(item => item.id), [16722, 16723, 16724]);
});

test('長青盾牌成品可免打團購買，拾取綁定的設計圖不列入拍賣清單', async () => {
  const read = path => readFile(new URL(path, import.meta.url), 'utf8');
  const library = JSON.parse(await read('../crafting-leveling/auto-recipes.json'));
  const shield = library.professions.blacksmithing.recipes[1306536];
  assert.equal(shield.product, 279262);
  assert.equal(shield.formula, 279311);
  assert.equal(shield.learn, 300);
  assert.equal(shield.restricted, false);
  assert.ok(!gear.some(item => item.id === shield.formula));
  const notes = await read('../notes/endgame/index.html');
  assert.doesNotMatch(notes, /data-ah="設計圖：長青盾牌"/u);
  const guide = await read('../guides/paladin/bis/index.html');
  const row = guide.split('<li data-pre>').slice(1).map(part => part.split('</li>')[0])
    .find(part => part.includes('item=' + shield.product + '"'));
  assert.match(row, /href="#evergreen-shield"/u);
  assert.match(guide, /id="evergreen-shield"[\s\S]*?item=279311"/u);
});
