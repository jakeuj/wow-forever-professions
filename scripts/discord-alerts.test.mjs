import assert from 'node:assert/strict';
import test from 'node:test';
import { DiscordAlerts, opportunities } from '../guild/worker/discord.mjs';
import publisher from '../guild/worker/publish.mjs';
import { levelingBrief } from '../market/leveling-brief.mjs';

const now = Date.now();
const at = new Date(now).toISOString();
const potion = { category: '救急', id: 3928, name: '治療藥水', purpose: '回血', quantity: 2, total: 600,
  low: 300, limit: 360, status: '可買', at };
function report(buy, watch = []) {
  return { character: '測試角色', marketAt: at, brief: { inventoryAt: at, historyAt: at, gearAt: at, level: 40, buy, watch } };
}
function fixture() {
  const store = new Map();
  const storage = { get: async key => structuredClone(store.get(key)), put: async (key, value) => store.set(key, structuredClone(value)) };
  const env = { DISCORD_WEBHOOK_URL: 'configured', SNAPSHOTS: { get: async () => null } };
  const server = new DiscordAlerts({ storage }, env);
  let input = report([]);
  const messages = [];
  server.brief = async () => input;
  server.post = async text => { messages.push(text); return 'sent'; };
  const hourly = [];
  server.postSilent = async text => { messages.push(text); hourly.push(['post', text]); return { result: 'sent', id: String(900 + hourly.length) }; };
  server.edit = async (id, text) => { messages.push(text); hourly.push(['edit', id, text]); return 'sent'; };
  const call = async action => (await server.fetch(new Request('https://internal/' + action))).json();
  return { server, messages, hourly, store, call, setInput: value => { input = value; } };
}

test('測試只發一次且先於買點，同時檢查合併命中，跨台灣日期不重發持續低價', async () => {
  const f = fixture();
  f.setInput(report([potion, { ...potion, id: 20, name: '另一瓶藥水' }]));
  await f.call('check');
  assert.equal(f.messages.length, 0);
  await Promise.all([f.call('test'), f.call('test')]);
  assert.equal((await f.call('status')).budgetUsed, 0);
  await Promise.all([f.call('check'), f.call('check')]);
  assert.equal(f.messages.length, 2);
  assert.match(f.messages[1], /治療藥水 ×2/u);
  assert.match(f.messages[1], /另一瓶藥水/u);
  f.store.get('alerts').day = '2020-01-01';
  assert.equal((await f.call('check')).budgetUsed, 0);
  assert.equal(f.messages.length, 2);
});

test('已回漲才重新提醒，每日兩則；額滿的未送品隔日仍有買點才發', async () => {
  const f = fixture();
  await f.call('test');
  f.setInput(report([potion]));
  await f.call('check');
  f.setInput(report([], [{ ...potion, status: '行情待更新' }]));
  await f.call('check');
  f.setInput(report([potion]));
  assert.equal((await f.call('check')).result, 'no_new_match');
  f.setInput(report([], [{ ...potion, status: '等價格回落' }]));
  await f.call('check');
  f.setInput(report([potion]));
  assert.equal((await f.call('check')).budgetUsed, 2);
  f.setInput(report([{ ...potion, id: 30 }]));
  assert.equal((await f.call('check')).result, 'daily_limit');
  f.store.get('alerts').day = '2020-01-01';
  assert.equal((await f.call('check')).budgetUsed, 1);
  assert.equal(f.messages.length, 4);
});

test('過期庫存、舊價階、冷門任務材料、未到等級或缺完整價階不推', async () => {
  const input = report([{ ...potion, category: '任務備料' }, { ...potion, category: '裝備', level: 41 },
    { ...potion, depthUnknown: true }, { ...potion, at: '2020-01-01' }]);
  assert.equal(opportunities(input, {}, now).matches.size, 0);
  input.brief.inventoryAt = '2020-01-01';
  assert.equal(opportunities(input, {}, now), null);
});

test('令狀須指定地圖、到價且需付款；過期材料不發', () => {
  const input = report([]);
  const writ = { id: 1, zone: '菲拉斯', name: '令狀', cost: 15000, per100: 12000,
    lines: [{ quantity: 1, at }] };
  input.brief.supplies = { writs: [writ] };
  const env = { DISCORD_WRIT_ZONE: '菲拉斯', DISCORD_WRIT_MAX_PER_100_COPPER: '12000' };
  assert.equal(opportunities(input, {}, now).matches.size, 0);
  assert.equal(opportunities(input, { ...env, DISCORD_WRIT_ZONE: '荊棘谷' }, now).matches.size, 0);
  assert.equal(opportunities(input, env, now).matches.size, 1);
  writ.lines[0].at = '2020-01-01';
  assert.equal(opportunities(input, env, now).matches.size, 0);
});

test('明確拒收可重試；送達不明保留名額以免重複', async () => {
  const f = fixture();
  await f.call('test');
  f.setInput(report([potion]));
  f.server.post = async () => 'discord_http_429';
  assert.equal((await f.call('check')).budgetUsed, 0);
  f.server.post = async () => 'delivery_unknown';
  assert.equal((await f.call('check')).budgetUsed, 1);
  f.server.post = () => assert.fail('不得重送');
  assert.equal((await f.call('check')).result, 'no_new_match');
});

