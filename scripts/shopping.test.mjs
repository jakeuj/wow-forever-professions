import test from 'node:test';
import assert from 'node:assert/strict';
import { shoppingView } from '../guild/worker/shopping.mjs';
import { priceSources, validOwnerSnapshot } from '../guild/worker/owner.mjs';
import { DiscordAlerts } from '../guild/worker/discord.mjs';
import { mcpResponse } from '../guild/worker/mcp.mjs';
import publisher from '../guild/worker/publish.mjs';

const now = Date.now();
const at = (mins = 0) => new Date(now - mins * 60000).toISOString();
function setup() {
  const row = { id: 1, name: '測試腿', bonus: 0, slot: 'legs', req: 57, gain: 31.6, base: 120,
    replaces: '舊腿', best: [381, 374, -10, 50, 5, 0], actual: [381, 374, -10, 50, 5, 0], vendor: 20 };
  const owner = { schema: 1, pushedAt: at(), syndicator: { at: at(10),
    characters: [{ slug: 'main', classId: 2, level: 60, bags: [[6, 1]] }] },
    shop: { at: at(10), character: 'main', specs: { prot: [row], holy: [{ ...row, gain: 11 }] } },
    favorites: { at: at(10), character: 'main', source: 'price-watch', items: [] } };
  const region = { schema: 1, region: 'tw', house: 113, ruleset: 1, updatedAt: at(5) };
  const market = { ...region, source: 'official', depth: { 1: [[110, 1]], 6: [[30, 1], [50, 4]],
    14341: [[200, 3]], 279945: [[40, 5]] } };
  const data = { ...region, stats: { 1: [85, 200, 150, 48, 5, 70, '2026-01-01'] }, variants: {},
    products: { 279258: [[9, 'leatherworking', 2, [[6, 2], [14341, 1]]]], 18511: [[10, 'leatherworking', 1, [[12753, 4]]]] },
    npc: { 14341: [100, 1] } };
  const kv = { 'market-shopping': data, 'market-depth': market, 'owner-snapshot': owner };
  const env = { WINDOWS_SYNC_TOKEN: 'windows', PUBLISH_TOKEN: 'publisher', DISCORD_BUY_SIGNALS: true, DISCORD_HOURLY_ONLY: true,
    SNAPSHOTS: { get: async k => kv[k], put: async (k, v) => { kv[k] = JSON.parse(v); },
      getWithMetadata: async () => ({ metadata: null }) } };
  const view = () => shoppingView(data, priceSources(market, owner, now), owner, now);
  const storage = new Map();
  storage.put = (key, value) => storage.set(key, structuredClone(value));
  const server = new DiscordAlerts({ storage }, env);
  const messages = [];
  server.post = async text => { messages.push(text); return 'sent'; };
  const check = (path = 'buy-check') => server.fetch(new Request('https://unit.test/' + path)).then(r => r.json());
  return { view, owner, market, row, data, server, messages, check, env };
}

test('持有索引不依上次前三名，新掛單出現後能選出便宜次選', () => {
  const { owner, row, view, market } = setup();
  owner.shop.specs.prot.push({ ...row, id: 2, gain: 33, name: '新增' });
  const pick = () => view().build({ mode: 'bis60', spec: 'prot' }).items[0];
  assert.equal(pick().id, 1);
  market.depth[2] = [[250, 1]];
  assert.equal(pick().id, 2);
  assert.equal(pick().cheaper.saves, 140);
  assert.equal(pick().netCostCopper, 230);
  assert.equal(view().build({ mode: 'signals' }).items[0].upgrades.length, 2);
  owner.syndicator.at = at(24 * 60 + 1);
  assert.equal(view().build({ mode: 'signals' }).total, 0);
});

test('最新完整掃描確認缺貨，不復活舊掛單，讀不到才回退，指定價優先', () => {
  const { view, owner, data } = setup();
  owner.scan = { at: at(1), levels: {}, unread: [] };
  assert.equal(view().quote(1).price, null);
  owner.scan.unread = [1];
  assert.equal(view().quote(1).source, 'api');
  owner.favorites.items.push({ id: 1, maxCopper: 100 });
  assert.equal(view().quote(1).hit, false);
  owner.favorites.items[0].maxCopper = 110;
  data.stats = {};
  assert.equal(view().quote(1).hit, true);
  owner.favorites.items = [];
  assert.equal(view().quote(1).hit, false);
  owner.scan.at = at(181);
  data.updatedAt = at(181);
  assert.ok(view().quote(1).historyStale);
});

test('隨機屬性只查同詞綴的價格、統計與買點', () => {
  const { view, data, owner } = setup();
  data.variants['1/77'] = [180, 1];
  assert.equal(view().quote(1, 1, 77).price, 180);
  assert.equal(view().quote(1, 1, 77).recordLow, null);
  assert.equal(view().quote(1, 1, 78).price, null);
  owner.auctionator = { at: at(1), items: { 1: [160, 1] }, random: { 1: [[78, 160, 1]] }, confirmed: { 1: [78] } };
  assert.equal(view().quote(1, 1, 77).price, null);
  assert.equal(view().quote(1, 1, 78).confirmed, true);
});

