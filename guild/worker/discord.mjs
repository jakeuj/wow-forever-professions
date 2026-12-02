import { formatTaipei } from '../data-source.mjs';
import { money } from '../../market/quotes.mjs';
import { notificationBrief } from './mcp.mjs';
import { marketExpiry } from './snapshots.mjs';
import { guide as levelingGuide } from '../../market/leveling-guide.mjs';

const hour = 3600_000;
const eligible = new Set(['救急', '料理', '藥劑', '營地', '裝備']);
const clearsAlert = new Set(['庫存已足', '等價格回落', 'NPC 較便宜', '自製材料較便宜', '目前無掛單']);
const guide = 'https://jakeuj.com/wow-forever-professions/market/#leveling-ah';
const dayOf = now => new Date(now + 8 * hour).toISOString().slice(0, 10);
const fresh = (stamp, now, hours) => Date.parse(stamp) <= now && now - Date.parse(stamp) < hours * hour;
const price = copper => money(copper).replace(/^0金 /u, '').replace(/^0銀 /u, '');
const dailyItems = levelingGuide.filter(row => [279960, 3928, 250065].includes(row.id));
const localTime = stamp => Number.isFinite(Date.parse(stamp)) ? formatTaipei(stamp, true) : '尚無資料';

// Preserve the previous alert across incomplete observations. Only an actual change in price,
// stock or need ends an episode. The same item can be eligible again after that.
export function opportunities({ brief, character, marketAt }, env, now) {
  if (!fresh(brief.inventoryAt, now, 24) || !fresh(brief.historyAt, now, 3) || !fresh(marketAt, now, 3)) return null;
  const cleared = new Set();
  const matches = new Map();
  for (const row of [...brief.watch, ...brief.buy]) {
    if (!eligible.has(row.category) || !fresh(row.at, now, 3) || row.depthUnknown) continue;
    if (row.category === '裝備' && (!fresh(brief.gearAt, now, 24) || row.level > brief.level)) continue;
    const key = character + '/item/' + row.id;
    if (clearsAlert.has(row.status)) cleared.add(key);
    if (row.status === '可買' && row.quantity > 0 && row.total > 0 && row.low <= row.limit) {
      matches.set(key, row.name + ' ×' + row.quantity + '，合計 ' + price(row.total) + '，單價上限 ' + price(row.limit)
        + '（' + row.purpose + '，掛價 ' + formatTaipei(row.at, true) + '）');
    }
  }
  const cap = Number(env.DISCORD_WRIT_MAX_PER_100_COPPER);
  for (const writ of brief.supplies?.writs ?? []) {
    if (!env.DISCORD_WRIT_ZONE || writ.zone !== env.DISCORD_WRIT_ZONE || !Number.isSafeInteger(cap) || cap < 1) continue;
    const key = character + '/writ/' + writ.id;
    if (!writ.cost || writ.per100 > cap) { cleared.add(key); continue; }
    const purchases = writ.lines.filter(line => line.quantity > 0);
    if (!purchases.length || purchases.some(line => !fresh(line.at, now, 3))) continue;
    matches.set(key, writ.zone + ' · ' + writ.name + '，需付 ' + price(writ.cost) + '，每百聲望 ' + price(writ.per100)
      + '。今天尚未交過再買。');
  }
  // Duplicate entries (e.g. two candidates with the same base item) must agree it has cleared.
  for (const key of matches.keys()) cleared.delete(key);
  return { matches, cleared };
}