test('站主親眼確認後才解除收件未明，同一則測試不重發', async () => {
  const f = fixture();
  const confirm = () => f.server.fetch(new Request('https://internal/confirm-test'));
  assert.equal((await confirm()).status, 409);
  f.server.post = async text => { f.messages.push(text); return 'delivery_unknown'; };
  await f.call('test');
  await f.call('test');
  f.setInput(report([potion]));
  assert.equal((await f.call('check')).lastCheck, null);
  assert.equal((await (await confirm()).json()).testConfirmedBy, 'owner');
  assert.equal((await f.call('test')).budgetUsed, 0);
  assert.equal(f.messages.length, 1);
  await f.call('check');
  assert.equal(f.messages.length, 2);
});

test('Webhook 要求收件回條、保留指定討論串，收到訊息編號才記錄成功', async t => {
  const f = fixture();
  f.server.env.DISCORD_WEBHOOK_URL = 'https://discord.com/api/webhooks/100/example?thread_id=200';
  delete f.server.post;
  const outbound = t.mock.method(globalThis, 'fetch', async (target, init) => {
    const url = new URL(target);
    assert.equal(url.searchParams.get('wait'), 'true');
    assert.equal(url.searchParams.get('thread_id'), '200');
    assert.equal(init.method, 'POST');
    assert.equal(init.redirect, 'manual');
    assert.deepEqual(JSON.parse(init.body).allowed_mentions, { parse: [] });
    return Response.json({ id: '123456789012345678' });
  });
  assert.equal((await f.call('test')).testConfirmedBy, 'discord');
  await f.call('test');
  assert.equal(outbound.mock.callCount(), 1);
});

test('整點報告內容與發送操作只供站主，唯讀請求不會發訊息', async () => {
  const base = 'https://publish.example/discord-alerts/';
  const env = { OWNER_PUSH_TOKEN: 'owner', PUBLISH_TOKEN: 'guild' };
  for (const [action, method] of [['test', 'POST'], ['hourly', 'POST'], ['hourly-preview', 'GET'],
    ['daily', 'POST'], ['daily-preview', 'GET']]) {
    for (const token of ['', 'guild']) {
      const req = new Request(base + action, { method, headers: { Authorization: 'Bearer ' + token } });
      assert.equal((await publisher.fetch(req, env)).status, 401);
    }
    const wrongMethod = method === 'GET' ? 'POST' : 'GET';
    const req = new Request(base + action, { method: wrongMethod, headers: { Authorization: 'Bearer owner' } });
    assert.equal((await publisher.fetch(req, env)).status, 405);
  }
});

const morning = '2026-12-02T10:00:00+08:00';
const auctionAt = '2026-12-02T09:41:00+08:00';
const official = { schema: 1, region: 'tw', ruleset: 1, house: 113, source: 'official', updatedAt: auctionAt,
  depth: { 279960: [[500, 4]], 3928: null } };
const disenchantDepth = {
  647: [[27999, 2], [29000, 4]], 833: [[25000, 1]], 20725: [[40000, 3]],
  811: [[28000, 1]], // After the sale fee, the expected profit is exactly 1 gold.
  720: [[50000, 1]], 11084: [[70000, 2]], // Guaranteed profit, but the buyout is exactly 5 gold.
  15324: [[37700, 1]], 16204: [[2428, 69]], 16203: [[46567, 10]], 14344: [[32099, 11]], // Some outcomes lose money.
  754: [[10000, 1]], // Missing a material price.
};
function dailyFixture(t, buy = []) {
  t.mock.method(Date, 'now', () => Date.parse(morning));
  const f = fixture();
  f.server.env.SNAPSHOTS = { get: async () => official };
  const input = report(buy);
  input.marketAt = input.brief.historyAt = input.brief.inventoryAt = auctionAt;
  f.setInput(input);
  return { ...f, input };
}

test('庫存和歷史不可用時，整點報告與每次檢查仍以官方價階篩出拆解買點', async t => {
  const f = dailyFixture(t);
  f.server.brief = async () => { throw Error('個人存檔無法取得'); };
  f.server.env.SNAPSHOTS.get = async () => ({ ...official, depth: disenchantDepth });
  const { content } = await f.call('hourly-preview');
  const checkList = message => {
    assert.match(message, /附魔拆解買點/u);
    assert.match(message, /命運｜一口價 2金 79銀 99銅 ×2｜每件預期淨利 \+1金 0銀 1銅｜回本 100%/u);
    assert.ok(message.includes('生命徽章') && message.indexOf('生命徽章') < message.indexOf('命運'));
    assert.doesNotMatch(message, /密林戰斧|打鬥者手套|伯恩賽德步槍|復仇短劍/u);
  };
  checkList(content);
  await f.call('test');
  assert.equal((await f.call('hourly')).hourly.result, 'sent');
  assert.equal(f.messages.at(-1), content);
  const result = await f.call('check');
  assert.equal(result.result, 'sent');
  assert.equal(result.budgetUsed, 1);
  assert.deepEqual(result.disenchant, { at: auctionAt, matches: 2 });
  checkList(f.messages.at(-1));
  assert.equal((await f.call('check')).result, 'no_new_match');
  assert.equal(f.messages.length, 3);
});

