import { formatTaipei } from '../data-source.mjs';
import disenchantCatalog from '../../market/disenchant.json' with { type: 'json' };
import { rankDisenchants } from '../../market/disenchant.mjs';
import { money } from '../../market/quotes.mjs';
import { notificationBrief } from './mcp.mjs';
import { marketExpiry } from './snapshots.mjs';
import { alertRecommendations, matchingAlertTrends } from '../../market/alert-recommendations.mjs';
import { guide as levelingGuide } from '../../market/leveling-guide.mjs';

const hour = 3600_000;
const eligible = new Set(['救急', '料理', '藥劑', '營地', '裝備']);
const clearsAlert = new Set(['庫存已足', '等價格回落', 'NPC 較便宜', '自製材料較便宜', '目前無掛單']);
const guide = 'https://jakeuj.com/wow-forever-professions/guides/paladin/supplies/';
const disenchantGuide = 'https://jakeuj.com/wow-forever-professions/market/disenchant/';
const disenchantPrefix = 'disenchant/';
const copperPerGold = 10_000;
const disenchantBuyoutLimit = 5 * copperPerGold;
const disenchantProfitThreshold = copperPerGold;
const discordContentLimit = 2000;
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

function disenchantOpportunities(depth, sent = [], trends = null) {
  const matches = new Map();
  const cleared = new Set();
  const observations = new Map();
  for (const key of sent) {
    if (!key.startsWith(disenchantPrefix)) continue;
    const tiers = depth[key.slice(disenchantPrefix.length)];
    if (tiers === undefined || tiers?.[0]?.[0] >= disenchantBuyoutLimit) cleared.add(key);
  }
  for (const row of rankDisenchants(disenchantCatalog, depth, 'sale')) {
    const key = disenchantPrefix + row.id;
    if (row.price > 0 && row.price < disenchantBuyoutLimit && row.count > 0
      && row.spread > disenchantProfitThreshold && row.breakEvenRate === 1) {
      const label = `${row.name}｜一口價 ${price(row.price)} ×${row.count}｜每件預期淨利 +${price(row.spread)}｜回本 100%`;
      if (trends) {
        const outcomes = row.details.map(result => {
          const low = trends.items[result.material]?.materialLow;
          if (!(low > 0)) return null;
          const conversion = trends.items[disenchantCatalog.conversions[result.material]]?.materialLow;
          const unit = Math.min(low, depth[result.material][0][0], conversion ? Math.floor(conversion / 3) : Infinity);
          return Math.min(result.value, Math.floor(unit * result.quantity * 0.95)) - row.price;
        });
        const stress = outcomes.every(value => value !== null)
          ? Math.floor(outcomes.reduce((total, value, index) => total + value * row.details[index].probability, 0)) : null;
        const warning = stress === null ? '近期材料樣本不足'
          : `近期低價估 ${price(stress)}，${outcomes.some(value => value < 0) ? '部分產物可能虧損' : '售速待核實'}`;
        observations.set(key, label + '｜' + warning);
      } else {
        matches.set(key, label);
      }
    } else {
      cleared.add(key);
    }
  }
  return { matches, cleared, observations };
}

function watchedQuote(watch, snapshot) {
  if (!Number.isSafeInteger(watch?.id) || watch.id < 1 || typeof watch.name !== 'string' || !watch.name
    || !Number.isSafeInteger(watch.maxCopper) || watch.maxCopper < 1) return null;
  const tiers = snapshot?.depth[watch.id];
  const [buyout, units] = tiers?.[0] ?? [null, 0];
  const status = !snapshot ? '官方價階待更新' : tiers === null ? '價階無法判讀' : !units ? '無掛單'
    : buyout <= watch.maxCopper ? '已到價' : '等價格回落';
  return { id: watch.id, name: watch.name, maxCopper: watch.maxCopper, at: snapshot?.updatedAt ?? null, buyout, units, status };
}

function watchedPriceLine(quote) {
  const listing = quote.units ? price(quote.buyout) + ' ×' + quote.units + '，' : '';
  return quote.name + '　' + listing + quote.status + '（上限 ' + price(quote.maxCopper) + '）';
}