test('價階、產量、商人、一次工作台、庫存、拾綁與未知工錢分開算', () => {
  const { view } = setup();
  const q = view().quote(279258, 3, 0, 10, true).craft;
  assert.equal(q.subtotal, 30 + 50 * 3 + 100 * 2 + 40);
  assert.equal(q.payable, q.subtotal - 50 + 10);
  assert.equal(view().quote(279258).craft.total, null);
  assert.equal(view().quote(18511, 1, 0, 0).craft.total, null);
  assert.deepEqual(view().quote(18511).craft.missing, [{ id: 12753, missing: 4, bound: true }]);
});

test('Discord 先預覽，坦補合併，防禦倒退仍通知，降價和缺貨重上才重發', async () => {
  const { check, messages, market, env } = setup();
  const preview = await check('buy-preview');
  assert.match(preview.notices[0], /381 → 374（-7）/u);
  assert.equal(messages.length, 0);
  await Promise.all([check(), check()]);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /防護[\s\S]*神聖/u);
  market.depth[1] = [[100, 1]];
  await check();
  assert.equal(messages.length, 2);
  delete market.depth[1];
  await check();
  market.depth[1] = [[110, 1]];
  await check();
  assert.equal(messages.length, 3);
  env.DISCORD_BUY_SIGNALS = false;
  market.depth[1] = [[80, 1]];
  await check();
  assert.equal(messages.length, 3);
});

test('MCP 連接器與公開授權分離，Windows 只允許必要的同步操作', async () => {
  const { env, owner } = setup();
  const call = async (access, name, args = {}) => (await mcpResponse(new Request('https://unit.test/mcp', {
    method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  }), env, { access, now: () => now, fetch: async () => Response.json({ fields: ['id', 'name'], items: [[1, '測試']] }) })).json();
  for (const k of ['owner', 'muse', 'grok']) {
    for (const name of ['get_my_buy_advice', 'get_my_buy_signals', 'get_gear_upgrades']) {
      const r = await call(k, name, { mode: 'bis60' });
      assert.ok(JSON.parse(r.result.content[0].text).items.length);
    }
  }
  assert.ok((await call('public', 'get_my_buy_signals')).error);
  const open = JSON.parse((await call('public', 'get_item_prices', { items: [1] })).result.content[0].text);
  assert.equal(open.items[0].shopping.low7, 85);
  assert.equal(open.items[0].shopping.targetKind, '七天 P25');
  assert.equal(validOwnerSnapshot(owner), true);
  env.DISCORD_BUY_SIGNALS = false;
  const put = (method, path = 'owner-snapshot') => publisher.fetch(new Request('https://unit.test/' + path + '.json', {
    method, headers: { Authorization: 'Bearer windows' }, body: method === 'PUT' ? JSON.stringify(owner) : undefined }), env);
  assert.equal((await put('PUT')).status, 200);
  assert.equal((await put('GET')).status, 401);
  assert.equal((await put('DELETE')).status, 401);
  assert.equal((await put('PUT', 'market-shopping')).status, 401);
});

test('精確掃描顯示已知詞綴，未讀到的詞綴不當成無貨', () => {
  const { view, owner } = setup();
  owner.scan = { at: at(1), levels: { 1: [[100, 1], [150, 1]] }, unread: [], origin: 'forever-ah',
    variants: { '1/77': [150, 1] }, covered: [] };
  assert.equal(view().quote(1, 1, 77).price, 150);
  assert.equal(view().quote(1, 1, 78).unreadable, true);
  owner.scan.covered.push(1);
  assert.equal(view().quote(1, 1, 78).unreadable, undefined);
});

test('新買點依觸發時間過濾，之後同價掛單不再當成新機會', async () => {
  const { check, env, market, data } = setup();
  await check();
  const call = async since => {
    const request = new Request('https://unit.test/mcp', { method: 'POST', body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'get_my_buy_signals', arguments: { since } } }) });
    const res = await (await mcpResponse(request, env, { access: 'grok' })).json();
    return JSON.parse(res.result.content[0].text);
  };
  const first = (await call(at(2))).items[0];
  assert.ok(first.triggeredAt);
  market.updatedAt = data.updatedAt = at();
  await check();
  assert.equal((await call(first.triggeredAt)).total, 0);
});

test('採購摘要保留新批次，拒收其他市場，公開介面沒有查私人訊號的能力', async () => {
  const { data, env } = setup();
  env.DISCORD_BUY_SIGNALS = false;
  const upload = payload => publisher.fetch(new Request('https://unit.test/market-shopping.json', {
    method: 'PUT', headers: { Authorization: 'Bearer publisher' }, body: JSON.stringify(payload) }), env);
  assert.equal((await upload({ ...data, house: 116 })).status, 400);
  assert.equal((await upload(data)).status, 204);
  env.SNAPSHOTS.getWithMetadata = async () => ({ metadata: { stamp: now } });
  assert.equal((await upload({ ...data, updatedAt: at(7) })).status, 204);
  assert.equal((await env.SNAPSHOTS.get('market-shopping')).updatedAt, at(5));
});