test('過期、倒退或缺材料行情不會重置已提醒品項，回漲後再次符合則會提醒', async t => {
  const f = dailyFixture(t);
  f.setInput(null);
  let snapshot;
  f.server.env.SNAPSHOTS.get = async () => snapshot;
  const quote = (time, buyout, material = [[40000, 3]]) => ({ ...official, updatedAt: `2026-12-02T${time}:00+08:00`,
    depth: { 647: [[buyout, 1]], 20725: material } });
  await f.call('test');
  snapshot = quote('07:00', 20000);
  assert.match((await f.call('hourly-preview')).content, /官方價階待更新/u);
  assert.equal((await f.call('check')).disenchant, null);
  snapshot = quote('09:40', 20000);
  assert.equal((await f.call('check')).result, 'sent');
  snapshot = quote('09:39', 35000);
  assert.equal((await f.call('check')).result, 'older_snapshot');
  snapshot = quote('09:41', 20000, null);
  assert.equal((await f.call('check')).result, 'no_new_match');
  snapshot = quote('09:42', 20000);
  assert.equal((await f.call('check')).result, 'no_new_match');
  snapshot = quote('09:43', 35000);
  assert.equal((await f.call('check')).result, 'no_new_match');
  snapshot = quote('09:44', 20000);
  assert.equal((await f.call('check')).result, 'sent');
  assert.equal(f.messages.length, 3);
});

test('個人與拆解買點同則發送，拆解先列十種，後續檢查可列其餘', async t => {
  const f = dailyFixture(t, [{ ...potion, at: auctionAt }]);
  const ids = [647, 811, 833, 1168, 1263, 1443, 2099, 2244, 2245, 2246, 16982];
  const depth = Object.fromEntries(ids.map((id, index) => [id, [[10000 + index, 1]]]));
  f.server.env.SNAPSHOTS.get = async () => ({ ...official, depth: { ...depth, 20725: [[40000, 3]] } });
  await f.call('test');
  const { content } = await f.call('hourly-preview');
  assert.equal(content.match(/每件預期淨利 \+/gu).length, 10);
  assert.ok(content.length <= 2000);
  assert.equal((await f.call('check')).budgetUsed, 1);
  assert.match(f.messages.at(-1), /治療藥水 ×2/u);
  assert.match(f.messages.at(-1), /另有 1 種符合條件/u);
  assert.doesNotMatch(f.messages.at(-1), /熔岩犬皮靴/u);
  assert.ok(f.messages.at(-1).length <= 2000);
  assert.equal((await f.call('check')).budgetUsed, 2);
  assert.match(f.messages.at(-1), /熔岩犬皮靴/u);
  assert.doesNotMatch(f.messages.at(-1), /命運|治療藥水/u);
});

const libramWatch = { id: 23203, name: '熱情聖契', maxCopper: 750000 };
const diamondWatch = { id: 18335, name: '原始黑鑽石', maxCopper: 200000 };
const swordWatch = { id: 22383, name: '聖劍', maxCopper: 4999999 };
const hourlySettings = { DISCORD_HOURLY_ONLY: true, DISCORD_MARKET_ALERTS: true,
  DISCORD_PRICE_WATCH: [diamondWatch, swordWatch], DISCORD_HOURLY_EXCLUDE_IDS: [12803, 23203] };

test('整點預覽依 60 級坦補庫存排除已買裝備並改用團本常用品', async t => {
  const f = dailyFixture(t);
  f.server.env.DISCORD_PRICE_WATCH = [diamondWatch, swordWatch];
  f.input.owner = { gear: { character: '甲', specs: { holy: { level: 60 } } },
    syndicator: { characters: [{ slug: '甲', level: 60, classId: 2, bags: [[swordWatch.id, 1]] }] } };
  const { content } = await f.call('hourly-preview');
  assert.match(content, /極效法力藥水/u);
  assert.match(content, /原始黑鑽石/u);
  assert.doesNotMatch(content, /聖劍|超強治療藥水|美味鹿肉小漢堡/u);
  assert.equal(f.messages.length, 0);
});

test('聖劍材料逐檔計入限價內可買數量，部分到價也在原整點報告提示', async t => {
  const f = dailyFixture(t);
  Object.assign(f.server.env, hourlySettings, { DISCORD_PRICE_WATCH: [diamondWatch, swordWatch,
    { id: 13512, name: '超級能量精煉藥水', maxCopper: 105000, quantity: 2 },
    { id: 12810, name: '魔化皮', maxCopper: 18500, quantity: 4 }] });
  const depth = { 13512: [[105000, 12]], 12810: [[18400, 1], [18500, 2], [18501, 10]] };
  const market = { ...official, depth };
  f.server.notificationData = async () => [market, null, null];
  await f.call('hourly');
  assert.match(f.messages[0], /超級能量精煉藥水　10金 50銀 0銅 ×12，已到價.*限價內可買 2\/2，小計 21金 0銀 0銅/u);
  assert.match(f.messages[0], /魔化皮　1金 84銀 0銅 ×1，已到價.*限價內可買 3\/4，小計 5金 54銀 0銅/u);
  assert.ok(f.messages[0].length <= 2000);
  await f.call('hourly');
  depth[13512] = [[105001, 5]];
  delete depth[12810];
  await f.call('hourly');
  assert.match(f.messages[1], /超級能量精煉藥水　.*等價格回落.*限價內可買 0\/2/u);
  assert.match(f.messages[1], /魔化皮　無掛單.*限價內可買 0\/4/u);
  assert.deepEqual(f.hourly.map(([action]) => action), ['post', 'edit']);
  depth[12810] = null;
  assert.match((await f.call('hourly-preview')).content, /魔化皮　價階無法判讀.*需 4 件/u);
  market.updatedAt = '2026-12-02T07:00:00+08:00';
  assert.doesNotMatch((await f.call('hourly-preview')).content, /已到價|限價內可買/u);
});

