import { loadShopping } from './shopping.mjs';
import { formatTaipei } from '../data-source.mjs';
import disenchantCatalog from '../../market/disenchant.json' with { type: 'json' };
import { rankDisenchants } from '../../market/disenchant.mjs';
import { buyFromDepth, money } from '../../market/quotes.mjs';
import { addonScanBrief, missingWatches, readOwner } from './owner.mjs';
import { notificationBrief } from './mcp.mjs';
import { marketExpiry } from './snapshots.mjs';
import { alertRecommendations, matchingAlertTrends } from '../../market/alert-recommendations.mjs';
import { guide as levelingGuide } from '../../market/leveling-guide.mjs';
import { knownCrafts } from '../../market/craft-profit.mjs';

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
const SUPPRESS_NOTIFICATIONS = 4096;
// Wait this long after a snapshot for its trends before editing the hourly report without them.
const trendsGrace = 15 * 60_000;
// KV can serve the previous value for about a minute after a write elsewhere: re-read this often.
const kvRetry = 60_000;
const kvRetries = 5;
const minuteOf = stamp => Math.floor(Date.parse(stamp) / 60_000);
const dayOf = now => new Date(now + 8 * hour).toISOString().slice(0, 10);
const fresh = (stamp, now, hours) => Date.parse(stamp) <= now && now - Date.parse(stamp) < hours * hour;
const price = copper => money(copper).replace(/^0金 /u, '').replace(/^0銀 /u, '');
const dailyItems = levelingGuide.filter(row => [279960, 3928, 250065].includes(row.id));
const raidItems = [{ id: 13446, name: '極效治療藥水' }, { id: 13444, name: '極效法力藥水' },
  { id: 13445, name: '強效防禦藥劑' }];
const localTime = stamp => Number.isFinite(Date.parse(stamp)) ? formatTaipei(stamp, true) : '尚無資料';

