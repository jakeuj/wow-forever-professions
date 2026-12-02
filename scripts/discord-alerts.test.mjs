import assert from 'node:assert/strict';
import test from 'node:test';
import { DiscordAlerts, opportunities } from '../guild/worker/discord.mjs';
import publisher from '../guild/worker/publish.mjs';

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
  const env = { DISCORD_WEBHOOK_URL: 'configured' };
  const server = new DiscordAlerts({ storage }, env);
  let input = report([]);
  const messages = [];
  server.brief = async () => input;
  server.post = async text => { messages.push(text); return 'sent'; };
  const call = async action => (await server.fetch(new Request('https://internal/' + action))).json();
  return { server, messages, store, call, setInput: value => { input = value; } };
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

test('日報內容與發送操作只供站主，唯讀請求不會發訊息', async () => {
  const base = 'https://publish.example/discord-alerts/';
  const env = { OWNER_PUSH_TOKEN: 'owner', PUBLISH_TOKEN: 'guild' };
  for (const [action, method] of [['test', 'POST'], ['daily', 'POST'], ['daily-preview', 'GET']]) {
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
function dailyFixture(t, buy = []) {
  t.mock.method(Date, 'now', () => Date.parse(morning));
  const f = fixture();
  f.server.env.SNAPSHOTS = { get: async () => official };
  const input = report(buy);
  input.marketAt = input.brief.historyAt = input.brief.inventoryAt = auctionAt;
  f.setInput(input);
  return { ...f, input };
}

test('日報在沒有買點或當日買點額滿時照發，預覽唯讀，重複觸發同日只寄一次', async t => {
  const f = dailyFixture(t);
  await f.call('daily');
  assert.equal(f.messages.length, 0);
  await f.call('test');
  f.store.get('alerts').count = 2;
  const { content } = await f.call('daily-preview');
  assert.match(content, /官方快照 .*09:41/u);
  assert.match(content, /磁石　5銀 0銅 ×4/u);
  assert.match(content, /超強治療藥水　價階無法判讀/u);
  assert.match(content, /美味鹿肉小漢堡　無掛單/u);
  assert.match(content, /目前沒有符合條件的個人買點/u);
  assert.equal((await f.call('status')).daily, null);
  await Promise.all([f.call('daily'), f.call('daily')]);
  assert.deepEqual(f.messages.slice(1), [content]);
  const status = await f.call('status');
  assert.equal(status.daily.day, '2026-12-02');
  assert.equal(status.daily.result, 'sent');
  assert.equal(status.lastDelivery, null);
  assert.equal(status.budgetUsed, 2);
  Date.now.mock.mockImplementation(() => Date.parse('2026-12-03T10:00:00+08:00'));
  assert.equal((await f.call('daily')).daily.day, '2026-12-03');
  assert.equal(f.messages.length, 3);
});

test('新資料列真正買點；庫存過期、官方上午批次晚到或來源故障都發有原因的日報', async t => {
  const f = dailyFixture(t, [{ ...potion, at: auctionAt }]);
  assert.match((await f.call('daily-preview')).content, /治療藥水 ×2/u);
  f.input.brief.inventoryAt = '2026-12-01T10:00:00+08:00';
  const stale = (await f.call('daily-preview')).content;
  assert.match(stale, /庫存待更新/u);
  assert.match(stale, /磁石　5銀/u);
  assert.doesNotMatch(stale, /治療藥水 ×2/u);
  f.input.brief.inventoryAt = auctionAt;
  f.server.env.SNAPSHOTS.get = async () => ({ ...official, updatedAt: '2026-12-02T08:41:00+08:00' });
  assert.match((await f.call('daily-preview')).content, /08:41（上午 9 點起的新快照待確認）/u);
  f.server.env.SNAPSHOTS.get = f.server.brief = async () => { throw Error('資料無法取得'); };
  await f.call('test');
  assert.equal((await f.call('daily')).daily.result, 'sent');
  assert.match(f.messages.at(-1), /官方快照 尚無資料/u);
  assert.doesNotMatch(f.messages.at(-1), /5銀|治療藥水 ×2/u);
});

test('日報明確拒收可重試，送達未明會保留且不占用即時買點額度', async t => {
  const f = dailyFixture(t);
  await f.call('test');
  f.server.post = async () => 'discord_http_429';
  assert.equal((await f.call('daily')).daily.result, 'discord_http_429');
  f.server.post = async () => 'delivery_unknown';
  assert.equal((await f.call('daily')).daily.result, 'delivery_unknown');
  f.server.post = () => assert.fail('不得重送');
  assert.equal((await f.call('daily')).budgetUsed, 0);
});

test('02:00 UTC 只發日報，10 點時段例行檢查可補送，其他時段維持原排程', async t => {
  const fired = [];
  const f = dailyFixture(t);
  const env = { ...f.server.env, DISCORD_ALERTS: { idFromName: () => 1, get: () => ({
    fetch: async url => { fired.push(new URL(url).pathname); return new Response(null); },
  }) } };
  await publisher.scheduled({ cron: '0 2 * * *', scheduledTime: Date.parse(morning) }, env);
  assert.deepEqual(fired.splice(0), ['/daily']);
  const cron = '12,27,42,57 * * * *';
  await publisher.scheduled({ cron, scheduledTime: Date.parse('2026-12-02T10:12:00+08:00') }, env);
  assert.deepEqual(fired.splice(0), ['/check', '/daily']);
  await publisher.scheduled({ cron, scheduledTime: Date.parse('2026-12-02T09:57:00+08:00') }, env);
  assert.deepEqual(fired, ['/check']);
});