test('整點報告追蹤聖劍成品低於 500 金、原始黑鑽石不超過 20 金，設計圖和普通黑鑽石不算', async t => {
  const f = dailyFixture(t);
  f.setInput(null);
  Object.assign(f.server.env, hourlySettings);
  const depth = { 22389: [[100, 1]], 11754: [[100, 9]] };
  const market = { ...official, depth };
  f.server.notificationData = async () => [market, null, null];
  const preview = await f.call('hourly-preview');
  assert.match(preview.content, /聖劍　無掛單/u);
  assert.match(preview.content, /原始黑鑽石　無掛單/u);
  depth[22383] = [[5000000, 1]];
  depth[18335] = [[200001, 1]];
  await f.call('hourly');
  assert.match(f.messages[0], /聖劍　500金 0銀 0銅 ×1，等價格回落/u);
  assert.match(f.messages[0], /原始黑鑽石　20金 0銀 1銅 ×1，等價格回落/u);
  depth[22383] = [[4999999, 1], [5000000, 2]];
  depth[18335] = [[200000, 2], [210000, 5]];
  const status = await f.call('hourly');
  assert.equal(status.budgetUsed, 0);
  assert.deepEqual(f.hourly.map(([action]) => action), ['post', 'edit']);
  assert.match(f.messages[1], /聖劍　499金 99銀 99銅 ×1，已到價（上限 499金 99銀 99銅）/u);
  assert.match(f.messages[1], /原始黑鑽石　20金 0銀 0銅 ×2，已到價（上限 20金 0銀 0銅）/u);
  assert.equal(f.messages[1].match(/指定價追蹤/gu).length, 1);
  market.updatedAt = '2026-12-02T07:00:00+08:00';
  assert.match((await f.call('hourly-preview')).content, /原始黑鑽石　官方價階待更新/u);
});

test('整點報告從庫存建議和舊掃描排除生命精華、熱情聖契，並套用聖劍的新上限', async t => {
  const f = dailyFixture(t);
  Object.assign(f.server.env, hourlySettings);
  const depth = { 12803: [[20000, 2]], 23203: [[700000, 1]], 18335: [[190000, 1]], 22383: [[5000000, 2]] };
  const items = { 12803: { low: 21000, median: 25000, high: 30000 },
    23203: { low: 750000, median: 1000000, high: 1200000 } };
  f.input.nameOf = id => ({ 12803: '生命精華', 23203: libramWatch.name, 18335: diamondWatch.name, 22383: swordWatch.name })[id];
  f.input.owner = {
    syndicator: { at: auctionAt, characters: [{ slug: f.input.character, level: 60, classId: 2, money: 6000000,
      tradable: [[12803, 2], [23203, 1]] }] },
    scan: { origin: 'forever-ah', at: auctionAt, summary: { historyAt: auctionAt,
      deals: [{ id: 12803, price: 20000, count: 2, median: 30000 }], disenchant: [],
      watch: [{ id: 23203, price: 700000, count: 1, limit: 750000 }, { id: 12803, price: 20000, count: 2, limit: 21999 },
        { id: 18335, price: 190000, count: 1, limit: 200000 }] } },
  };
  f.server.notificationData = async () => [{ ...official, depth }, f.input, { ...official, items }];
  const { content } = await f.call('hourly-preview');
  assert.doesNotMatch(content, /生命精華|12803|熱情聖契|23203/u);
  assert.match(content, /已到價｜原始黑鑽石/u);
  const watch = f.input.owner.scan.summary.watch;
  watch[0] = { id: 22383, price: 5000000, count: 1, limit: 5500000 };
  assert.doesNotMatch((await f.call('hourly-preview')).content, /已到價｜聖劍/u);
  watch[0].price = 4999999;
  assert.match((await f.call('hourly-preview')).content, /已到價｜聖劍/u);
});