// Preserve the previous alert across incomplete observations. Only an actual change in price,
// stock or need ends an episode. The same item can be eligible again after that.
export function opportunities({ brief, character, marketAt }, env, now, excluded) {
  if (!fresh(brief.inventoryAt, now, 24) || !fresh(brief.historyAt, now, 3) || !fresh(marketAt, now, 3)) return null;
  const cleared = new Set();
  const matches = new Map();
  for (const row of [...brief.watch, ...brief.buy]) {
    if (excluded?.has(row.id)) continue;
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

function disenchantOpportunities(depth, sent = [], trends = null, excluded) {
  const matches = new Map();
  const cleared = new Set();
  const observations = new Map();
  for (const key of sent) {
    if (!key.startsWith(disenchantPrefix)) continue;
    const tiers = depth[key.slice(disenchantPrefix.length)];
    if (tiers === undefined || tiers?.[0]?.[0] >= disenchantBuyoutLimit) cleared.add(key);
  }
  for (const row of rankDisenchants(disenchantCatalog, depth, 'sale')) {
    if (excluded?.has(row.id)) continue;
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
  const quote = { id: watch.id, name: watch.name, maxCopper: watch.maxCopper, at: snapshot?.updatedAt ?? null, buyout, units, status };
  if (Number.isSafeInteger(watch.quantity) && watch.quantity > 0) {
    // buyFromDepth uses an exclusive upper bound. Watches include the last copper.
    const fill = buyFromDepth(snapshot, watch.id, watch.quantity, watch.maxCopper + 1);
    quote.quantity = watch.quantity;
    quote.available = fill.unknown ? null : fill.bought;
    quote.cost = fill.unknown ? null : fill.spent;
  }
  return quote;
}

function watchedQuotes(config, snapshot) {
  const quotes = new Map();
  for (const watch of Array.isArray(config) ? config : [config]) {
    const quote = watchedQuote(watch, snapshot);
    if (quote) quotes.set(quote.id, quote);
  }
  return quotes;
}

const watchKey = quote => 'price-watch/' + quote.id;

function watchedPriceLine(quote) {
  const listing = quote.units ? price(quote.buyout) + ' ×' + quote.units + '，' : '';
  const line = quote.name + '　' + listing + quote.status + '（上限 ' + price(quote.maxCopper) + '）';
  if (!quote.quantity) return line;
  if (quote.available === null) return line + '｜需 ' + quote.quantity + ' 件';
  return line + `｜限價內可買 ${quote.available}/${quote.quantity}` + (quote.available ? '，小計 ' + price(quote.cost) : '');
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

function craftLines(trends, input, maxChars, excluded) {
  const skills = input?.owner?.professions?.skills;
  if (!trends?.crafts || !skills) return [];
  const known = new Set(Object.values(skills).flatMap(row => row?.known ?? []));
  const rows = (trends.crafts.rows ?? []).filter(row => !excluded.has(row.product));
  const { picks, doubtful } = knownCrafts({ rows }, known);
  const lines = ['**可做來賣（已學配方，淨利 ≥ 1金）**'];
  const shown = [];
  let room = maxChars - lines[0].length - 1;
  for (const row of picks.slice(0, 3)) {
    const history = row.low7 !== null ? '（7 天 ' + price(row.low7) + '～' + price(row.high7) + '）' : '';
    const line = '• ' + row.name + (row.output > 1 ? '×' + row.output : '') + '｜一口價 ' + price(row.low)
      + '（' + row.units + ' 件）｜材料 ' + price(row.cost) + '｜淨利 ' + price(row.profit) + history;
    if (room < line.length + 1) break;
    lines.push(line);
    shown.push(row);
    room -= line.length + 1;
  }
  if (!shown.length && picks.length) return [];
  if (!picks.length) lines.push('已學配方目前沒有淨利 ≥ 1 金又穩定的。');
  const rest = picks.length - shown.length;
  const notes = [rest ? `另有 ${rest} 項` : '', doubtful.length ? `${doubtful.length} 項掛單少或常低於成本未列` : '']
    .filter(Boolean).join('，');
  if (notes && room >= notes.length + 1) lines.push(notes + '。');
  return lines;
}

function appendAddonScan(lines, scan, nameOf, watches, excluded) {
  if (!scan) return;
  lines.push('**遊戲內全場掃描** ' + localTime(scan.at) + '｜歷史 ' + localTime(scan.historyAt));
  const names = row => nameOf?.(row.id) || '物品 #' + row.id;
  const visible = row => !excluded.has(row.id);
  const deal = scan.deals.find(visible);
  // A saved scan may still use a removed item or a higher price limit.
  const watch = scan.watch.find(row => visible(row) && (!watches || row.price <= watches.get(row.id)?.maxCopper));
  const profit = scan.disenchant.find(visible);
  if (deal) lines.push('• 歷史低價｜' + names(deal) + ' ' + price(deal.price) + '｜門檻內 ' + deal.count + ' 件');
  if (watch) lines.push('• 已到價｜' + names(watch) + ' ' + price(watch.price) + '｜門檻內 ' + watch.count + ' 件');
  if (profit) lines.push('• ' + (profit.evidence ? '分解買點' : '分解觀察') + '｜' + names(profit)
    + ' ' + price(profit.price) + ' ×' + profit.count + '｜每件淨利 +' + price(profit.profit));
  if (!deal && !watch && !profit) lines.push('本輪無符合項目。');
}

function hourlyReport(snapshot, input, state, env, now, summary, gameScan) {
  const lines = ['**黎明之劍｜部落 AH 整點報告**'];
  const excluded = new Set(env.DISCORD_HOURLY_EXCLUDE_IDS);
  const expires = marketExpiry(snapshot);
  const hasMarket = Number.isFinite(expires) && Date.parse(snapshot.updatedAt) <= now;
  const current = hasMarket && expires > now;
  const trends = current ? matchingAlertTrends(snapshot, summary) : null;
  const automatic = current && alertRecommendations(snapshot, summary, input, env.DISCORD_RAID_PLAN, now);
  const targets = missingWatches(input?.owner, env.DISCORD_PRICE_WATCH);
  lines.push('官方快照 ' + (hasMarket ? localTime(snapshot.updatedAt) + '｜下次約 '
    + formatTaipei(Date.parse(snapshot.updatedAt) + hour, true).slice(-5) : '尚無資料') + '（台灣時間）');
  if (current) {
    lines.push('**常用品最低單價**');
    for (const { id, name } of targets ? raidItems : dailyItems) {
      if (excluded.has(id)) continue;
      const tiers = snapshot.depth[id];
      const best = tiers?.[0];
      lines.push('• ' + name + '　' + (best ? price(best[0]) + ' ×' + best[1] : tiers === null ? '價階無法判讀' : '無掛單'));
    }
  }
  const watches = watchedQuotes(targets ?? env.DISCORD_PRICE_WATCH, current ? snapshot : null);
  for (const id of excluded) watches.delete(id);
  if (watches.size) lines.push('**指定價追蹤**', ...Array.from(watches.values(), quote => '• ' + watchedPriceLine(quote)));
  lines.push('庫存 ' + localTime(input?.brief.inventoryAt) + '｜七天走勢更新 ' + localTime(input?.brief.historyAt));
  if (!input) {
    lines.push('個人採買資料讀取失敗，暫緩採買建議。');
  } else if (!fresh(input.brief.inventoryAt, now, 24)) {
    lines.push('個人庫存待更新，暫緩採買建議。請在遊戲 /reload 或登出，再同步存檔。');
  } else if (!automatic && !env.DISCORD_MARKET_ALERTS) {
    const picks = current && opportunities(input, env, now, excluded);
    if (!picks) lines.push('行情或歷史資料待更新，暫緩採買建議。');
    else if (picks.matches.size) {
      lines.push('**目前符合的個人買點**');
      appendMatches(lines, [...picks.matches], 650, 3);
    }
    else lines.push('目前沒有符合條件的個人買點，這輪可以等。');
  }
  appendAddonScan(lines, gameScan, input?.nameOf, env.DISCORD_PRICE_WATCH == null ? null : watches, excluded);
  const footer = [env.DISCORD_HOURLY_ONLY === true ? '這則每小時改寫、不響'
    : '即時提醒今日 ' + state.count + '/2（會響）；這則每小時改寫、不響',
    '<' + guide + '>', '<' + disenchantGuide + '>'];
  const room = () => discordContentLimit - [...lines, ...footer].join('\n').length - 32;
  if (automatic) {
    const dismantle = disenchantOpportunities(snapshot.depth, [], summary, excluded);
    const mainRows = automatic.rows.filter(row => !watches.has(row.id) && !excluded.has(row.id));
    const picks = mainRows.map(row => [row.key, row.text]);
    const actions = mainRows.filter(row => row.immediate).length;
    picks.splice(actions, 0, ...[...dismantle.observations].map(([key, text]) => [key, '分解觀察｜' + text]));
    lines.push('**主動 AH 建議**');
    if (picks.length) appendMatches(lines, picks, room(), 8);
    else lines.push('本輪沒有值得處理的品項。');
  } else if (current && env.DISCORD_MARKET_ALERTS) {
    lines.push('**主動 AH 建議**', '同行情的走勢判讀待更新。');
  } else if (current) appendDisenchants(lines, [...disenchantOpportunities(snapshot.depth, [], null, excluded).matches], footer);
  else lines.push('**附魔拆解買點**', '官方價階待更新，暫無法試算。');
  lines.push(...craftLines(trends, input, room(), excluded));
  return { content: [...lines, ...footer].join('\n'), waiting: current && !!env.DISCORD_MARKET_ALERTS && !trends
    && now - Date.parse(snapshot.updatedAt) < trendsGrace };
}

function webhook(secret) {
  let url;
  try { url = new URL(secret); } catch { return null; }
  if (url.origin !== 'https://discord.com' || !/^\/api\/webhooks\/\d+\/[\w-]+$/u.test(url.pathname)) return null;
  return url;
}

async function discordPost(secret, content, flags = 0) {
  const url = webhook(secret);
  if (!url) return { result: 'invalid_webhook' };
  url.searchParams.set('wait', 'true');
  try {
    const response = await fetch(url.href, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, allowed_mentions: { parse: [] }, ...(flags ? { flags } : {}) }) });
    if (response.ok) {
      const message = await response.json();
      return /^\d+$/u.test(message?.id) ? { result: 'sent', id: message.id } : { result: 'delivery_unknown' };
    }
    return { result: response.status >= 500 ? 'delivery_unknown' : 'discord_http_' + response.status };
  } catch { return { result: 'delivery_unknown' }; } // Discord may already have received a timed-out POST.
}

// Edit a message this webhook sent. 'not_found' means it was deleted: post a new one.
async function discordEdit(secret, id, content) {
  const url = webhook(secret);
  if (!url || !/^\d+$/u.test(id)) return 'invalid_webhook';
  url.pathname += '/messages/' + id;
  try {
    const response = await fetch(url.href, { method: 'PATCH', redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
    if (response.ok) return 'sent';
    if (response.status === 404) return 'not_found';
    return response.status >= 500 ? 'delivery_unknown' : 'discord_http_' + response.status;
  } catch { return 'delivery_unknown'; }
}

const alertKey = item => item.bonus ? item.id + '/' + item.bonus : String(item.id);
const amount = n => n == null ? '待查' : (n / 10000).toFixed(4).replace(/\.?0+$/u, '') + 'G';

export function buyNotice(o) {
  const lines = ['**AH 好價提醒｜' + o.name + '**' + (o.recordMatch ? ' · 歷史低點' : ''),
    '現價 ' + amount(o.price) + ' × ' + o.units + ' 件 · ' + o.targetKind + ' ' + amount(o.target),
    '七天最低 ' + amount(o.low7) + ' · 歷史最低 ' + amount(o.recordLow) + (o.recordDate ? '（' + o.recordDate + '）' : ''),
    o.craft.status + (o.craft.subtotal != null ? ' ' + amount(o.craft.subtotal) : '') + ' · ' + o.advice];
  for (const up of o.upgrades) {
    lines.push((up.spec === 'prot' ? '防護' : '神聖') + ' ' + up.slot + ' +' + up.gain + ' · 比較 ' + (up.replaces || '空欄'));
    if (up.better) lines.push('同部位可比價 ' + up.better.name + ' ' + amount(up.better.price) + '（+' + up.better.gain + '）');
    for (const [title, d] of [['實穿', up.actual], ['最佳持有', up.bestOwned]]) {
      if (!d) continue;
      lines.push((d.change < 0 ? '⚠️ ' : '') + title + '防禦估算 ' + d.defense + ' → ' + d.after
        + '（' + (d.change > 0 ? '+' : '') + d.change + '），距 440 差 ' + d.gap440 + (d.partial ? '，資料不全' : ''));
    }
  }
  lines.push((o.source === 'api' ? '官方' : '本機掃描') + ' · ' + localTime(o.at));
  return lines.join('\n');
}

export class DiscordAlerts {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.env = env;
    this.queue = Promise.resolve();
  }

  fetch(request) {
    const url = new URL(request.url);
    const run = this.queue.then(() => this.handle(url.pathname, url.searchParams.get('force') === '1',
      Date.parse(url.searchParams.get('expect') ?? ''), Date.parse(url.searchParams.get('expectScan') ?? '')));
    this.queue = run.catch(() => {});
    return run;
  }

  // A write of a new snapshot or its trends asks for the report with expect set to its time.
  async alarm() {
    const state = await this.storage.get('alerts');
    const pending = await this.storage.get('buyPending');
    if (pending) {
      const buy = new URL('https://alerts.internal/buy-check');
      for (const k of ['expect', 'expectScan']) if (pending[k]) buy.searchParams.set(k, new Date(pending[k]).toISOString());
      await this.fetch(new Request(buy));
    }
    const url = new URL('https://alerts.internal/hourly');
    if (state?.hourlyPending) url.searchParams.set('expect', state.hourlyPending.expect);
    if (state?.hourlyScanPending) url.searchParams.set('expectScan', state.hourlyScanPending.expect);
    if (url.search) await this.fetch(new Request(url));
  }

  async handle(path, force = false, expect = NaN, expectScan = NaN) {
    const now = Date.now();
    const db = this.storage;
    if (path.startsWith('/buy-')) return this.buyCheck(path, now, expect, expectScan);
    const hourlyOnly = this.env.DISCORD_HOURLY_ONLY === true;
    const state = await db.get('alerts') ?? { test: 'pending', day: dayOf(now), count: 0, sent: [] };
    if (state.day !== dayOf(now)) { state.day = dayOf(now); state.count = 0; }
    const report = () => Response.json({ hourlyOnly, test: state.test, testAt: state.testAt ?? null, testConfirmedBy: state.testConfirmedBy ?? null, day: state.day,
      budgetUsed: state.count, lastCheck: state.lastCheck ?? null, result: state.result ?? null,
      lastDelivery: state.lastDelivery ?? null, sources: state.sources ?? null, disenchant: state.disenchant ?? null,
      priceWatch: state.priceWatch ?? null, priceWatches: state.priceWatches ?? (state.priceWatch ? [state.priceWatch] : []),
      recommendations: state.recommendations ?? null, hourly: state.hourly ?? null }, { headers: { 'Cache-Control': 'no-store' } });
    const save = async () => { await db.put('alerts', state); return report(); };
    if (path === '/status') return report();
    if (!this.env.DISCORD_WEBHOOK_URL) return new Response(null, { status: 503 });
    if (hourlyOnly && ['/check', '/test', '/confirm-test'].includes(path)) return report();
    // The old daily report's commands now refresh the hourly report.
    if (path === '/daily') { path = '/hourly'; force = true; }
    if (path === '/daily-preview') path = '/hourly-preview';
    if (path === '/hourly' || path === '/hourly-preview') {
      const send = path === '/hourly';
      if (send && !hourlyOnly && state.test !== 'sent') return report();
      const [snapshot, input, summary] = await this.notificationData();
      if (send && Number.isFinite(expect)) {
        const wanted = Math.floor(expect / 60_000);
        const behind = !(minuteOf(snapshot?.updatedAt) >= wanted)
          || (!!this.env.DISCORD_MARKET_ALERTS && !(minuteOf(summary?.updatedAt) >= wanted));
        const tries = state.hourlyPending?.expect === new Date(expect).toISOString() ? state.hourlyPending.tries : 0;
        if (behind && tries < kvRetries) {
          state.hourlyPending = { expect: new Date(expect).toISOString(), tries: tries + 1 };
          await db.put('alerts', state);
          await db.setAlarm?.(now + kvRetry);
          return report();
        }
        delete state.hourlyPending;
      }
      const owner = input?.owner ?? await readOwner(this.env, now).catch(() => null);
      const gameScan = addonScanBrief(owner, now);
      if (send && Number.isFinite(expectScan)) {
        const previous = state.hourlyScanPending;
        const wanted = Math.max(expectScan, Date.parse(previous?.expect ?? '') || 0);
        const wantedAt = new Date(wanted).toISOString();
        const tries = previous?.expect === wantedAt ? previous.tries : 0;
        const visible = owner?.scan?.origin === 'forever-ah' && Date.parse(owner.scan.at) >= wanted;
        if (!visible && wanted > now - 3 * hour && tries < kvRetries) {
          state.hourlyScanPending = { expect: wantedAt, tries: tries + 1 };
          await db.put('alerts', state);
          await db.setAlarm?.(now + kvRetry);
          return report();
        }
        delete state.hourlyScanPending;
      }
      const { content, waiting } = hourlyReport(snapshot, input, state, this.env, now, summary, gameScan);
      if (!send) return Response.json({ content, waiting }, { headers: { 'Cache-Control': 'no-store' } });
      const previous = state.hourly ?? {};
      const wantedGameScan = gameScan && Date.parse(gameScan.at) >= expectScan;
      if (!force && waiting && !wantedGameScan) {
        state.hourly = { ...previous, result: previous.result ?? 'waiting_trends', waitingSince: snapshot.updatedAt };
        return save();
      }
      if (!force && previous.messageId && previous.result === 'sent' && await db.get('hourly-content') === content) return report();
      let result = previous.messageId ? await this.edit(previous.messageId, content) : 'not_found';
      let messageId = previous.messageId ?? null;
      if (result === 'not_found' || result === 'invalid_webhook') {
        ({ result, id: messageId = null } = await this.postSilent(content));
      }
      state.hourly = { messageId, result, at: new Date(now).toISOString(), snapshotAt: snapshot?.updatedAt ?? null,
        inventoryAt: input?.brief.inventoryAt ?? null, ...(gameScan ? { gameScanAt: gameScan.at } : {}) };
      console.info('Discord hourly delivery', result, state.hourly.snapshotAt);
      await db.put('hourly-content', result === 'sent' ? content : null);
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
      state.test = await this.post('黎明之劍 AH 測試｜Discord 推播已接通。整點報告每小時改寫同一則訊息、不響；練功、指定價、主動建議與附魔拆解的即時買點每天合計最多兩則，會響。');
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
    const config = this.env.DISCORD_PRICE_WATCH;
    const watches = watchedQuotes(missingWatches(input?.owner, config) ?? config, usableOfficial);
    state.priceWatches = [...watches.values()];
    state.priceWatch = state.priceWatches[0] ?? null; // Keep the original single-item status field.
    if (usableOfficial) state.officialMarketTime = officialTime;

    const resetWatches = new Set(state.priceWatches
      .filter(quote => quote.status === '等價格回落' || quote.status === '無掛單').map(watchKey));
    const marketMatches = automatic?.rows.filter(row => row.immediate && !watches.has(row.id)) ?? [];
    state.recommendations = automatic ? { at: automatic.at, matches: marketMatches.length,
      observed: automatic.rows.length, inventoryCurrent: automatic.knownInventory,
      top: automatic.rows.slice(0, 5).map(({ id, action, reason }) => ({ id, action, reason })) } : null;
    state.sent = state.sent.filter(key => !personal?.cleared.has(key) && !disenchants?.cleared.has(key)
      && !resetWatches.has(key));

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
    const watchBatch = state.priceWatches.filter(quote => quote.status === '已到價' && !state.sent.includes(watchKey(quote)));
    const hasNewMatches = personalBatch.length || disenchantBatch.length || marketBatch.length || watchBatch.length;
    if (!hasNewMatches || state.count >= 2) {
      if (hasNewMatches) state.result = 'daily_limit';
      else if (marketEnabled && usableOfficial && !trends) state.result = 'market_trends_pending';
      else if (personal || disenchants || automatic) state.result = 'no_new_match';
      else if (olderPersonal || olderOfficial) state.result = 'older_snapshot';
      else state.result = input ? 'stale_or_missing_data' : 'data_unavailable';
      return save();
    }

    const officialMatches = watchBatch.length > 0 || disenchantBatch.length > 0 || marketBatch.length > 0;
    const lines = [officialMatches ? '**黎明之劍｜部落 AH 買點**' : '**黎明之劍｜AH 練功買點**'];
    const footer = [];
    const shown = [];
    if (officialMatches) footer.push('官方快照 ' + localTime(snapshot.updatedAt) + '（台灣時間）');
    const urgent = marketBatch.filter(row => row.priority === 0);
    if (urgent.length) {
      lines.push('**近期需要補貨**');
      shown.push(...appendMatches(lines, urgent.map(row => [row.key, row.text]), 450, 3));
    }
    if (watchBatch.length) {
      lines.push('**指定價買點**', ...watchBatch.map(quote => '• ' + watchedPriceLine(quote)));
      footer.push('<https://jakeuj.com/wow-forever-professions/market/#fav=' + watchBatch.map(quote => quote.id).join('.') + '>');
      shown.push(...watchBatch.map(watchKey));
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

  async buyCheck(path, now, expect, expectScan) {
    const db = this.storage;
    const enabled = this.env.DISCORD_BUY_SIGNALS === true;
    const state = await db.get('buySignals') ?? { sent: {} };
    const report = () => Response.json({ enabled, checked: state.checked, result: state.result,
      active: Object.keys(state.sent).length, lastSent: state.lastSent, marketAt: state.marketAt });
    if (path === '/buy-status' || (!enabled && path !== '/buy-preview')) return report();
    const { view, data, market, owner } = await loadShopping(this.env, now);
    const result = view.build({ mode: 'signals', limit: Infinity });
    if (path === '/buy-preview') return Response.json({ enabled, indexReady: result.indexReady,
      historyAt: result.historyAt, notices: result.items.map(buyNotice) });
    const pending = await db.get('buyPending') || {};
    const wanted = Math.max(expect || 0, pending.expect || 0);
    const saved = Math.max(expectScan || 0, pending.expectScan || 0);
    const behind = (wanted && (!(Date.parse(data?.updatedAt) >= wanted) || !(Date.parse(market?.updatedAt) >= wanted)))
      || (saved && !(Date.parse(owner?.pushedAt) >= saved));
    if (behind) {
      const tries = pending.expect === wanted && pending.expectScan === saved ? pending.tries : 0;
      if (tries < kvRetries) {
        await db.put('buyPending', { expect: wanted, expectScan: saved, tries: tries + 1 });
        await db.setAlarm?.(now + 20000);
      } else await db.delete('buyPending');
      return report();
    }
    if (pending.tries) await db.delete('buyPending');
    state.checked = new Date(now).toISOString();
    state.marketAt = data?.updatedAt;
    state.result = 'no_change';
    state.triggered ??= {};
    for (const key of result.cleared) {
      delete state.sent[key];
      delete state.triggered[key];
    }
    // Coalesce both specs and multiple items into one message whenever possible.
    const unsent = result.items.filter(o => (state.sent[alertKey(o)] ?? Infinity) > o.price);
    while (unsent.length) {
      const batch = [];
      let content = '';
      while (unsent.length) {
        const line = buyNotice(unsent[0]).slice(0, discordContentLimit);
        if (content && content.length + 2 + line.length > discordContentLimit) break;
        content += (content ? '\n\n' : '') + line;
        batch.push(unsent.shift());
      }
      const before = { ...state.sent }, times = { ...state.triggered };
      for (const item of batch) {
        state.sent[alertKey(item)] = item.price;
        state.triggered[alertKey(item)] = { price: item.price, at: state.checked };
      }
      state.result = 'delivery_unknown';
      await db.put('buySignals', state);
      state.result = await this.post(content);
      if (state.result === 'sent') state.lastSent = state.checked;
      else if (state.result !== 'delivery_unknown') { state.sent = before; state.triggered = times; break; }
    }
    if (state.result !== 'no_change' || result.cleared.some(k => state.published?.[k])) {
      await this.env.SNAPSHOTS.put('buy-episodes', JSON.stringify(state.triggered), { expirationTtl: 30 * 86400 });
      state.published = { ...state.sent };
    }
    await db.put('buySignals', state);
    return report();
  }

  notificationData() {
    return Promise.all([this.env.SNAPSHOTS.get('market-depth', 'json').catch(() => null), this.brief().catch(() => null),
      this.env.SNAPSHOTS.get('market-alert-trends', 'json').catch(() => null)]);
  }

  brief() { return notificationBrief(this.env, this.env.DISCORD_WRIT_ZONE ?? ''); }
  post(content) { return discordPost(this.env.DISCORD_WEBHOOK_URL, content).then(({ result }) => result); }
  postSilent(content) { return discordPost(this.env.DISCORD_WEBHOOK_URL, content, SUPPRESS_NOTIFICATIONS); }
  edit(id, content) { return discordEdit(this.env.DISCORD_WEBHOOK_URL, id, content); }
}

export const READ_ONLY_ACTIONS = ['buy-status', 'buy-preview', 'status', 'daily-preview', 'hourly-preview'];

export function dispatchDiscord(env, action, { force = false, expect = null, expectScan = null } = {}) {
  if (!env.DISCORD_ALERTS || !env.DISCORD_WEBHOOK_URL) return Promise.resolve(new Response(null, { status: 503 }));
  const stub = env.DISCORD_ALERTS.get(env.DISCORD_ALERTS.idFromName('owner'));
  const query = new URLSearchParams({ ...(force ? { force: '1' } : {}), ...(expect ? { expect } : {}) });
  if (Number.isFinite(expectScan)) query.set('expectScan', new Date(expectScan).toISOString());
  return stub.fetch('https://alerts.internal/' + action + (query.size ? '?' + query : ''),
    { method: READ_ONLY_ACTIONS.includes(action) ? 'GET' : 'POST' });
}
