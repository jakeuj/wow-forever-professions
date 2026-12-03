import test from 'node:test';
import assert from 'node:assert/strict';
import { historyOf, levelingBrief } from '../market/leveling-brief.mjs';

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