test('多項指定價共用一則即時通知，重新到價只提醒該項', async t => {
  const f = dailyFixture(t);
  f.server.env.DISCORD_PRICE_WATCH = [libramWatch, diamondWatch];
  const depth = { 23203: [[750000, 1]], 18335: [[199999, 1]] };
  f.server.notificationData = async () => [{ ...official, depth }, null, null];
  await f.call('test');
  const status = await f.call('check');
  assert.equal(status.budgetUsed, 1);
  assert.deepEqual(status.priceWatch, status.priceWatches[0]);
  assert.deepEqual(status.priceWatches.map(q => q.status), ['已到價', '已到價']);
  assert.match(f.messages.at(-1), /market\/#fav=23203\.18335/u);
  depth[18335] = [[200001, 1]];
  assert.equal((await f.call('check')).result, 'no_new_match');
  depth[18335] = [[200000, 1]];
  assert.equal((await f.call('check')).budgetUsed, 2);
  assert.match(f.messages.at(-1), /原始黑鑽石.*已到價/u);
  assert.doesNotMatch(f.messages.at(-1), /熱情聖契/u);
});

test('指定價達上限且有貨就通知，庫存過期仍可查，重複到價不通知', async t => {
  const f = dailyFixture(t);
  f.setInput(null);
  f.server.env.DISCORD_PRICE_WATCH = libramWatch;
  let quote = [[750001, 1]];
  f.server.env.SNAPSHOTS.get = async () => ({ ...official, depth: { ...official.depth, 23203: quote } });
  await f.call('test');
  const preview = await f.call('hourly-preview');
  assert.match(preview.content, /熱情聖契　75金 0銀 1銅 ×1，等價格回落（上限 75金 0銀 0銅）/u);
  assert.equal((await f.call('check')).budgetUsed, 0);
  quote = [[750000, 2], [770000, 3]];
  const status = await f.call('check');
  assert.equal(status.result, 'sent');
  assert.equal(status.budgetUsed, 1);
  assert.deepEqual(status.priceWatch, { ...libramWatch, at: auctionAt, buyout: 750000, units: 2, status: '已到價' });
  assert.match(f.messages.at(-1), /熱情聖契.*×2，已到價/u);
  assert.match(f.messages.at(-1), /market\/#fav=23203/u);
  assert.equal((await f.call('check')).result, 'no_new_match');
  assert.equal(f.messages.length, 2);
});

test('指定價與拆解同則並共用額度，缺價或倒退保留去重，確定缺貨後重新到價可再提醒', async t => {
  const f = dailyFixture(t);
  f.setInput(null);
  f.server.env.DISCORD_PRICE_WATCH = libramWatch;
  const snapshot = (time, depth) => ({ ...official, updatedAt: `2026-12-02T${time}:00+08:00`, depth });
  const deal = [[740000, 1]];
  let market = snapshot('09:40', { ...disenchantDepth, 23203: deal });
  f.server.env.SNAPSHOTS.get = async () => market;
  await f.call('test');
  assert.equal((await f.call('check')).budgetUsed, 1);
  assert.match(f.messages.at(-1), /指定價買點/u);
  assert.match(f.messages.at(-1), /附魔拆解買點/u);
  market = snapshot('09:39', { ...official.depth, 23203: [[760000, 1]] });
  assert.equal((await f.call('check')).result, 'older_snapshot');
  market = snapshot('09:41', { ...official.depth, 23203: null });
  assert.equal((await f.call('check')).priceWatch.status, '價階無法判讀');
  market = snapshot('09:42', { ...official.depth, 23203: deal });
  assert.equal((await f.call('check')).result, 'no_new_match');
  market = snapshot('09:43', official.depth);
  assert.equal((await f.call('check')).priceWatch.status, '無掛單');
  market = snapshot('09:44', { ...official.depth, 23203: deal });
  assert.equal((await f.call('check')).budgetUsed, 2);
  market = snapshot('09:45', { ...official.depth, 23203: [[780000, 1]] });
  await f.call('check');
  market = snapshot('09:46', { ...official.depth, 23203: deal });
  assert.equal((await f.call('check')).result, 'daily_limit');
  assert.equal(f.messages.length, 3);
});

test('整點報告首次靜音新發，之後改寫同一則；內容不變不改寫，存檔更新會改寫，不占即時額度', async t => {
  const f = dailyFixture(t);
  await f.call('hourly');
  assert.equal(f.messages.length, 0);
  await f.call('test');
  f.store.get('alerts').count = 2;
  const { content } = await f.call('hourly-preview');
  assert.match(content, /官方快照 .*09:41｜下次約 10:41/u);
  assert.match(content, /磁石　5銀 0銅 ×4/u);
  assert.match(content, /超強治療藥水　價階無法判讀/u);
  assert.match(content, /美味鹿肉小漢堡　無掛單/u);
  assert.match(content, /目前沒有符合條件的個人買點/u);
  assert.match(content, /目前沒有符合條件的拆解買點/u);
  assert.match(content, /即時提醒今日 2\/2/u);
  assert.equal((await f.call('status')).hourly, null);
  await Promise.all([f.call('hourly'), f.call('hourly')]);
  assert.deepEqual(f.hourly, [['post', content]]);
  const status = await f.call('status');
  assert.deepEqual([status.hourly.messageId, status.hourly.result, status.hourly.snapshotAt], ['901', 'sent', auctionAt]);
  assert.equal(status.budgetUsed, 2);
  assert.equal(status.lastDelivery, null);
  f.input.brief.inventoryAt = '2026-12-02T09:50:00+08:00';
  await f.call('hourly');
  assert.equal(f.hourly.length, 2);
  assert.deepEqual(f.hourly[1].slice(0, 2), ['edit', '901']);
  assert.match(f.hourly[1][2], /庫存 .*09:50/u);
  await f.call('daily');
  assert.deepEqual(f.hourly.map(([op]) => op), ['post', 'edit', 'edit']);
});

test('只更新整點報告時，有買點或呼叫舊指令都不會另外發訊息', async t => {
  const f = dailyFixture(t, [{ ...potion, at: auctionAt }]);
  f.server.env.DISCORD_HOURLY_ONLY = true;
  f.server.post = () => assert.fail('不得另外發訊息');
  assert.equal((await f.call('test')).hourlyOnly, true);
  assert.equal((await f.call('hourly')).hourly.messageId, '901');
  assert.match(f.hourly[0][1], /治療藥水 ×2/u);
  assert.doesNotMatch(f.hourly[0][1], /即時提醒/u);

  // An existing deployment can already have a confirmed test and a report ID.
  f.store.get('alerts').test = 'sent';
  assert.equal((await f.call('check')).lastCheck, null);
  f.input.brief.inventoryAt = '2026-12-02T09:50:00+08:00';
  assert.equal((await f.call('hourly')).hourly.messageId, '901');
  assert.deepEqual(f.hourly.map(([op]) => op), ['post', 'edit']);
});

test('訊息被刪就重新靜音新發；明確拒收下次重試；同輪走勢未到先等，逾時照發', async t => {
  const f = dailyFixture(t);
  await f.call('test');
  await f.call('hourly');
  f.server.edit = async () => 'not_found';
  f.input.brief.inventoryAt = '2026-12-02T09:50:00+08:00';
  assert.equal((await f.call('hourly')).hourly.messageId, '902');
  f.server.postSilent = async () => ({ result: 'discord_http_429' });
  f.input.brief.inventoryAt = '2026-12-02T09:55:00+08:00';
  assert.equal((await f.call('hourly')).hourly.result, 'discord_http_429');
  f.server.postSilent = async text => { f.messages.push(text); return { result: 'sent', id: '950' }; };
  assert.equal((await f.call('hourly')).hourly.messageId, '950');
  f.server.env.DISCORD_MARKET_ALERTS = true;
  const fresh = { ...official, updatedAt: '2026-12-02T09:55:00+08:00' };
  f.server.env.SNAPSHOTS.get = async key => key === 'market-depth' ? fresh : null;
  const waiting = await f.call('hourly');
  assert.equal(waiting.hourly.messageId, '950');
  assert.equal(waiting.hourly.waitingSince, fresh.updatedAt);
  assert.equal(f.messages.length, 4); // the test message and three hourly posts
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-02T10:11:00+08:00'));
  f.server.edit = async (id, text) => { f.messages.push(text); return 'sent'; };
  assert.equal((await f.call('hourly')).hourly.result, 'sent');
  assert.match(f.messages.at(-1), /同行情的走勢判讀待更新/u);
});

test('新資料列真正買點；庫存過期或來源故障都發有原因的整點報告', async t => {
  const f = dailyFixture(t, [{ ...potion, at: auctionAt }]);
  assert.match((await f.call('hourly-preview')).content, /治療藥水 ×2/u);
  f.input.brief.inventoryAt = '2026-12-01T10:00:00+08:00';
  const stale = (await f.call('hourly-preview')).content;
  assert.match(stale, /庫存待更新/u);
  assert.match(stale, /磁石　5銀/u);
  assert.doesNotMatch(stale, /治療藥水 ×2/u);
  f.input.brief.inventoryAt = auctionAt;
  f.server.env.SNAPSHOTS.get = async () => ({ ...official, updatedAt: '2026-12-02T08:41:00+08:00' });
  assert.match((await f.call('hourly-preview')).content, /08:41｜下次約 09:41/u);
  f.server.env.SNAPSHOTS.get = f.server.brief = async () => { throw Error('資料無法取得'); };
  await f.call('test');
  assert.equal((await f.call('hourly')).hourly.result, 'sent');
  assert.match(f.messages.at(-1), /官方快照 尚無資料/u);
  assert.doesNotMatch(f.messages.at(-1), /5銀|治療藥水 ×2/u);
});

test('排程更新整點報告，依通知設定決定是否另外檢查買點', async t => {
  const fired = [];
  const f = dailyFixture(t);
  const env = { ...f.server.env, DISCORD_ALERTS: { idFromName: () => 1, get: () => ({
    fetch: async url => { fired.push(new URL(url).pathname); return new Response(null); },
  }) } };
  const cron = '12,27,42,57 * * * *';
  for (const time of ['2026-12-02T10:12:00+08:00', '2026-12-02T09:57:00+08:00']) {
    await publisher.scheduled({ cron, scheduledTime: Date.parse(time) }, env);
    assert.deepEqual(fired.splice(0), ['/check', '/hourly']);
  }
  env.DISCORD_HOURLY_ONLY = true;
  await publisher.scheduled({ cron, scheduledTime: Date.parse('2026-12-02T10:12:00+08:00') }, env);
  assert.deepEqual(fired, ['/hourly']);
});

test('整點報告列已學配方淨利 ≥ 1 金，掛單少或常低於成本另計，Webhook 首發帶靜音旗標、之後 PATCH', async t => {
  const f = dailyFixture(t);
  await f.call('test');
  f.server.env.DISCORD_MARKET_ALERTS = true;
  f.server.env.DISCORD_WEBHOOK_URL = 'https://discord.com/api/webhooks/100/example?thread_id=200';
  delete f.server.postSilent;
  delete f.server.edit;
  const trends = { ...official, items: {}, crafts: { minProfit: 10000, days: 7, rows: [
    { recipe: 11, profession: 'blacksmithing', product: 9, name: '瑟銀護腿', output: 1, cost: 300000, low: 700000,
      units: 6, profit: 365000, low7: 650000, high7: 900000, belowCost: 0 },
    { recipe: 12, profession: 'blacksmithing', product: 8, name: '冷門盔甲', output: 1, cost: 10000, low: 90000,
      units: 1, profit: 75500, low7: 90000, high7: 90000, belowCost: 0 },
    { recipe: 13, profession: 'blacksmithing', product: 7, name: '沒學的', output: 1, cost: 1, low: 99999,
      units: 9, profit: 94998, low7: null, high7: null, belowCost: null },
  ] } };
  f.input.owner = { professions: { skills: { 164: { skill: 300, cap: 300, known: [11, 12] } } } };
  f.server.notificationData = async () => [official, f.input, trends];
  const { content } = await f.call('hourly-preview');
  assert.match(content, /可做來賣（已學配方，淨利 ≥ 1金）/u);
  assert.match(content, /瑟銀護腿｜一口價 70金 0銀 0銅（6 件）｜材料 30金 0銀 0銅｜淨利 36金 50銀 0銅（7 天 65金 0銀 0銅～90金 0銀 0銅）/u);
  assert.match(content, /1 項掛單少或常低於成本未列/u);
  assert.doesNotMatch(content, /冷門盔甲|沒學的/u);
  assert.ok(content.length <= 2000);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    const url = new URL(target);
    calls.push([init.method, url.pathname, url.searchParams.get('thread_id'), JSON.parse(init.body).flags]);
    return Response.json({ id: '777' });
  });
  await f.call('hourly');
  f.input.brief.inventoryAt = '2026-12-02T09:50:00+08:00';
  await f.call('hourly');
  assert.deepEqual(calls, [['POST', '/api/webhooks/100/example', '200', 4096],
    ['PATCH', '/api/webhooks/100/example/messages/777', '200', undefined]]);
});