function morningReport(snapshot, input, state, env, now) {
  const day = dayOf(now);
  const lines = ['**黎明之劍｜部落 AH 日報**', '產生 ' + formatTaipei(now, true) + '（台灣時間）'];
  const expires = marketExpiry(snapshot);
  const hasMarket = Number.isFinite(expires) && Date.parse(snapshot.updatedAt) <= now;
  const current = hasMarket && expires > now;
  const morningAvailable = current && Date.parse(snapshot.updatedAt) >= Date.parse(day + 'T09:00:00+08:00');
  lines.push('官方快照 ' + (hasMarket ? localTime(snapshot.updatedAt) : '尚無資料')
    + (morningAvailable ? '' : '（上午 9 點起的新快照待確認）'));
  if (current) {
    lines.push('**常用品最低單價**');
    for (const { id, name } of dailyItems) {
      const tiers = snapshot.depth[id];
      const best = tiers?.[0];
      lines.push('• ' + name + '　' + (best ? price(best[0]) + ' ×' + best[1] : tiers === null ? '價階無法判讀' : '無掛單'));
    }
  }
  lines.push('庫存 ' + localTime(input?.brief.inventoryAt) + '｜七天走勢更新 ' + localTime(input?.brief.historyAt));
  if (!input) {
    lines.push('個人採買資料讀取失敗，暫緩採買建議。');
  } else if (!fresh(input.brief.inventoryAt, now, 24)) {
    lines.push('個人庫存待更新，暫緩採買建議。請在遊戲 /reload 或登出，再同步存檔。');
  } else {
    const picks = morningAvailable && opportunities(input, env, now);
    if (!picks) lines.push('行情或歷史資料待更新，暫緩採買建議。');
    else if (picks.matches.size) lines.push('**目前符合的個人買點**', ...[...picks.matches.values()].slice(0, 3).map(line => '• ' + line));
    else lines.push('目前沒有符合條件的個人買點，這輪可以等。');
  }
  lines.push('上次買點檢查 ' + localTime(state.lastCheck) + '｜今日買點額度已用或保留 ' + state.count + '/2', '<' + guide + '>');
  return lines.join('\n');
}

