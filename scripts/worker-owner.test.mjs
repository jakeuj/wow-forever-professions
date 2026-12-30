import test from 'node:test';
import assert from 'node:assert/strict';
import reader from '../guild/worker/index.mjs';
import publisher from '../guild/worker/publish.mjs';
import { mcpResponse } from '../guild/worker/mcp.mjs';
import { OWNER_KEY, mcpAccess, mergeOwnerSnapshot, priceSources, validOwnerSnapshot } from '../guild/worker/owner.mjs';

const now = Date.parse('2026-11-24T03:00:00Z'); // 11:00 in Taiwan
const minutes = count => new Date(now - count * 60_000).toISOString();
const KEY = 'synthetic-mcp-key';
const MUSE = 'synthetic-muse-key';
const GROK = 'synthetic-grok-key';
const PUSH = 'synthetic-push-token';

const catalog = { fields: ['id', 'name', 'quality', 'vendorSellCopper'],
  items: [[2, '測試草', 1], [4, '測試礦石', 1], [5, '測試錠', 1, 350], [8, '測試布', 1], [9966, '測試鎧甲', 2, 20000]] };

function market(at = minutes(50)) {
  return { schema: 1, region: 'tw', ruleset: 1, house: 113, source: 'official', updatedAt: at,
    depth: { 2: [[100, 5], [150, 10]], 4: [[1600, 2]], 5: [[1000, 4]], 8: [[1300, 50]], 9966: [[50000, 1]] } };
}

// DungeonsForever and Auctionator from one visit; Syndicator after it.
function owner({ scanAt = minutes(20), auctionatorAt = minutes(19), savedAt = minutes(10) } = {}) {
  return {
    schema: 1, pushedAt: minutes(5),
    scan: { at: scanAt, levels: { 2: [[90, 3], [120, 7]], 8: [[1200, 9]] }, unread: [4] },
    auctionator: { at: auctionatorAt, mode: '摘要模式', items: { 2: [95, 10], 4: [1500, 6], 9966: [48000, 2] },
      random: { 9966: [[12733, 60000, 1], [12727, 48000, 1]] } },
    syndicator: { at: savedAt, characters: [
      { name: '測試 角色', slug: '測試-角色', classId: 2, className: 'PALADIN', level: 41, money: 1234567,
        equipped: [[7719, 1, '測試頭盔']], bags: [[2, 25, '測試草'], [9966, 1, '測試鎧甲', [12733]]],
        bank: [[2, 3, '測試草']], mail: [[5, 2, '測試錠']] },
      { name: '測試 小號', slug: '測試-小號', classId: 9, className: 'WARLOCK', level: 1, money: 0,
        equipped: [], bags: [[8, 4, '測試布']], bank: [], mail: [] },
    ] },
    gear: { at: savedAt, computedAt: minutes(5), character: '測試-角色', specs: { ret: {
      label: '懲戒', unit: '攻強當量', level: 41,
      listings: { kind: 'scan', label: '拍賣小幫手完整掃描（摘要模式）', at: minutes(100) },
      characterData: { kind: 'local', label: 'Syndicator', at: savedAt },
      slots: [
        { slot: '胸部', baseline: 20, owned: [{ id: 1, name: '舊鎧甲', score: 20, where: '身上', stats: '力量 +5' }],
          now: [{ id: 5, bonus: [], name: '測試錠甲', req: 40, score: 30, gain: 10, priceCopper: 900, units: 1, stats: '力量 +9' },
            { id: 77, bonus: [], name: '賣掉的甲', req: 40, score: 28, gain: 8, priceCopper: 800, units: 1, stats: '力量 +8' },
            { id: 9966, bonus: [12733], name: '能量之測試鎧甲', req: 39, score: 26, gain: 6, priceCopper: 60000, units: 1, stats: '力量 +6' }],
          later: [] },
        { slot: '頭部', baseline: 40, owned: [], now: [], later: [] },
      ] } } },
  };
}