test('主動買點只採同行情資料，急漲一次，兩份有效回落快照後可重發', async () => {
  const f = fixture();
  await f.call('test');
  const now = Date.now();
  const sample = (minutes, itemPrice, marketPrice, movement) => {
    const updatedAt = new Date(now + minutes * 60000).toISOString();
    const snapshot = { schema: 1, source: 'official', region: 'tw', ruleset: 1, house: 113,
      updatedAt, depth: { 13457: [[itemPrice, 8]] } };
    const recommendation = { ...snapshot, items: { 13457: { low: 10000, median: 15000, high: 22000,
      prior: 8000, current: marketPrice, movement, supply: -0.35 } } };
    return [snapshot, recommendation];
  };
  f.server.env.DISCORD_RAID_PLAN = { preset: 'onyxia', role: 'tank', at: new Date(now + 60 * 60_000).toISOString() };
  const input = { character: 'main', brief: { buy: [], watch: [], favoritesCount: 0, inventoryAt: at }, owner: {
    syndicator: { at: new Date(now - 1000).toISOString(), characters: [{ slug: 'main', classId: 2, level: 60, money: 2_000_000 }] },
  } };
  const [first, firstTrends] = sample(-60, 12500, 12500, 'rise');
  const [, mismatched] = sample(-70, 12500, 12500, 'rise');
  f.server.notificationData = async () => [first, input, mismatched];
  await f.call('check');
  assert.equal(f.messages.length, 1);
  f.server.notificationData = async () => [first, input, firstTrends];
  assert.equal((await f.call('check')).recommendations.matches, 1);
  assert.match(f.messages[1], /提早補貨｜強效火焰防護藥水/u);
  await f.call('check');
  assert.equal(f.messages.length, 2);
  for (const minute of [-50, -40]) {
    const [snapshot, trends] = sample(minute, 25000, 25000, 'rise');
    f.server.notificationData = async () => [snapshot, input, trends];
    await f.call('check');
  }
  const [next, nextTrends] = sample(-30, 12000, 12000, 'rise');
  f.server.notificationData = async () => [next, input, nextTrends];
  await f.call('check');
  assert.equal(f.messages.length, 3);
});