function appendMatches(lines, entries, maxChars, maxRows = entries.length) {
  const shown = [];
  for (const [key, match] of entries) {
    const line = '• ' + match;
    if (shown.length >= maxRows || maxChars < line.length + 1) break;
    lines.push(line);
    shown.push(key);
    maxChars -= line.length + 1;
  }
  if (shown.length < entries.length) lines.push(`另有 ${entries.length - shown.length} 種符合條件。`);
  return shown;
}

function appendDisenchants(lines, entries, footer) {
  lines.push('**附魔拆解買點**', '一口價 < 5金｜單件回本率 100%｜每件預期淨利 > 1金（材料掛價扣 5%）');
  if (!entries.length) {
    lines.push('目前沒有符合條件的拆解買點。');
    return [];
  }
  // Leave room for the count of omitted matches as well as the footer.
  const maxChars = discordContentLimit - [...lines, ...footer].join('\n').length - 32;
  return appendMatches(lines, entries, maxChars, 10);
}

function morningReport(snapshot, input, state, env, now, summary) {
  const day = dayOf(now);
  const lines = ['**黎明之劍｜部落 AH 日報**', '產生 ' + formatTaipei(now, true) + '（台灣時間）'];
  const expires = marketExpiry(snapshot);
  const hasMarket = Number.isFinite(expires) && Date.parse(snapshot.updatedAt) <= now;
  const current = hasMarket && expires > now;
  const automatic = current && alertRecommendations(snapshot, summary, input, env.DISCORD_RAID_PLAN, now);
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
  const watch = watchedQuote(env.DISCORD_PRICE_WATCH, current ? snapshot : null);
  if (watch) lines.push('**指定價追蹤**', '• ' + watchedPriceLine(watch));
  lines.push('庫存 ' + localTime(input?.brief.inventoryAt) + '｜七天走勢更新 ' + localTime(input?.brief.historyAt));
  if (!input) {
    lines.push('個人採買資料讀取失敗，暫緩採買建議。');
  } else if (!fresh(input.brief.inventoryAt, now, 24)) {
    lines.push('個人庫存待更新，暫緩採買建議。請在遊戲 /reload 或登出，再同步存檔。');
  } else if (!automatic && !env.DISCORD_MARKET_ALERTS) {
    const picks = morningAvailable && opportunities(input, env, now);
    if (!picks) lines.push('行情或歷史資料待更新，暫緩採買建議。');
    else if (picks.matches.size) {
      lines.push('**目前符合的個人買點**');
      appendMatches(lines, [...picks.matches], 650, 3);
    }
    else lines.push('目前沒有符合條件的個人買點，這輪可以等。');
  }
  const footer = ['上次買點檢查 ' + localTime(state.lastCheck) + '｜今日買點額度已用或保留 ' + state.count + '/2',
    '<' + guide + '>', '<' + disenchantGuide + '>'];
  if (automatic) {
    const dismantle = disenchantOpportunities(snapshot.depth, [], summary);
    const mainRows = automatic.rows.filter(row => row.id !== watch?.id);
    const picks = mainRows.map(row => [row.key, row.text]);
    const actions = mainRows.filter(row => row.immediate).length;
    picks.splice(actions, 0, ...[...dismantle.observations].map(([key, text]) => [key, '分解觀察｜' + text]));
    lines.push('**主動 AH 建議**');
    if (picks.length) appendMatches(lines, picks, discordContentLimit - [...lines, ...footer].join('\n').length - 32, 5);
    else lines.push('本輪沒有值得處理的品項。');
  } else if (current && env.DISCORD_MARKET_ALERTS) {
    lines.push('**主動 AH 建議**', '同行情的走勢判讀待更新。');
  } else if (current) appendDisenchants(lines, [...disenchantOpportunities(snapshot.depth).matches], footer);
  else lines.push('**附魔拆解買點**', '官方價階待更新，暫無法試算。');
  return [...lines, ...footer].join('\n');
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
      lastDelivery: state.lastDelivery ?? null, sources: state.sources ?? null, disenchant: state.disenchant ?? null,
      priceWatch: state.priceWatch ?? null, recommendations: state.recommendations ?? null, daily: state.daily ?? null }, { headers: { 'Cache-Control': 'no-store' } });
    const save = async () => { await db.put('alerts', state); return report(); };
    if (path === '/status') return report();
    if (!this.env.DISCORD_WEBHOOK_URL) return new Response(null, { status: 503 });
    if (path === '/daily' || path === '/daily-preview') {
      const send = path === '/daily';
      if (send && (state.test !== 'sent' || (state.daily?.day === state.day
        && ['sent', 'delivery_unknown'].includes(state.daily.result)))) return report();
      const [snapshot, input, summary] = await this.notificationData();
      const content = morningReport(snapshot, input, state, this.env, now, summary);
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
      state.test = await this.post('黎明之劍 AH 測試｜Discord 推播已接通。台灣時間 10:00 收日報，練功、指定價與附魔拆解即時買點每天合計最多兩則。');
      if (state.test === 'sent') state.testConfirmedBy = 'discord';
      return save();
    }
    if (path !== '/check') return new Response(null, { status: 404 });
    if (state.test !== 'sent') return report();
    state.lastCheck = new Date(now).toISOString();
    const [snapshot, input, summary] = await this.notificationData();
    let personal = input && opportunities(input, this.env, now);
    const personalMarketTime = Date.parse(input?.marketAt);
    const inventoryTime = Date.parse(input?.brief.inventoryAt);
    const olderPersonal = personal && (personalMarketTime < (state.marketTime ?? 0) || inventoryTime < (state.inventoryTime ?? 0));
    if (input) state.sources = { marketAt: input.marketAt, historyAt: input.brief.historyAt, inventoryAt: input.brief.inventoryAt };
    if (olderPersonal) personal = null;
    if (personal) {
      state.marketTime = personalMarketTime;
      state.inventoryTime = inventoryTime;
    }

    const officialTime = Date.parse(snapshot?.updatedAt);
    const officialCurrent = officialTime <= now && marketExpiry(snapshot) > now;
    const olderOfficial = officialCurrent && officialTime < (state.officialMarketTime ?? state.disenchantMarketTime ?? 0);
    const usableOfficial = officialCurrent && !olderOfficial ? snapshot : null;
    const trends = matchingAlertTrends(usableOfficial, summary);
    const automatic = alertRecommendations(usableOfficial, trends, input, this.env.DISCORD_RAID_PLAN, now);
    const marketEnabled = !!this.env.DISCORD_MARKET_ALERTS || !!trends;
    const disenchants = usableOfficial && (!marketEnabled || trends)
      ? disenchantOpportunities(usableOfficial.depth, state.sent, trends) : null;
    state.disenchant = disenchants ? { at: usableOfficial.updatedAt, matches: disenchants.matches.size + disenchants.observations.size } : null;
    const watch = watchedQuote(this.env.DISCORD_PRICE_WATCH, usableOfficial);
    state.priceWatch = watch;
    if (usableOfficial) state.officialMarketTime = officialTime;

    const watchKey = watch ? 'price-watch/' + watch.id : null;
    const resetWatch = watch?.status === '等價格回落' || watch?.status === '無掛單';
    const marketMatches = automatic?.rows.filter(row => row.immediate && row.id !== watch?.id) ?? [];
    state.recommendations = automatic ? { at: automatic.at, matches: marketMatches.length,
      observed: automatic.rows.length, inventoryCurrent: automatic.knownInventory,
      top: automatic.rows.slice(0, 5).map(({ id, action, reason }) => ({ id, action, reason })) } : null;
    state.sent = state.sent.filter(key => !personal?.cleared.has(key) && !disenchants?.cleared.has(key)
      && !(resetWatch && key === watchKey));

    if (automatic?.knownInventory && Date.parse(automatic.at) > (state.recommendationTime ?? 0)) {
      state.recommendationTime = Date.parse(automatic.at);
      const clearedOnce = new Set(state.recommendationCleared ?? []);
      const matched = new Set(marketMatches.map(row => row.key));
      state.recommendationCleared = [];
      state.sent = state.sent.filter(key => {
        if (!key.startsWith('market/') || matched.has(key)) return true;
        const id = Number(key.split('/').at(-1));
        const evaluated = Object.hasOwn(trends.items, id) && (key.startsWith('market/vendor/')
          ? Object.hasOwn(trends.vendorPrices ?? {}, id) : trends.items[id].median > 0);
        if (!evaluated || usableOfficial.depth[id] === null) return true;
        if (clearedOnce.has(key)) return false;
        state.recommendationCleared.push(key);
        return true;
      });
    }
    const unsent = ([key]) => !state.sent.includes(key);
    const personalBatch = [...(personal?.matches ?? [])].filter(entry => unsent(entry)
      && (!marketEnabled || entry[0].includes('/writ/')));
    const marketBatch = marketMatches.filter(row => !state.sent.includes(row.key));
    const disenchantBatch = [...(disenchants?.matches ?? [])].filter(unsent);
    const watchHit = watch?.status === '已到價' && !state.sent.includes(watchKey);
    const hasNewMatches = personalBatch.length || disenchantBatch.length || marketBatch.length || watchHit;
    if (!hasNewMatches || state.count >= 2) {
      if (hasNewMatches) state.result = 'daily_limit';
      else if (marketEnabled && usableOfficial && !trends) state.result = 'market_trends_pending';
      else if (personal || disenchants || automatic) state.result = 'no_new_match';
      else if (olderPersonal || olderOfficial) state.result = 'older_snapshot';
      else state.result = input ? 'stale_or_missing_data' : 'data_unavailable';
      return save();
    }

    const officialMatches = watchHit || disenchantBatch.length > 0 || marketBatch.length > 0;
    const lines = [officialMatches ? '**黎明之劍｜部落 AH 買點**' : '**黎明之劍｜AH 練功買點**'];
    const footer = [];
    const shown = [];
    if (officialMatches) footer.push('官方快照 ' + localTime(snapshot.updatedAt) + '（台灣時間）');
    const urgent = marketBatch.filter(row => row.priority === 0);
    if (urgent.length) {
      lines.push('**近期需要補貨**');
      shown.push(...appendMatches(lines, urgent.map(row => [row.key, row.text]), 450, 3));
    }
    if (watchHit) {
      lines.push('**指定價買點**', '• ' + watchedPriceLine(watch));
      footer.push('<https://jakeuj.com/wow-forever-professions/market/#fav=' + watch.id + '>');
      shown.push(watchKey);
    }
    const other = marketBatch.filter(row => row.priority !== 0);
    if (other.length) {
      lines.push('**主動 AH 建議**');
      shown.push(...appendMatches(lines, other.map(row => [row.key, row.text]), 650, 4));
      footer.push('<https://jakeuj.com/wow-forever-professions/market/risers/>');
    }
    if (personalBatch.length) {
      if (officialMatches) lines.push('**個人買點**');
      shown.push(...appendMatches(lines, personalBatch, officialMatches ? 420 : 1600));
      footer.push('庫存 ' + formatTaipei(input.brief.inventoryAt, true) + ' 台灣時間', '<' + guide + '>');
    }
    if (disenchantBatch.length) {
      footer.push('<' + disenchantGuide + '>');
      shown.push(...appendDisenchants(lines, disenchantBatch, footer));
    }
    const before = state.sent.slice();
    state.sent.push(...shown);
    state.count++;
    state.result = 'delivery_unknown';
    // Reserve durably before any external effect, including in the event of a Worker restart.
    await db.put('alerts', state);
    state.result = await this.post([...lines, ...footer].join('\n'));
    if (state.result === 'sent') state.lastDelivery = state.lastCheck;
    else if (state.result !== 'delivery_unknown') {
      state.sent = before;
      state.count--;
    }
    return save();
  }

  notificationData() {
    return Promise.all([this.env.SNAPSHOTS.get('market-depth', 'json').catch(() => null), this.brief().catch(() => null),
      this.env.SNAPSHOTS.get('market-alert-trends', 'json').catch(() => null)]);
  }

  brief() { return notificationBrief(this.env, this.env.DISCORD_WRIT_ZONE ?? ''); }
  post(content) { return discordPost(this.env.DISCORD_WEBHOOK_URL, content); }
}

export function dispatchDiscord(env, action) {
  if (!env.DISCORD_ALERTS || !env.DISCORD_WEBHOOK_URL) return Promise.resolve(new Response(null, { status: 503 }));
  const stub = env.DISCORD_ALERTS.get(env.DISCORD_ALERTS.idFromName('owner'));
  return stub.fetch('https://alerts.internal/' + action, { method: ['status', 'daily-preview'].includes(action) ? 'GET' : 'POST' });
}
