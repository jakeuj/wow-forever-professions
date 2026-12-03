import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { knownCrafts, ladder, priceRecipe, priceWindow, profitableCrafts, reagentCost } from '../market/craft-profit.mjs';

test('材料沿掛單往上買，NPC 較便宜時改買 NPC，兩邊都沒有就是無貨', () => {
  assert.deepEqual(ladder([[100, 2], [300, 5]], 4), [800, 4]);
  assert.deepEqual(ladder([[100, 2], [300, 5]], 4, 300), [200, 2]);
  assert.deepEqual(ladder(null, 3), [0, 0]);
  assert.deepEqual(reagentCost(4, [[1, 2], [5, 10]], [3, 2, '商人']), [2 + 2 * 1.5, 'AH+NPC']);
  assert.deepEqual(reagentCost(2, null, [90, 1, '商人']), [180, 'NPC']);
  assert.deepEqual(reagentCost(2, [[10, 1]]), [null, '無貨']);
});

test('每小時取當時有效的最低價，賣光與未出現的小時不算', () => {
  const series = [[5, 100], [8, null], [10, 200]];
  assert.deepEqual(priceWindow(series, 6, 11), [100, 200, 200]);
  assert.deepEqual(priceWindow(series, 1, 3), []);
});

const recipe = { name: '盔', product: 9, output: 1, learn: 255, reagents: [[1, 2], [2, 1]] };
const depth = { 1: [[1000, 10]], 2: [[500, 3]], 9: [[5000, 1]] };

test('淨利扣 5% 手續費，標出薄掛單與常低於成本', () => {
  const row = priceRecipe(recipe, depth, {}, [1000, 1000, 6000, 6000]);
  assert.equal(row.cost, 2500);
  assert.equal(row.profit, 2250);
  assert.deepEqual([row.low7, row.high7, row.belowCost], [1000, 6000, 0.5]);
  assert.deepEqual(row.warnings, ['只有 1 件掛單', '期間 50% 的時間低於成本']);
  const short = priceRecipe(recipe, { 1: [[1000, 10]], 9: [[5000, 3]] }, {});
  assert.deepEqual([short.cost, short.profit, short.missing], [null, null, [2]]);
});

test('與 craft_profit.py 同輸入同數字（含 0.5 進位）', () => {
  const cases = [
    { recipe: { ...recipe, output: 3 }, depth: { 1: [[333, 1], [777, 9]], 2: [[499, 2]], 9: [[1210, 4]] },
      supplies: { 2: [250, 1, '商人'] }, history: [900, 1500, 1210] },
    { recipe: { ...recipe, reagents: [[1, 5]] }, depth: { 1: [[17, 3]], 9: [[10, 7]] },
      supplies: { 1: [55, 5, '商人'] }, history: [] },
    { recipe, depth: { 1: [[1, 1]], 2: [[3, 1]], 9: [[30, 2]] }, supplies: {}, history: [10, 20] },
  ];
  const script = `
import json, sys
sys.path.insert(0, sys.argv[1])
from craft_profit import price_recipe
out = []
for c in json.load(sys.stdin):
    levels = {int(k): [tuple(l) for l in v] for k, v in c["depth"].items()}
    r = price_recipe(c["recipe"], levels, c["supplies"], {"sell": 0, "bind": None}, c["history"])
    out.append([r["cost"], r["profit"], r["low7"], r["high7"], r["belowCost"], r["units"]])
print(json.dumps(out))`;
  const skill = fileURLToPath(new URL('../.agents/skills/wow-forever/scripts', import.meta.url));
  const python = JSON.parse(execFileSync('python3', ['-c', script, skill], { input: JSON.stringify(cases), encoding: 'utf8' }));
  const js = cases.map(c => {
    const row = priceRecipe(c.recipe, c.depth, c.supplies, c.history);
    return [row.cost, row.profit, row.low7, row.high7, row.belowCost, row.units];
  });
  assert.deepEqual(js, python);
});

test('只留有掛單、材料齊全且淨利 ≥ 1 金的配方，已學篩選分開可疑項目', () => {
  const library = {
    supplies: { 3: [100, 1, '商人'] },
    professions: { blacksmithing: { recipes: {
      a: { name: '甲', battle_net_recipe_id: 11, product: 9, output: 1, reagents: [[3, 2]] },
      b: { name: '乙', battle_net_recipe_id: 12, product: 8, output: 1, reagents: [[3, 1]] },
      c: { name: '丙', battle_net_recipe_id: 13, product: 7, output: 1, reagents: [[4, 1]] },
      d: { name: '丁', battle_net_recipe_id: 14, product: 6, output: 2, reagents: [[3, 1]] },
    } } },
  };
  const market = { 9: [[20000, 5]], 8: [[5000, 9]], 7: [[90000, 9]], 6: [[30000, 1]] };
  const record = { hours: [100], items: { 9: [5, [[90, 20000]]] } };
  const rows = profitableCrafts({ library, depth: market, record, nameOf: id => ({ 9: '成品甲' })[id] });
  assert.deepEqual(rows.map(row => [row.recipe, row.name, row.profit]), [[14, '丁', 56900], [11, '成品甲', 18800]]);
  assert.equal(rows[1].low7, 20000);
  const { picks, doubtful } = knownCrafts({ rows }, new Set([11, 14]));
  assert.deepEqual(picks.map(row => row.recipe), [11]);
  assert.deepEqual(doubtful.map(row => row.recipe), [14]);
});