test('主動藥劑補貨在少於 19 瓶時提醒，只計符合低價上限的件數', async () => {
  const f = fixture();
  f.server.env.DISCORD_MARKET_ALERTS = true;
  await f.call('test');
  const agility = 8949;
  const snapshot = { schema: 1, source: 'official', region: 'tw', ruleset: 1, house: 113,
    updatedAt: at, depth: { [agility]: [[80, 1], [90, 20]] } };
  const trends = { ...snapshot, items: { [agility]: { low: 95, median: 100, high: 120 } } };
  const character = 'main';
  const withStock = count => {
    const owner = { syndicator: { at, characters: [{ slug: character, level: 46, money: 100000,
      bags: [[agility, count]] }] } };
    const brief = levelingBrief({ owner, character, now, category: '藥劑',
      pick: id => ({ at, ladder: snapshot.depth[id] ?? [] }) });
    return [snapshot, { owner, character, marketAt: at, brief }, trends];
  };

  f.server.notificationData = async () => withStock(19);
  assert.equal((await f.call('check')).recommendations.matches, 0);
  f.server.notificationData = async () => withStock(18);
  assert.equal((await f.call('check')).recommendations.matches, 1);
  assert.match(f.messages[1], /買｜敏捷藥劑 ×1，合計 80銅/u);
});

test('分解掛價獲利而近期低價可能賠時只進整點報告，唯讀預覽不消耗額度', async () => {
  const f = fixture();
  await f.call('test');
  const updatedAt = new Date(Date.now() - 1000).toISOString();
  const snapshot = { schema: 1, source: 'official', region: 'tw', ruleset: 1, house: 113, updatedAt,
    depth: { 833: [[25000, 1]], 20725: [[40000, 20]] } };
  const trends = { ...snapshot, items: { 20725: { materialLow: 20000 } } };
  f.server.notificationData = async () => [snapshot, null, trends];
  const preview = await f.call('hourly-preview');
  assert.match(preview.content, /生命徽章.*近期低價估.*部分產物可能虧損/u);
  const status = await f.call('check');
  assert.equal(status.budgetUsed, 0);
  assert.equal(status.disenchant.matches, 1);
  assert.equal(f.messages.length, 1);
});