async function discordPost(secret, content) {
  let url;
  try { url = new URL(secret); } catch { return 'invalid_webhook'; }
  if (url.origin !== 'https://discord.com' || !/^\/api\/webhooks\/\d+\/[\w-]+$/u.test(url.pathname)) return 'invalid_webhook';
  url.searchParams.set('wait', 'true');
  try {
    const response = await fetch(url.href, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
    if (response.ok) {
      const message = await response.json();
      return /^\d+$/u.test(message?.id) ? 'sent' : 'delivery_unknown';
    }
    return response.status >= 500 ? 'delivery_unknown' : 'discord_http_' + response.status;
  } catch { return 'delivery_unknown'; } // Discord may already have received a timed-out POST.
}

export class DiscordAlerts {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.env = env;
    this.queue = Promise.resolve();
  }

  fetch(request) {
    const run = this.queue.then(() => this.handle(new URL(request.url).pathname));
    this.queue = run.catch(() => {});
    return run;
  }

  async handle(path) {
    const now = Date.now();
    const db = this.storage;
    const state = await db.get('alerts') ?? { test: 'pending', day: dayOf(now), count: 0, sent: [] };
    if (state.day !== dayOf(now)) { state.day = dayOf(now); state.count = 0; }
    const report = () => Response.json({ test: state.test, testAt: state.testAt ?? null, testConfirmedBy: state.testConfirmedBy ?? null, day: state.day,
      budgetUsed: state.count, lastCheck: state.lastCheck ?? null, result: state.result ?? null,
      lastDelivery: state.lastDelivery ?? null, sources: state.sources ?? null, daily: state.daily ?? null }, { headers: { 'Cache-Control': 'no-store' } });
    const save = async () => { await db.put('alerts', state); return report(); };
    if (path === '/status') return report();
    if (!this.env.DISCORD_WEBHOOK_URL) return new Response(null, { status: 503 });
    if (path === '/daily' || path === '/daily-preview') {
      const send = path === '/daily';
      if (send && (state.test !== 'sent' || (state.daily?.day === state.day
        && ['sent', 'delivery_unknown'].includes(state.daily.result)))) return report();
      const [snapshot, input] = await Promise.all([
        this.env.SNAPSHOTS.get('market-depth', 'json').catch(() => null), this.brief().catch(() => null),
      ]);
      const content = morningReport(snapshot, input, state, this.env, now);
      if (!send) return Response.json({ content }, { headers: { 'Cache-Control': 'no-store' } });
      // Reserve today's report before contacting Discord, independently of instant deal alerts.
      state.daily = { day: state.day, at: new Date(now).toISOString(), result: 'delivery_unknown' };
      await db.put('alerts', state);
      state.daily.result = await this.post(content);
      return save();
    }
    if (path === '/confirm-test') {
      if (state.test === 'sent') return report();
      if (state.test !== 'delivery_unknown') return new Response(null, { status: 409 });
      state.test = 'sent';
      state.testConfirmedBy = 'owner';
      return save();
    }
    if (path === '/test') {
      if (state.test === 'sent' || state.test === 'delivery_unknown') return report();
      state.test = 'delivery_unknown';
      state.testAt = new Date(now).toISOString();
      await db.put('alerts', state);
      state.test = await this.post('黎明之劍 AH 測試｜Discord 推播已接通。之後只在出現個人買點時通知，每天最多兩則。');
      if (state.test === 'sent') state.testConfirmedBy = 'discord';
      return save();
    }
    if (path !== '/check') return new Response(null, { status: 404 });
    if (state.test !== 'sent') return report();
    state.lastCheck = new Date(now).toISOString();
    let input;
    try { input = await this.brief(); } catch { state.result = 'data_unavailable'; return save(); }
    state.sources = { marketAt: input.marketAt, historyAt: input.brief.historyAt, inventoryAt: input.brief.inventoryAt };
    const picks = opportunities(input, this.env, now);
    if (!picks) { state.result = 'stale_or_missing_data'; return save(); }
    if (Date.parse(input.marketAt) < (state.marketTime ?? 0) || Date.parse(input.brief.inventoryAt) < (state.inventoryTime ?? 0)) {
      state.result = 'older_snapshot'; return save();
    }
    state.marketTime = Date.parse(input.marketAt);
    state.inventoryTime = Date.parse(input.brief.inventoryAt);
    state.sent = state.sent.filter(key => !picks.cleared.has(key));
    const batch = [...picks.matches].filter(([key]) => !state.sent.includes(key));
    if (!batch.length || state.count >= 2) {
      state.result = batch.length ? 'daily_limit' : 'no_new_match';
      return save();
    }
    const before = state.sent.slice();
    state.sent.push(...batch.map(([key]) => key));
    state.count++;
    state.result = 'delivery_unknown';
    // Reserve durably before any external effect, including in the event of a Worker restart.
    await db.put('alerts', state);
    const content = ['**黎明之劍｜AH 練功買點**', ...batch.map(([, line]) => '• ' + line),
      '庫存 ' + formatTaipei(input.brief.inventoryAt, true) + ' 台灣時間', '<' + guide + '>'].join('\n');
    state.result = await this.post(content);
    if (state.result === 'sent') state.lastDelivery = state.lastCheck;
    else if (state.result !== 'delivery_unknown') {
      state.sent = before;
      state.count--;
    }
    return save();
  }

  brief() { return notificationBrief(this.env, this.env.DISCORD_WRIT_ZONE ?? ''); }
  post(content) { return discordPost(this.env.DISCORD_WEBHOOK_URL, content); }
}

export function dispatchDiscord(env, action) {
  if (!env.DISCORD_ALERTS || !env.DISCORD_WEBHOOK_URL) return Promise.resolve(new Response(null, { status: 503 }));
  const stub = env.DISCORD_ALERTS.get(env.DISCORD_ALERTS.idFromName('owner'));
  return stub.fetch('https://alerts.internal/' + action, { method: ['status', 'daily-preview'].includes(action) ? 'GET' : 'POST' });
}