function setup(stored = {}) {
  const snapshots = { 'market-depth': market(), [OWNER_KEY]: owner(), 'character-exclusions': [], 'battle-net-token': 't', ...stored };
  const env = { SNAPSHOTS: { get: async key => snapshots[key] ?? null }, PROFILE_RATE: { limit: async () => ({ success: true }) } };
  const options = { now: () => now, marketUrl: 'https://data.example/market.json', auctionsUrl: 'https://data.example/auctions.json',
    fetch: async () => Response.json(catalog) };
  return { env, options, snapshots };
}

async function call(name, args, { env, options }, owner = true) {
  const request = new Request('https://worker.example/mcp', { method: 'POST',
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
  const { result, error } = await (await mcpResponse(request, env, { ...options, access: owner ? 'owner' : 'public' })).json();
  if (error) return { rpcError: error.code };
  const { text } = result.content[0];
  return result.isError ? { error: text } : JSON.parse(text);
}

test('私人 MCP：Bearer 或 /mcp/<key> 才是站主，其他 /mcp 照舊公開', () => {
  const env = { OWNER_MCP_KEY: KEY };
  const at = (path, headers = {}) => mcpAccess(new Request(`https://worker.example${path}`, { headers }), env, path);
  assert.equal(at('/mcp'), 'public');
  assert.equal(at('/mcp', { Authorization: `Bearer ${KEY}` }), 'owner');
  assert.equal(at('/mcp', { Authorization: 'Bearer wrong' }), 'public');
  assert.equal(at('/mcp', { Authorization: KEY }), 'public');
  assert.equal(at(`/mcp/${KEY}`), 'owner');
  for (const path of ['/mcp/', '/mcp/wrong', `/mcp/${KEY}/x`, `/mcp/${KEY}x`, '/mcp/%E0%A4%A']) assert.equal(at(path), 404);
  // Without the secret nothing is the owner's.
  assert.equal(mcpAccess(new Request('https://worker.example/mcp/'), {}, '/mcp/'), 404);
  assert.equal(mcpAccess(new Request('https://worker.example/mcp', { headers: { Authorization: 'Bearer ' } }), {}, '/mcp'), 'public');
});

test('Reader：Grok 與 Muse 各自使用唯讀 Bearer，獨立撤銷不影響 Gemini', async () => {
  const { env, snapshots } = setup();
  env.OWNER_MCP_KEY = KEY;
  env.MUSE_MCP_KEY = MUSE;
  env.GROK_MCP_KEY = GROK;
  env.OWNER_PUSH_TOKEN = PUSH;
  snapshots[OWNER_KEY].pushedAt = new Date().toISOString();
  const send = (token, method = 'tools/list', params = {}) => reader.fetch(new Request('https://worker.example/mcp', {
    method: 'POST', headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }), env).then(response => response.json());
  const list = async token => (await send(token)).result.tools;
  const inventory = { name: 'get_my_inventory', arguments: { item: 2 } };
  const tools = await list(MUSE);
  assert.deepEqual(tools.map(t => t.name), [
    'get_item_prices', 'get_item_trend', 'check_buy_list', 'check_price_alerts', 'get_character_professions',
    'get_my_inventory', 'get_gear_upgrades', 'get_my_ah_brief', 'get_my_buy_advice', 'get_my_buy_signals',
  ]);
  assert.ok(tools.every(t => t.annotations.readOnlyHint === true));
  assert.equal((await list(PUSH)).length, 5);
  for (const [binding, token, other] of [['GROK_MCP_KEY', GROK, MUSE], ['MUSE_MCP_KEY', MUSE, GROK]]) {
    assert.deepEqual(await list(token), tools);
    const { result } = await send(token, 'tools/call', inventory);
    assert.equal(JSON.parse(result.content[0].text).source, 'Syndicator');
    assert.equal((await reader.fetch(new Request(`https://worker.example/mcp/${token}`), env)).status, 404);
    delete env[binding];
    assert.equal((await list(token)).length, 5);
    assert.equal((await send(token, 'tools/call', inventory)).error.code, -32602);
    assert.equal((await list(other)).length, 10);
    assert.equal((await list(KEY)).length, 10);
    env[binding] = token;
  }
  delete env.OWNER_MCP_KEY;
  assert.equal((await list(MUSE)).length, 10);
  assert.equal((await list(GROK)).length, 10);
});

test('Reader：公開 /mcp 看不到私人工具，站主網址或 Bearer 才列出', async () => {
  const { env } = setup();
  env.OWNER_MCP_KEY = KEY;
  const list = async path => {
    const response = await reader.fetch(new Request(`https://worker.example${path}`, { method: 'POST',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), env);
    return response.ok ? (await response.json()).result.tools : response.status;
  };
  const open = await list('/mcp');
  assert.deepEqual(open.map(tool => tool.name),
    ['get_item_prices', 'get_item_trend', 'check_buy_list', 'check_price_alerts', 'get_character_professions']);
  assert.equal(open.some(tool => tool.description.includes('私人授權')), false);
  const mine = await list(`/mcp/${KEY}`);
  assert.deepEqual(mine.slice(5).map(tool => tool.name), ['get_my_inventory', 'get_gear_upgrades', 'get_my_ah_brief', 'get_my_buy_advice', 'get_my_buy_signals']);
  assert.match(mine[0].description, /source/u);
  assert.equal(await list('/mcp/wrong'), 404);
  const wrong = await reader.fetch(new Request('https://worker.example/mcp', { method: 'POST',
    headers: { Authorization: 'Bearer wrong' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), env);
  assert.equal((await wrong.json()).result.tools.length, 5);
  const bearer = await reader.fetch(new Request('https://worker.example/mcp', { method: 'POST',
    headers: { Authorization: `Bearer ${KEY}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }), env);
  assert.equal((await bearer.json()).result.tools.length, 10);
  const missing = await reader.fetch(new Request('https://worker.example/mcp/wrong', { method: 'POST', body: '{}' }), env);
  assert.deepEqual([missing.status, missing.headers.get('Access-Control-Allow-Origin')], [404, '*']);
  // The KV key has no public path.
  for (const path of ['/owner-snapshot.json', `/${OWNER_KEY}.json`]) {
    assert.equal((await reader.fetch(new Request(`https://worker.example${path}`), env)).status, 404);
  }
  assert.deepEqual(await call('get_my_inventory', {}, setup(), false), { rpcError: -32602 });
});

test('Publisher：OWNER_PUSH_TOKEN 才能讀寫，較舊的部分保留 KV 裡較新的', async () => {
  const kv = new Map();
  const writes = [];
  const env = { PUBLISH_TOKEN: 'other', OWNER_PUSH_TOKEN: PUSH, SNAPSHOTS: {
    get: async key => kv.has(key) ? JSON.parse(kv.get(key)) : null,
    put: async (key, value, options) => { writes.push([key, options]); kv.set(key, value); },
    delete: async key => kv.delete(key),
  } };
  const send = (method, body, token = PUSH) => publisher.fetch(new Request('https://publisher.example/owner-snapshot.json', {
    method, headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), env);
  const fresh = Date.now();
  const at = offset => new Date(fresh - offset * 60_000).toISOString();
  const first = { schema: 1, pushedAt: at(10), scan: { at: at(30), levels: {}, unread: [] },
    auctionator: { at: at(30), mode: '摘要模式', items: {} }, syndicator: { at: at(20), characters: [] }, gear: null };

  assert.equal((await send('PUT', first, null)).status, 401);
  assert.equal((await send('PUT', first, 'other')).status, 401); // the guild publish token is not enough
  for (const token of [MUSE, GROK]) {
    assert.equal((await send('PUT', first, token)).status, 401);
    assert.equal((await send('GET', undefined, token)).status, 401);
    assert.equal((await send('DELETE', undefined, token)).status, 401);
  }
  assert.equal((await send('GET', undefined, null)).status, 401);
  assert.equal((await send('GET')).status, 404);
  const stored = await send('PUT', first);
  assert.equal(stored.status, 200);
  assert.deepEqual((await stored.json()).sections.scan, { at: at(30), from: 'push' });
  assert.deepEqual(writes[0], [OWNER_KEY, { expirationTtl: 30 * 24 * 3600 }]);

  // Another computer with an older scan but a newer Syndicator save.
  const second = { schema: 1, pushedAt: at(1), scan: { at: at(300), levels: { 9: [[1, 1]] }, unread: [] },
    auctionator: null, syndicator: { at: at(2), characters: [{ name: '測試 角色' }] } };
  const merged = await (await send('PUT', second)).json();
  assert.deepEqual(merged.sections, { scan: { at: at(30), from: 'stored' }, auctionator: { at: at(30), from: 'stored' },
    syndicator: { at: at(2), from: 'push' }, gear: null, favorites: null, professions: null, quests: null, shop: null });
  const now = await (await send('GET')).json();
  assert.deepEqual([now.pushedAt, now.scan.levels, now.syndicator.characters.length], [at(1), {}, 1]);

  for (const bad of [{ ...first, schema: 2 }, { ...first, pushedAt: new Date(fresh + 3600e3).toISOString() },
    { ...first, scan: { at: at(1), levels: [] , unread: [] } }, { ...first, syndicator: { at: 'soon', characters: [] } },
    { ...first, auctionator: { at: at(1), items: {}, random: [] } }]) {
    assert.equal((await send('PUT', bad)).status, 400);
  }
  const huge = await publisher.fetch(new Request('https://publisher.example/owner-snapshot.json', { method: 'PUT',
    headers: { Authorization: `Bearer ${PUSH}` }, body: ' '.repeat(4 * 1024 * 1024 + 1) }), env);
  assert.equal(huge.status, 413);
  assert.equal((await send('POST', first)).status, 405);
  assert.equal((await send('DELETE')).status, 204);
  assert.equal(kv.has(OWNER_KEY), false);
});

test('快照驗證與合併：缺的部分不蓋掉已存的', () => {
  const snapshot = owner();
  assert.equal(validOwnerSnapshot(snapshot, now), true);
  assert.equal(validOwnerSnapshot({ schema: 1, pushedAt: minutes(1) }, now), true);
  assert.equal(validOwnerSnapshot({ ...snapshot, gear: { at: minutes(1) } }, now), false);
  const { merged, kept } = mergeOwnerSnapshot(snapshot, { schema: 1, pushedAt: minutes(0) });
  assert.equal(merged.scan, snapshot.scan);
  assert.deepEqual(kept.gear, { at: snapshot.gear.at, from: 'stored' });
});

test('同一角色的裝備比較優先看角色存檔，避免新掛價帶回舊等級', () => {
  const current = owner();
  const other = owner({ savedAt: minutes(300) });
  other.gear.specs.ret.level = other.syndicator.characters[0].level = 38;
  other.gear.at = other.gear.specs.ret.listings.at = minutes(1);

  const { merged, kept } = mergeOwnerSnapshot(current, other);
  assert.equal(merged.gear, current.gear);
  assert.equal(kept.gear.from, 'stored');
  assert.equal(mergeOwnerSnapshot(other, current).merged.gear, current.gear);

  // 同一份存檔重算時，仍採用較新的行情。
  const repriced = owner();
  repriced.gear.specs.ret.listings.at = minutes(15); // 兩份行情都比存檔早，gear.at 相同
  assert.equal(mergeOwnerSnapshot(current, repriced).merged.gear, repriced.gear);
  assert.equal(mergeOwnerSnapshot(repriced, current).merged.gear, repriced.gear);

  // 舊格式缺角色時間時，沿用 gear.at。
  delete other.gear.specs.ret.characterData;
  assert.equal(mergeOwnerSnapshot(current, other).merged.gear, other.gear);
  assert.equal(mergeOwnerSnapshot(other, current).merged.gear, other.gear);
});

test('價格來源：同一次造訪 DF 價階優先，拍賣小幫手補 DF 沒讀到的，三小時外不採用', () => {
  const sources = priceSources(market(), owner(), now);
  assert.deepEqual(sources.map(source => [source.kind, source.usable]), [['scan', true], ['auctionator', true], ['api', true]]);
  const late = priceSources(market(minutes(1)), owner({ scanAt: minutes(200), auctionatorAt: minutes(100) }), now);
  assert.deepEqual(late.map(source => [source.kind, source.usable]), [['api', true], ['auctionator', true], ['scan', false]]);
  // A visit apart: the newer one goes first.
  const apart = priceSources(null, owner({ scanAt: minutes(100), auctionatorAt: minutes(60) }), now);
  assert.deepEqual(apart.map(source => source.kind), ['auctionator', 'scan']);
});

test('get_item_prices（站主）：逐項標出來源與兩邊時間，隨機屬性分詞綴', async () => {
  const data = await call('get_item_prices', { items: [{ query: 2, quantity: 5 }, 4, 5, 8, 9966] }, setup());
  assert.equal(data.updatedAtTaipei, '2026-11-24 10:40'); // the scan: same visit as Auctionator, and it goes first
  assert.deepEqual(data.sources.map(({ kind, atTaipei }) => [kind, atTaipei]),
    [['scan', '2026-11-24 10:40'], ['auctionator', '2026-11-24 10:41'], ['api', '2026-11-24 10:10']]);
  assert.equal(data.sources[1].label, '拍賣小幫手完整掃描（摘要模式）');
  const [herb, ore, bar, cloth, armor] = data.items;
  assert.deepEqual([herb.source, herb.minPriceCopper, herb.totalAvailable, herb.buyFill.totalCopper], ['scan', 90, 10, 90 * 3 + 120 * 2]);
  assert.deepEqual([ore.source, ore.minPriceCopper, ore.totalAvailable, ore.depthUnknown], ['auctionator', 1500, 6, true]);
  assert.match(ore.depthNote, /最低價/u);
  assert.deepEqual([bar.source, bar.totalAvailable, bar.minPriceCopper], ['scan', 0, null]); // the scan saw none listed
  assert.deepEqual([cloth.source, cloth.minPriceCopper], ['scan', 1200]);
  assert.deepEqual(armor.randomSuffixes.rows.map(row => [row.bonusId, row.minPriceCopper]), [[12727, 48000], [12733, 60000]]);

  // A newer official snapshot wins; a stale scan is listed but not used.
  const later = setup({ 'market-depth': market(minutes(1)), [OWNER_KEY]: owner({ scanAt: minutes(200), auctionatorAt: minutes(199) }) });
  const fresh = await call('get_item_prices', { items: [2] }, later);
  assert.deepEqual([fresh.items[0].source, fresh.items[0].minPriceCopper], ['api', 100]);
  assert.deepEqual(fresh.sources.filter(source => source.used === false).map(source => source.kind), ['scan', 'auctionator']);

  // No usable source at all.
  const none = setup({ 'market-depth': market(minutes(181)), [OWNER_KEY]: owner({ scanAt: minutes(200), auctionatorAt: minutes(199) }) });
  assert.match((await call('get_item_prices', { items: [2] }, none)).error, /三小時/u);
  // The public endpoint keeps the official ladder only.
  const open = await call('get_item_prices', { items: [2] }, setup(), false);
  assert.deepEqual([open.items[0].minPriceCopper, 'source' in open.items[0], 'sources' in open], [100, false, false]);
});

test('check_buy_list 與 check_price_alerts（站主）：用最新來源判斷並附來源', async () => {
  const list = await call('check_buy_list', { items: [{ query: 2, buyBelowCopper: 95 }, { query: 4, buyBelowCopper: 1500 }] }, setup());
  assert.deepEqual(list.items.map(item => [item.status, item.source]), [['buy_now', 'scan'], ['at_trigger_plenty', 'auctionator']]);
  assert.equal(list.items[1].depthUnknown, true);
  const alerts = await call('check_price_alerts', { items: [{ itemId: 2, maxUnitPriceCopper: 95 }, { itemId: 4, maxUnitPriceCopper: 1000 }],
    includeNonMatches: true, snapshotHour: 'previous' }, setup());
  assert.deepEqual(alerts, { status: 'match', updatedAtTaipei: '2026-11-24 10:40',
    sourcesTaipei: { scan: '2026-11-24 10:40', auctionator: '2026-11-24 10:41', api: '2026-11-24 10:10' },
    alerts: [{ itemId: 2, minPriceText: '90c', maxUnitPriceText: '95c', unitsAtOrBelowTrigger: 3,
      tiers: [['90c', 3], ['1.20s', 7]], source: 'scan' }],
    nonMatches: [{ itemId: 4, minPriceText: '15.00s', source: 'auctionator', depthUnknown: true }] });
  assert.equal((await call('check_price_alerts', { items: [{ itemId: 2, maxUnitPriceCopper: 95 }] }, setup())).status, 'stale');
});

test('get_item_trend（站主）：即時價階用最新來源', async () => {
  const context = setup();
  const hour = now / 3600e3;
  context.options.fetch = async target => Response.json(target.endsWith('/market.json') ? catalog
    : { updatedAt: minutes(50), hourlyFrom: hour - 100, hours: [hour - 1], items: { 2: [5, [[hour - 1, 100]]] } });
  const data = await call('get_item_trend', { items: [2] }, context);
  assert.deepEqual([data.items[0].liveSource, data.items[0].liveTiers[0].priceCopper], ['scan', 90]);
  assert.equal(data.liveSources.length, 3);
});

test('get_character_professions（站主）：等級取較高的一邊並列出兩邊時間', async t => {
  t.mock.method(globalThis, 'fetch', async target => {
    const path = decodeURIComponent(new URL(target).pathname);
    if (path.endsWith('/測試-角色') || path.endsWith('/路人-甲')) {
      return Response.json({ id: 321, name: '測試', surname: '角色', level: 40, character_class: { id: 2 } },
        { headers: { 'Last-Modified': 'Mon, 23 Nov 2026 12:00:00 GMT' } });
    }
    return Response.json(path.endsWith('/professions') ? { primaries: [] } : {});
  });
  const data = await call('get_character_professions', { slug: '測試-角色' }, setup());
  assert.deepEqual([data.level, data.levelSource], [41, 'syndicator']);
  assert.deepEqual(data.levelSources, {
    api: { level: 40, updatedAt: '2026-11-23T12:00:00.000Z', updatedAtTaipei: '2026-11-23 20:00' },
    syndicator: { level: 41, savedAt: minutes(10), savedAtTaipei: '2026-11-24 10:50' } });
  assert.match(data.professionsNote, /角色 API/u);
  const stranger = await call('get_character_professions', { slug: '路人-甲' }, setup());
  assert.equal('levelSources' in stranger, false);
  const open = await call('get_character_professions', { slug: '測試-角色' }, setup(), false);
  assert.deepEqual([open.level, 'levelSources' in open], [40, false]);
});

test('get_my_inventory：無篩選只列件數，可依角色或物品找', async () => {
  const context = setup();
  const all = await call('get_my_inventory', {}, context);
  assert.equal(all.savedAtTaipei, '2026-11-24 10:50');
  assert.deepEqual(all.characters.map(person => [person.name, person.className, person.level]),
    [['測試 角色', '聖騎士', 41], ['測試 小號', '術士', 1]]);
  assert.deepEqual(all.characters[0].parts.bags, { label: '背包', kinds: 2, units: 26 });
  assert.equal(all.characters[0].moneyText, '123.46g');
  const herb = await call('get_my_inventory', { item: '測試草' }, context);
  assert.deepEqual(herb.characters.map(person => Object.keys(person.parts)), [['bags', 'bank']]);
  assert.deepEqual(herb.characters[0].parts.bags.items, [{ id: 2, name: '測試草', count: 25 }]);
  const byId = await call('get_my_inventory', { item: 9966, parts: ['bags'] }, context);
  assert.deepEqual(byId.characters[0].parts.bags.items, [{ id: 9966, name: '測試鎧甲', count: 1, bonusIds: [12733] }]);
  const alt = await call('get_my_inventory', { character: '小號' }, context);
  assert.deepEqual(alt.characters.map(person => person.name), ['測試 小號']);
  assert.deepEqual(alt.characters[0].parts.bags.items, [{ id: 8, name: '測試布', count: 4 }]);
  for (const args of [{ parts: ['void'] }, { parts: [] }, { item: 0 }, { item: ' ' }, { character: 5 }]) {
    assert.match((await call('get_my_inventory', args, context)).error, /必須/u);
  }
  assert.match((await call('get_my_inventory', {}, setup({ [OWNER_KEY]: null }))).error, /owner_sync/u);
});

test('get_gear_upgrades：官方 API 較新時逐項附目前官方價', async () => {
  const data = await call('get_gear_upgrades', { spec: 'ret', slot: '胸' }, setup());
  const [plan] = data.specs;
  assert.deepEqual([plan.listings.atTaipei, plan.character.label, plan.slots.length], ['2026-11-24 09:20', 'Syndicator', 1]);
  assert.match(plan.apiRecheck.note, /apiNow/u);
  const [fixed, gone, random] = plan.slots[0].now;
  assert.deepEqual(fixed.apiNow, { minPriceCopper: 1000, minPriceText: '10.00s', units: 4,
    buyoutCopper: 1000, vendorSellCopper: 350, netCostCopper: 650 });
  assert.equal(fixed.netCostCopper, 550);
  assert.deepEqual(gone.apiNow, { listed: false });
  assert.equal(random.netCostCopper, 40000);
  assert.equal(random.apiNow, null);
  // Listings newer than the official snapshot need no recheck.
  const current = setup({ 'market-depth': market(minutes(150)) });
  const plain = await call('get_gear_upgrades', {}, current);
  assert.equal('apiRecheck' in plain.specs[0], false);
  assert.equal('apiNow' in plain.specs[0].slots[0].now[0], false);
  assert.equal(plain.specs[0].slots.length, 2);
  assert.match((await call('get_gear_upgrades', { spec: 'holy' }, current)).error, /ret/u);
  assert.match((await call('get_gear_upgrades', {}, setup({ [OWNER_KEY]: { ...owner(), gear: null } }))).error, /owner_sync/u);
});

test('升級後只同步了庫存時，私人查詢不採用舊等級的裝備評分', async () => {
  const snapshot = owner();
  snapshot.syndicator.at = minutes(1);
  snapshot.syndicator.characters[0].level = 42;
  const ctx = setup({ [OWNER_KEY]: snapshot });
  const gear = await call('get_gear_upgrades', { spec: 'ret' }, ctx);
  assert.match(gear.error, /42 級.*41 級.*owner_sync/u);
  const brief = await call('get_my_ah_brief', { category: '裝備' }, ctx);
  assert.equal(brief.level, 42);
  assert.equal([...brief.buy, ...brief.watch].some(item => item.id === 5), false);
});

test('60 級坦補用合併後的庫存扣掉已買和已貼護甲片，雲端清單取代過時星號', async () => {
  const snapshot = owner();
  snapshot.syndicator.characters[0].level = 60;
  const { ret } = snapshot.gear.specs;
  snapshot.gear.specs = { prot: { ...ret, label: '防護', level: 60, slots: [] },
    holy: { ...ret, label: '神聖', level: 60, slots: [{ ...ret.slots[0], now: [{ ...ret.slots[0].now[0], id: 8 }] }] } };
  const targets = [7719, 9966, 2, 5, 8, 279258].map(id => ({ id, name: '物品' + id, maxCopper: 123,
    ...(id === 279258 ? { applyTo: 7719, enchant: 8719 } : {}) }));
  const old = owner({ savedAt: minutes(30) });
  old.favorites = { at: minutes(1), character: snapshot.gear.character, items: [{ id: 22383 }] };
  const { merged } = mergeOwnerSnapshot(snapshot, old, targets);
  assert.equal(validOwnerSnapshot(merged, now), true);
  assert.deepEqual(merged.favorites.items.map(r => r.id), [8, 279258]);
  const ctx = setup({ [OWNER_KEY]: merged });
  const brief = await call('get_my_ah_brief', { category: '星號' }, ctx);
  assert.equal(brief.favoritesCount, 2);
  assert.equal(brief.watch.find(r => r.id === 8).limit, 123);
  assert.match(brief.watch.find(r => r.id === 8).purpose, /神聖/u);
  assert.equal((await call('get_gear_upgrades', { spec: 'holy' }, ctx)).specs[0].level, 60);
  snapshot.syndicator.characters[0].enchants = [[7719, 8719]];
  assert.deepEqual(mergeOwnerSnapshot(merged, snapshot, targets).merged.favorites.items.map(r => r.id), [8]);
});

test('比裝和練功快訊都帶出同一份本機評分來源，舊快照仍能查詢', async () => {
  const snapshot = owner();
  const source = 'Forever Leveling BiS v1.16.2 40–44 級，預設權重，含單件特效';
  snapshot.gear.specs.ret.weightsSource = source;
  const ctx = setup({ [OWNER_KEY]: snapshot });
  const gear = await call('get_gear_upgrades', {}, ctx);
  assert.equal(gear.specs[0].weightsSource, source);
  assert.equal((await call('get_my_ah_brief', {}, ctx)).weightsSource, source);
  assert.equal((await call('get_gear_upgrades', {}, setup())).specs[0].weightsSource, null);
});

test('手機練功快訊依核對過的價階回傳裝備三個金額', async () => {
  const ctx = setup({ 'market-depth': market(minutes(7)) });
  const result = await call('get_my_ah_brief', { category: '裝備' }, ctx);
  const row = result.watch.find(entry => entry.id === 5);
  assert.deepEqual([row.buyoutCopper, row.vendorSellCopper, row.netCostCopper], [1000, 350, 650]);
  const random = result.watch.find(entry => entry.id === 9966);
  assert.equal(random.netCostCopper, null);
});

test('練功快訊只供私人 MCP，星號尚未同步時仍能分辨已知及缺資料', async () => {
  const ctx = setup();
  const result = await call('get_my_ah_brief', {}, ctx);
  assert.equal(result.level, 41);
  assert.equal(result.favoritesAt, null);
  assert.equal(result.buy.length, 0);
  assert.ok(result.sources.every(s => s.atTaipei));
  assert.ok((await call('get_my_ah_brief', { category: 'unknown' }, ctx)).error);
  const hidden = await call('get_my_ah_brief', {}, ctx, false);
  assert.ok(hidden.rpcError || hidden.error);
});

test('移除最後一顆星後，同一次掃描的舊存檔無法把它加回', () => {
  const section = (savedAt, items) => ({ at: minutes(30), savedAt, character: '甲-乙', items });
  const newer = { ...owner(), favorites: section(minutes(8), []) };
  const old = { ...owner(), favorites: section(minutes(12), [{ id: 1 }]) };
  assert.deepEqual(mergeOwnerSnapshot(newer, old).merged.favorites.items, []);
  assert.deepEqual(mergeOwnerSnapshot(old, newer).merged.favorites.items, []);
});

test('獨立全場快照可從私人 MCP 查價及讀到與遊戲內一致的摘要', async () => {
  const player = owner({ scanAt: minutes(10), auctionatorAt: minutes(5) });
  player.scan.origin = 'forever-ah';
  player.scan.summary = { historyAt: minutes(25), watch: [], disenchant: [],
    deals: [{ id: 2, price: 90, count: 3, median: 130 }] };
  const ctx = setup({ 'market-depth': market(minutes(25)), [OWNER_KEY]: player });
  const prices = await call('get_item_prices', { items: [2] }, ctx);
  assert.equal(prices.sources.find(source => source.kind === 'scan').label, '永恆拍賣買點掃描');
  assert.equal(prices.sources[0].label, '永恆拍賣買點掃描', '同一趟的摘要掃描不能取代完整價階');
  ctx.snapshots['market-depth'] = market(minutes(7));
  const current = await call('get_item_prices', { items: [2] }, ctx);
  assert.equal(current.sources[0].kind, 'api');
  const brief = await call('get_my_ah_brief', {}, ctx);
  assert.deepEqual(brief.gameScan, { at: player.scan.at, ...player.scan.summary });
  assert.equal((await call('get_my_ah_brief', {}, ctx, false)).gameScan, undefined);
});