test('行情判讀只供經認證的 Publisher 寫入，接受已驗證新資料且忽略過期和倒退資料', async () => {
  const now = Date.now();
  const saved = new Map();
  const env = { PUBLISH_TOKEN: 'publisher', SNAPSHOTS: { get: async key => saved.get(key),
    put: async (key, body) => saved.set(key, JSON.parse(body)) } };
  const request = (options, token = 'publisher') => new Request('https://publisher/market-alert-trends.json', {
    headers: { Authorization: 'Bearer ' + token }, ...options,
  });
  const payload = minutes => JSON.stringify({ schema: 1, region: 'tw', house: 113, ruleset: 1,
    updatedAt: new Date(now - minutes * 60000).toISOString(), items: {} });
  const put = (minutes, token) => publisher.fetch(request({ method: 'PUT', body: payload(minutes) }, token), env);
  assert.equal((await put(15, 'other')).status, 401);
  assert.equal((await publisher.fetch(request({}), env)).status, 405);
  assert.equal((await put(185)).status, 400);
  assert.equal((await put(15)).status, 204);
  assert.equal((await put(20)).status, 204);
  assert.deepEqual(saved.get('market-alert-trends'), JSON.parse(payload(15)));
});

test('開啟主動建議後，價階先到時等同輪摘要，指定價仍獨立檢查', async () => {
  const f = fixture();
  await f.call('test');
  f.server.env.DISCORD_MARKET_ALERTS = true;
  const updatedAt = new Date(Date.now() - 1000).toISOString();
  const snapshot = { schema: 1, source: 'official', region: 'tw', ruleset: 1, house: 113, updatedAt,
    depth: { 833: [[25000, 1]], 20725: [[40000, 20]], 23203: [[750000, 1]] } };
  f.server.notificationData = async () => [snapshot, null, null];
  assert.equal((await f.call('check')).result, 'market_trends_pending');
  assert.equal(f.messages.length, 1);
  assert.match((await f.call('hourly-preview')).content, /同行情的走勢判讀待更新/u);
  f.server.env.DISCORD_PRICE_WATCH = { id: 23203, name: '熱情聖契', maxCopper: 750000 };
  assert.equal((await f.call('check')).budgetUsed, 1);
  assert.match(f.messages[1], /熱情聖契/u);
  assert.doesNotMatch(f.messages[1], /生命徽章/u);
});

test('新快照或走勢寫入後若 KV 還是舊的，一分鐘後重讀再改寫，最多五次', async t => {
  const f = dailyFixture(t);
  let alarm = null;
  f.server.storage.setAlarm = async time => { alarm = time; };
  await f.call('test');
  const fresh = { ...official, updatedAt: '2026-12-02T09:55:00+08:00' };
  const call = expect => f.server.fetch(new Request('https://internal/hourly?expect=' + encodeURIComponent(expect))).then(r => r.json());
  const status = await call(fresh.updatedAt);
  assert.equal(status.hourly, null);
  assert.equal(alarm, Date.parse(morning) + 60_000);
  assert.equal(f.hourly.length, 0);
  f.server.env.SNAPSHOTS.get = async () => fresh;
  await f.server.alarm();
  assert.equal(f.hourly.length, 1);
  assert.match(f.hourly[0][1], /09:55｜下次約 10:55/u);
  f.server.env.SNAPSHOTS.get = async () => official;
  for (let i = 0; i < 5; i++) await call('2026-12-02T10:55:00+08:00');
  assert.equal(f.hourly.length, 1);
  await call('2026-12-02T10:55:00+08:00');
  assert.equal(f.hourly.length, 2);
});

test('遊戲內掃描推送等私人 KV 可讀後靜音改寫，沿用原本報告和額度', async () => {
  const f = fixture();
  let alarm = null;
  f.server.storage.setAlarm = async value => { alarm = value; };
  await f.call('test');
  await f.call('hourly');
  await f.call('hourly?expectScan=' + encodeURIComponent(at));
  assert.ok(alarm > now);
  assert.equal(f.hourly.length, 1);
  f.setInput({ ...report([]), nameOf: () => '測試物品', owner: { scan: {
    origin: 'forever-ah', at, summary: { historyAt: at, deals: [{ id: 2589, price: 500, count: 3, median: 700 }],
      watch: [{ id: 23203, price: 750000, count: 1, limit: 750000 }],
      disenchant: [{ id: 647, price: 31000, count: 2, profit: 20000, evidence: true }] },
  } } });
  await f.server.alarm();
  assert.equal(f.hourly.length, 2);
  assert.equal(f.hourly[1][0], 'edit');
  assert.match(f.hourly[1][2], /遊戲內全場掃描.*歷史/u);
  assert.match(f.hourly[1][2], /分解買點｜測試物品.*淨利 \+2金/u);
  assert.match(f.hourly[1][2], /已到價｜測試物品/u);
  const updated = await f.call('status');
  assert.equal(updated.hourly.gameScanAt, at);
  assert.equal(updated.budgetUsed, 0);
});
