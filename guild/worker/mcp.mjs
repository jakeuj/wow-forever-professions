// Read-only MCP endpoint (Streamable HTTP, stateless, no SSE). Only authenticated
// owner, Muse and Grok requests can read the owner's uploaded saves (see owner.mjs).
import { armoryResponse } from './armory.mjs';
import { marketExpiry } from './snapshots.mjs';
import { SOURCE_LABELS, addonScanBrief, pickPrice, priceSources, randomRows, readOwner } from './owner.mjs';
import { guildDataOrigin } from '../data-source.mjs';
import { characterSlug, classNames } from '../../players/model.mjs';
import { gear as guideGear } from '../../market/gear/model.mjs';
import { shoppingData, shoppingView, loadShopping } from './shopping.mjs';
import { gearCost, vendorSellPrices } from '../../market/gear-cost.mjs';
import { priceAt } from '../../market/model.mjs';
import { buyFromDepth } from '../../market/quotes.mjs';
import { categories } from '../../market/leveling-guide.mjs';
import { levelingBrief, ownerCharacter, quantile } from '../../market/leveling-brief.mjs';
import { shoppingText } from '../../market/tools.mjs';

const MARKET_URL = 'https://raw.githubusercontent.com/jakeuj/wow-forever-professions/main/market/data.json';
const AUCTIONS_URL = 'https://raw.githubusercontent.com/jakeuj/wow-forever-professions/auction-data/auctions.json';
const CATALOG_TTL = 15 * 60 * 1000;
const AUCTIONS_TTL = 5 * 60 * 1000;
const MAX_BODY = 256 * 1024;
const MAX_BATCH = 20;
const MAX_QUANTITY = 1_000_000;
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const DEFAULT_PROTOCOL = '2025-03-26';
const ALLOW = 'POST, DELETE, OPTIONS';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex',
};

// Its message is shown to the caller; any other error becomes a generic one.
class ToolError extends Error {}

// Keyed by fetch implementation, so an injected fetch never sees another one's data.
const caches = new WeakMap();

async function cachedJson(ctx, url, ttl, prepare) {
  let cache = caches.get(ctx.fetch);
  if (!cache) caches.set(ctx.fetch, cache = new Map());
  const hit = cache.get(url);
  if (hit?.expires > ctx.now()) return hit.value;
  try {
    const { fetch: load } = ctx;
    const response = await load(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const value = prepare(await response.json());
    cache.set(url, { value, expires: ctx.now() + ttl });
    return value;
  } catch (error) {
    if (hit) return hit.value;
    throw error;
  }
}

function moneyText(copper) {
  if (copper === null) return null;
  const value = Math.round(copper * 100) / 100;
  if (value >= 10000) return `${(value / 10000).toFixed(2)}g`;
  if (value >= 100) return `${(value / 100).toFixed(2)}s`;
  return `${value}c`;
}

function alertPriceText(copper) {
  if (copper < 10000) return moneyText(copper);
  const gold = Math.floor(copper / 10000);
  const fraction = String(copper % 10000).padStart(4, '0');
  return `${gold}.${fraction}g`;
}

// Taiwan time (UTC+8, no daylight saving). Intl's zh-TW output holds non-ASCII spaces that vary by ICU version.
function taipeiText(value) {
  return new Date(Date.parse(value) + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
}

const taipeiOrNull = value => Number.isFinite(Date.parse(value)) ? taipeiText(value) : null;

// Hours are counted from the Unix epoch (UTC).
function hourText(hour) {
  const text = new Date((hour + 8) * 3600e3).toISOString().slice(5, 13).replace('-', '/').replace('T', ' ');
  return `${text}:00`;
}

// ---- Arguments

function argumentsOf(value) {
  if (value === undefined || value === null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) throw new ToolError('arguments 必須是物件。');
  return value;
}

function numberOf(value, label, { integer = false, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || (integer && !Number.isInteger(value))
    || value < min || value > max) {
    throw new ToolError(`${label} 必須是 ${min} 到 ${max} 之間的${integer ? '整數' : '數字'}。`);
  }
  return value;
}

function priceOf(entry, field, label) {
  const copper = numberOf(entry[`${field}Copper`], `${label}.${field}Copper`, { min: 1 });
  const gold = numberOf(entry[`${field}Gold`], `${label}.${field}Gold`, { min: 0.0001 });
  return copper ?? (gold === null ? null : Math.round(gold * 10000));
}

function entriesOf(items, max) {
  if (!Array.isArray(items) || !items.length) throw new ToolError('items 必須是至少一筆的陣列。');
  if (items.length > max) throw new ToolError(`items 最多 ${max} 筆，這次有 ${items.length} 筆。`);
  return items.map((raw, index) => {
    const label = `items[${index}]`;
    const entry = typeof raw === 'string' || typeof raw === 'number' ? { query: raw } : raw;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new ToolError(`${label} 必須是物品名稱、物品 ID，或含 query 的物件。`);
    }
    const { query } = entry;
    const valid = typeof query === 'number' ? Number.isSafeInteger(query) && query > 0
      : typeof query === 'string' && query.trim() && query.length <= 100;
    if (!valid) throw new ToolError(`${label}.query 必須是物品名稱（100 字內）或正整數物品 ID。`);
    return { ...entry, query: typeof query === 'string' ? query.trim() : query, label,
      quantity: numberOf(entry.quantity, `${label}.quantity`, { integer: true, max: MAX_QUANTITY }) || 0 };
  });
}

// ---- Data

async function readMarket(ctx) {
  const market = await ctx.env.SNAPSHOTS.get('market-depth', 'json');
  return marketExpiry(market) > ctx.now() ? market : null;
}

function readOwnerOnce(ctx) {
  if (!ctx.owner) return Promise.resolve(null);
  ctx.ownerData ??= readOwner(ctx.env, ctx.now());
  return ctx.ownerData;
}

function marketHeader(updatedAt) {
  return { market: '亞服 PvP 部落 113 號拍賣場', updatedAt, updatedAtTaipei: taipeiText(updatedAt) };
}

function sourceInfo(source) {
  return { kind: source.kind, label: (source.label ?? SOURCE_LABELS[source.kind]) + (source.mode ? `（${source.mode}）` : ''),
    at: source.at, atTaipei: taipeiText(source.at), ...(source.usable ? {} : { used: false, reason: '超過三小時，不採用' }) };
}

// Prices for one call. Public: the official ladder. Owner: per item, the newest source within
// three hours that knows it (official API, DungeonsForever scan, Auctionator scan).
async function priceView(ctx) {
  if (!ctx.owner) {
    const market = await readMarket(ctx);
    return market && { updatedAt: market.updatedAt, header: marketHeader(market.updatedAt), owner: null,
      pick: id => ({ ladder: ladderOf(market, id), ...(unreadable(market, id) ? { unreadable: true } : {}) }) };
  }
  const [market, owner] = await Promise.all([ctx.env.SNAPSHOTS.get('market-depth', 'json'), readOwnerOnce(ctx)]);
  const sources = priceSources(market, owner, ctx.now());
  const newest = sources.find(source => source.usable);
  return newest && { updatedAt: newest.at, owner, sources,
    header: { ...marketHeader(newest.at), sources: sources.map(sourceInfo) }, pick: id => pickPrice(sources, id) };
}

async function requireView(ctx) {
  const view = await priceView(ctx);
  if (!view) throw new ToolError('目前沒有三小時內的部落拍賣場價階，請等下一次每小時更新後再查。');
  return view;
}

const DEPTH_NOTE = '拍賣小幫手只記最低價與總件數，價位與買滿試算都按最低價估，實際可能更貴。';

function sourceFields(picked) {
  if (!picked.source) return {};
  return { source: picked.source, ...(picked.depthUnknown ? { depthUnknown: true, depthNote: DEPTH_NOTE } : {}) };
}

function randomFields(owner, id) {
  const rows = randomRows(owner, id);
  if (!rows.length) return {};
  return { randomSuffixes: { source: 'auctionator', atTaipei: taipeiText(owner.auctionator.at),
    note: '隨機屬性裝備依詞綴（bonus ID）分開的最低價與件數。拍賣小幫手記的是當天看過的詞綴，可能含已賣掉的。',
    rows: rows.sort((a, b) => a[1] - b[1]).slice(0, 10)
      .map(([bonusId, low, count]) => ({ bonusId, minPriceCopper: low, minPriceText: moneyText(low), units: count })) } };
}

const normalized = text => text.normalize('NFKC').trim().toLowerCase();

function prepareCatalog(catalog) {
  const { fields, items } = catalog;
  const [id, name, quality] = ['id', 'name', 'quality'].map(field => fields.indexOf(field));
  const rows = items.filter(row => typeof row[name] === 'string')
    .map(row => ({ id: row[id], name: row[name], junk: row[quality] === 0, key: normalized(row[name]) }));
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const item of [...guideGear, { id: 279258, name: '蠻皮護甲片' }, { id: 252485, name: '戰熊頭盔' },
    { id: 252486, name: '鐵羽護腿' }, { id: 12753, name: '暗影之皮' }]) {
    if (byId.has(item.id)) continue;
    const row = { id: item.id, name: item.name, junk: false, key: normalized(item.name) };
    byId.set(row.id, row);
    rows.push(row);
  }
  return { rows, byId, vendorPrices: vendorSellPrices(catalog) };
}

function itemId(query) {
  if (typeof query === 'number') return query;
  return /^[1-9]\d{0,9}$/u.test(query) ? Number(query) : null;
}

// Numeric queries still work without names when the catalog is down.
async function loadCatalog(ctx, entries) {
  try {
    return await cachedJson(ctx, ctx.marketUrl, CATALOG_TTL, prepareCatalog);
  } catch {
    if (entries.every(entry => itemId(entry.query) !== null)) return { rows: [], byId: new Map(), missing: true };
    throw new ToolError('物品名稱目錄暫時無法讀取，請稍後再試，或改用物品 ID 查詢。');
  }
}

function resolveItem(catalog, query) {
  const id = itemId(query);
  if (id !== null) return { query, id, name: catalog.byId.get(id)?.name ?? null };
  const key = normalized(query);
  const same = catalog.rows.filter(row => row.key === key);
  const exact = same.filter(row => !row.junk);
  const brief = rows => rows.slice(0, 10).map(row => ({ id: row.id, name: row.name }));
  if (exact.length) {
    return { query, id: exact[0].id, name: exact[0].name,
      ...(exact.length > 1 ? { sameNameIds: exact.slice(1).map(row => row.id) } : {}) };
  }
  if (same.length) return { query, error: '同名物品都是垃圾品質，需要時請改用物品 ID 查詢。', candidates: brief(same) };
  const partial = catalog.rows.filter(row => !row.junk && row.key.includes(key));
  if (partial.length === 1) return { query, id: partial[0].id, name: partial[0].name, matchedBy: 'partial' };
  return partial.length
    ? { query, error: `有 ${partial.length} 個名稱包含「${query}」的物品，請指定完整名稱或物品 ID。`, candidates: brief(partial) }
    : { query, error: `找不到名稱包含「${query}」的物品。` };
}

function ladderOf(market, id) {
  const tiers = market.depth[id];
  return Array.isArray(tiers) ? tiers : [];
}

// The collector stores null when an item's listings could not be read reliably.
function unreadable(market, id) {
  return Object.hasOwn(market.depth, id) && !Array.isArray(market.depth[id]);
}

function tierRows(ladder, count) {
  return ladder.slice(0, count).map(([price, quantity]) => ({ priceCopper: price, priceText: moneyText(price), quantity }));
}

function units(ladder, limit = Infinity) {
  return ladder.reduce((sum, [price, quantity]) => sum + (price <= limit ? quantity : 0), 0);
}

function fillOf(ladder, quantity) {
  const { bought, missing, spent } = buyFromDepth({ depth: { 0: ladder } }, 0, quantity);
  const average = bought ? Math.round(spent / bought * 100) / 100 : null;
  return { requested: quantity, fillable: bought, shortfall: missing, totalCopper: spent, totalText: moneyText(spent),
    avgCopper: average, avgText: moneyText(average) };
}

function quoteOf({ ladder, unreadable: broken }) {
  const lowest = ladder[0]?.[0] ?? null;
  return { totalAvailable: units(ladder), minPriceCopper: lowest, minPriceText: moneyText(lowest),
    ...(broken ? { warning: '這項物品的官方掛單資料異常，無法判斷價格與件數。' } : {}) };
}

const catalogWarning = catalog => catalog.missing ? { warning: '物品名稱目錄暫時無法讀取，只能顯示物品 ID。' } : {};

// ---- Tools

async function evidenceFor(ctx, view) {
  ctx.shopping ??= shoppingData(ctx.env).catch(() => null);
  const data = await ctx.shopping;
  if (!data) return () => ({});
  const sources = view.sources ?? [{ kind: 'api', usable: true, at: view.updatedAt, pick: view.pick }];
  const shop = shoppingView(data, sources, view.owner, ctx.now());
  return (id, n, fee, bonus = 0) => ({ shopping: shop.quote(id, n || 1, bonus, fee, true) });
}

async function getItemPrices(ctx, args) {
  const entries = entriesOf(args.items, 50);
  const view = await requireView(ctx);
  const [catalog, evidence] = await Promise.all([loadCatalog(ctx, entries), evidenceFor(ctx, view)]);
  if (args.feeCopper != null && (!Number.isSafeInteger(args.feeCopper) || args.feeCopper < 0)) throw new ToolError('代工費請用非負整數銅。');
  return { ...view.header, ...catalogWarning(catalog), items: entries.map(({ query, quantity, bonus = 0 }) => {
    const item = resolveItem(catalog, query);
    if (item.error) return item;
    if (!Number.isSafeInteger(bonus) || bonus < 0) throw new ToolError('bonus 必須是詞綴 ID。');
    const extra = evidence(item.id, quantity, args.feeCopper, bonus);
    if (bonus) return { ...item, ...extra, ...(!extra.shopping ? { warning: '本輪詞綴資料尚未到齊' } : {}) };
    const picked = view.pick(item.id);
    return { ...item, ...extra, ...quoteOf(picked), tiers: tierRows(picked.ladder, 8),
      ...(quantity ? { buyFill: fillOf(picked.ladder, quantity) } : {}), ...sourceFields(picked),
      ...randomFields(view.owner, item.id) };
  }) };
}

// Linear interpolation between closest ranks.
const price = copper => ({ copper, text: moneyText(copper) });

const liveFields = picked => ({ liveTiers: tierRows(picked.ladder, 3),
  ...(picked.source ? { liveSource: picked.source, ...(picked.depthUnknown ? { depthUnknown: true } : {}) } : {}) });

async function getItemTrend(ctx, args) {
  const entries = entriesOf(args.items, 20);
  const days = numberOf(args.days, 'days', { integer: true, min: 1, max: 30 }) ?? 7;
  const catalog = await loadCatalog(ctx, entries);
  let record;
  try {
    record = await cachedJson(ctx, ctx.auctionsUrl, AUCTIONS_TTL, data => data);
  } catch {
    throw new ToolError('每小時拍賣紀錄暫時無法讀取，請稍後再試。');
  }
  if (!record.hours?.length) throw new ToolError('每小時拍賣紀錄目前沒有快照。');
  const view = await priceView(ctx).catch(() => null);
  const latest = record.hours.at(-1);
  const since = latest - days * 24;
  const hours = record.hours.filter(hour => hour > since);
  const taken = new Set(hours);
  return {
    market: '亞服 PvP 部落 113 號拍賣場', updatedAt: record.updatedAt, updatedAtTaipei: taipeiText(record.updatedAt),
    days, windowFrom: hourText(hours[0]), windowTo: hourText(latest), windowSnapshots: hours.length,
    ...(record.hourlyFrom > since + 1
      ? { coverageNote: `逐小時紀錄從 ${hourText(record.hourlyFrom)} 起，更早的時段不列入統計。` } : {}),
    liveUpdatedAt: view?.updatedAt ?? null, ...(view?.sources ? { liveSources: view.header.sources } : {}),
    ...catalogWarning(catalog),
    items: entries.map(({ query }) => {
      const item = resolveItem(catalog, query);
      if (item.error) return item;
      const series = record.items[item.id]?.[1] || [];
      const prices = hours.map(hour => priceAt(series, hour)).filter(value => Number.isFinite(value) && value > 0)
        .sort((a, b) => a - b);
      const stat = share => prices.length ? price(quantile(prices, share)) : null;
      return {
        ...item, snapshots: prices.length, min: stat(0), q1: stat(0.25), median: stat(0.5), q3: stat(0.75), max: stat(1),
        // Only real snapshots: older points are daily lows, or restate the price at hourlyFrom.
        recentChanges: series.filter(([hour]) => taken.has(hour)).slice(-12).map(([hour, value]) => ({
          time: hourText(hour), priceCopper: value ?? null, priceText: value === null ? '沒貨' : moneyText(value),
        })),
        ...(view ? liveFields(view.pick(item.id)) : {}),
        ...(prices.length ? {} : { note: '這段期間沒有這項物品的價格紀錄。' }),
      };
    }),
  };
}

// Percentages are compared in integers, so 30 % and 20 % boundaries are exact.
function buyStatus(ladder, trigger, planned, unitCost) {
  if (!ladder.length) return 'out_of_stock';
  const lowest = ladder[0][0];
  if (trigger !== null) {
    if (lowest <= trigger) return units(ladder, trigger) <= 3 ? 'buy_now' : 'at_trigger_plenty';
    if (lowest * 10 <= trigger * 13) return 'near_trigger';
  }
  return planned !== null && unitCost * 10 > planned * 12 ? 'above_planned' : 'ok_to_buy';
}

const statusTexts = {
  buy_now: '達觸發價，且該價位以下最多 3 件，現在買',
  at_trigger_plenty: '達觸發價，貨還多',
  near_trigger: '高於觸發價 30% 內',
  above_planned: '比路線估價貴超過 20%',
  ok_to_buy: '可以買',
  out_of_stock: '目前沒貨',
};

async function checkBuyList(ctx, args) {
  if (args.listName !== undefined && args.listName !== null && typeof args.listName !== 'string') {
    throw new ToolError('listName 必須是文字。');
  }
  // These characters separate lists and fields in Auctionator's import format.
  const listName = (args.listName ?? '').replace(/[\^;"\r\n]+/gu, ' ').trim().slice(0, 60) || 'MCP採買清單';
  const entries = entriesOf(args.items, 50).map(entry => ({ ...entry,
    trigger: priceOf(entry, 'buyBelow', entry.label), planned: priceOf(entry, 'planned', entry.label) }));
  const view = await requireView(ctx);
  const catalog = await loadCatalog(ctx, entries);
  const evidence = await evidenceFor(ctx, view);
  const rows = entries.map(({ query, quantity, trigger, planned, note }) => {
    const item = resolveItem(catalog, query);
    const extra = typeof note === 'string' && note ? { note: note.slice(0, 200) } : {};
    if (item.error) return { ...item, ...extra };
    const picked = view.pick(item.id);
    const { ladder } = picked;
    const fill = quantity ? fillOf(ladder, quantity) : null;
    const lowest = ladder[0]?.[0] ?? null;
    const status = buyStatus(ladder, trigger, planned, fill?.avgCopper ?? lowest);
    const aboveTrigger = trigger !== null && status !== 'near_trigger' && lowest > trigger
      ? { aboveTriggerPercent: Math.round((lowest / trigger - 1) * 100) } : {};
    return { ...item, ...evidence(item.id, quantity), status, statusText: statusTexts[status], ...aboveTrigger, quantity, ...quoteOf(picked),
      ...(trigger === null ? {} : { buyBelowCopper: trigger, buyBelowText: moneyText(trigger),
        unitsAtOrBelowTrigger: units(ladder, trigger) }),
      ...(planned === null ? {} : { plannedCopper: planned, plannedText: moneyText(planned) }),
      ...(fill ? { buyFill: fill } : {}), ...sourceFields(picked), ...extra };
  });
  const found = rows.filter(row => row.status);
  const actionable = found.filter(row => row.status !== 'out_of_stock' && row.status !== 'above_planned');
  const unnamed = found.filter(row => !row.name).map(row => row.id);
  return { ...view.header, listName, ...catalogWarning(catalog), items: rows,
    ...(unnamed.length ? { importSkippedIds: unnamed } : {}),
    auctionatorImport: shoppingText(listName, found),
    auctionatorImportActionable: shoppingText(listName, actionable) };
}

async function checkPriceAlerts(ctx, { items, includeNonMatches = false, snapshotHour = 'current' }) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
    throw new ToolError('items 必須有 1 到 50 筆物品。');
  }
  if (typeof includeNonMatches !== 'boolean') throw new ToolError('includeNonMatches 必須是布林值。');
  if (snapshotHour !== 'current' && snapshotHour !== 'previous') {
    throw new ToolError('snapshotHour 必須是 current 或 previous。');
  }
  const entries = items.map((entry, index) => {
    const itemId = numberOf(entry?.itemId, `items[${index}].itemId`, { integer: true, min: 1 });
    const limit = numberOf(entry?.maxUnitPriceCopper, `items[${index}].maxUnitPriceCopper`, { integer: true, min: 1 });
    if (itemId === null || limit === null) throw new ToolError(`items[${index}] 必須有 itemId 和 maxUnitPriceCopper。`);
    return { itemId, limit };
  });

  const view = await priceView(ctx);
  if (!view) return { status: 'unavailable' };
  const updatedAtTaipei = taipeiText(view.updatedAt);
  // Owner only: every source's time, so a reply can say which one the prices came from.
  const sourcesTaipei = view.sources
    ? { sourcesTaipei: Object.fromEntries(view.sources.map(source => [source.kind, taipeiText(source.at)])) } : {};
  const hour = 3_600_000;
  const target = (Math.floor(ctx.now() / hour) - (snapshotHour === 'previous' ? 1 : 0)) * hour;
  if (Date.parse(view.updatedAt) < target) return { status: 'stale', updatedAtTaipei, ...sourcesTaipei };

  const alerts = [];
  const nonMatches = [];
  const unreadableItemIds = [];
  for (const { itemId, limit } of entries) {
    const picked = view.pick(itemId);
    if (picked.unreadable) {
      unreadableItemIds.push(itemId);
      continue;
    }
    const { ladder } = picked;
    const lowest = ladder[0]?.[0];
    const from = picked.source ? { source: picked.source, ...(picked.depthUnknown ? { depthUnknown: true } : {}) } : {};
    if (lowest !== undefined && lowest <= limit) {
      alerts.push({ itemId, minPriceText: alertPriceText(lowest), maxUnitPriceText: alertPriceText(limit),
        unitsAtOrBelowTrigger: units(ladder, limit),
        tiers: ladder.slice(0, 3).map(([price, quantity]) => [alertPriceText(price), quantity]), ...from });
    } else if (includeNonMatches) {
      nonMatches.push({ itemId, minPriceText: lowest === undefined ? null : alertPriceText(lowest), ...from });
    }
  }
  return { status: alerts.length ? 'match' : 'no_match', updatedAtTaipei, ...sourcesTaipei,
    ...(alerts.length ? { alerts } : {}), ...(includeNonMatches ? { nonMatches } : {}),
    ...(unreadableItemIds.length ? { unreadableItemIds } : {}) };
}

const armoryErrors = {
  400: '角色名稱格式不正確，請用「名字-姓氏」，例如 測試-角色。',
  404: '找不到這個角色，或該角色沒有公開資料。',
  429: '角色查詢太頻繁，請約一分鐘後再試。',
  503: 'Battle.net 角色資料暫時無法取得，請稍後再試。',
};

async function getCharacterProfessions(ctx, args) {
  const { slug, includeRecipes = false } = args;
  if (typeof slug !== 'string' || !slug.trim() || slug.length > 100 || !slug.isWellFormed()) {
    throw new ToolError(armoryErrors[400]);
  }
  if (typeof includeRecipes !== 'boolean') throw new ToolError('includeRecipes 必須是 true 或 false。');
  const address = ctx.request.headers.get('CF-Connecting-IP');
  const request = new Request(`${guildDataOrigin}/characters/${encodeURIComponent(slug)}.json`,
    { headers: address ? { 'CF-Connecting-IP': address } : {} });
  const response = await armoryResponse(request, ctx.env, { kind: 'characters', value: slug }, {});
  if (!response.ok) throw new ToolError(armoryErrors[response.status] || armoryErrors[503]);
  const { name, slug: key, level, className, guild, fetchedAt, profileUpdatedAt, professions, missing } = await response.json();
  // A failed section reads as an empty list; do not report it as "no professions".
  if (missing.includes('professions')) throw new ToolError('Battle.net 暫時沒有回傳這個角色的專業資料，請稍後再試。');
  return { name, slug: key, level, className, guild, fetchedAt, fetchedAtTaipei: taipeiText(fetchedAt),
    ...(ctx.owner ? levelFields(await readOwnerOnce(ctx), key, level, profileUpdatedAt) : {}),
    professions: professions.map(({ id, name: title, skill, maxSkill, recipes }) => ({
      id, name: title, skill, maxSkill, recipeCount: recipes.length,
      ...(includeRecipes ? { recipes: recipes.map(([recipeId, recipeName]) => ({ id: recipeId, name: recipeName })) } : {}),
    })) };
}

// ---- Owner tools: the saves owner_sync.py uploaded

function ownCharacter(owner, slug) {
  return owner?.syndicator?.characters.find(person => typeof person.slug === 'string'
    && characterSlug(person.slug) === slug) ?? null;
}

// Levels never go down, so the higher of the two is the newer; both times are reported.
function levelFields(owner, slug, level, apiAt) {
  const local = ownCharacter(owner, slug);
  if (!local) return {};
  const savedAt = owner.syndicator.at;
  const saved = Number.isInteger(local.level) ? local.level : null;
  const fromSave = saved !== null && !(saved <= level);
  return { level: fromSave ? saved : level, levelSource: fromSave ? 'syndicator' : 'api',
    levelSources: {
      api: { level, updatedAt: apiAt ?? null, updatedAtTaipei: apiAt ? taipeiText(apiAt) : null },
      syndicator: { level: saved, savedAt, savedAtTaipei: taipeiText(savedAt) },
    },
    professionsNote: 'Syndicator 不記專業點數，專業與配方只來自角色 API，登出後才更新。' };
}

const PARTS = ['equipped', 'bags', 'bank', 'mail'];
const PART_NAMES = { equipped: '身上', bags: '背包', bank: '銀行', mail: '信箱' };

function textArg(value, label, max) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new ToolError(`${label} 必須是 ${max} 字內的文字。`);
  return normalized(value);
}

async function requireOwnerSection(ctx, name, missing) {
  const section = (await readOwnerOnce(ctx))?.[name];
  if (!section) throw new ToolError(missing);
  return section;
}

async function getMyInventory(ctx, args) {
  const who = textArg(args.character, 'character', 50);
  const query = args.item;
  const wantedId = typeof query === 'number' ? numberOf(query, 'item', { integer: true, min: 1 }) : null;
  const wantedName = wantedId === null ? textArg(query, 'item', 100) : null;
  const parts = args.parts ?? PARTS;
  if (!Array.isArray(parts) || !parts.length || !parts.every(part => PARTS.includes(part))) {
    throw new ToolError(`parts 必須是 ${PARTS.join('、')} 其中幾項。`);
  }
  const data = await requireOwnerSection(ctx, 'syndicator',
    '還沒有上傳的 Syndicator 存檔。請在遊戲輸入 /reload，再到電腦執行 owner_sync.py。');
  const itemFilter = wantedId !== null || wantedName !== null;
  const matches = row => wantedId !== null ? row[0] === wantedId
    : wantedName === null || (typeof row[2] === 'string' && normalized(row[2]).includes(wantedName));
  const characters = data.characters.filter(person => typeof person.name === 'string'
    && (who === null || normalized(person.name).includes(who) || normalized(person.slug ?? '').includes(who)))
    .map(person => {
      const listed = {};
      for (const part of parts) {
        const rows = (Array.isArray(person[part]) ? person[part] : []).filter(row => Array.isArray(row) && matches(row));
        if (itemFilter && !rows.length) continue;
        listed[part] = { label: PART_NAMES[part], kinds: rows.length,
          units: rows.reduce((sum, row) => sum + (Number.isInteger(row[1]) ? row[1] : 1), 0),
          ...(itemFilter || who !== null ? { items: rows.map(([id, count, name, bonus]) => ({ id, name, count,
            ...(Array.isArray(bonus) && bonus.length ? { bonusIds: bonus } : {}) })) } : {}) };
      }
      return { name: person.name, slug: person.slug, className: classNames[person.classId] ?? person.className ?? null,
        level: person.level ?? null, money: person.money ?? null, moneyText: Number.isFinite(person.money) ? moneyText(person.money) : null,
        parts: listed };
    }).filter(person => !itemFilter || Object.keys(person.parts).length);
  return { source: 'Syndicator', savedAt: data.at, savedAtTaipei: taipeiText(data.at),
    note: '存檔時間是 /reload 或登出的那一刻；其他角色是它上次登入時的內容。背包、銀行、信箱只有 Syndicator 有，角色 API 沒有。'
      + (itemFilter || who !== null ? '' : '沒給 character 或 item 時只列件數，要看物品請加上其中一個。'),
    characters };
}

const RANDOM_NOTE = '隨機屬性裝備的官方 API 價階不分詞綴，這類只能看計算時的掛單（listings）。';

const shopArgs = {
  spec: { type: 'string', enum: ['prot', 'holy'] }, slot: { type: 'string' },
  maxCopper: { type: 'integer', minimum: 1 }, limit: { type: 'integer', minimum: 1, maximum: 100 },
  sort: { type: 'string', enum: ['gain', 'gold'] },
};

async function recommendations(ctx, args, mode) {
  if (args.spec != null && !['prot', 'holy'].includes(args.spec)) throw new ToolError('請指定 prot 或 holy。');
  if (args.since != null && !Number.isFinite(Date.parse(args.since))) throw new ToolError('since 需要 ISO 時間。');
  for (const key of ['maxCopper', 'limit']) {
    if (args[key] != null && (!Number.isSafeInteger(args[key]) || args[key] < 1 || (key === 'limit' && args[key] > 100)))
      throw new ToolError('請檢查數量或價格上限。');
  }
  ctx.purchase ??= loadShopping(ctx.env, ctx.now());
  const { view, owner } = await ctx.purchase;
  if (!owner?.shop) throw new ToolError('尚無 60 級私人評分索引，請同步最新角色存檔。');
  const result = view.build({ ...args, mode, limit: Infinity });
  if (mode === 'signals' && args.since) {
    const episodes = await ctx.env.SNAPSHOTS.get('buy-episodes', 'json');
    result.items = result.items.filter(o => {
      const e = episodes?.[o.bonus ? o.id + '/' + o.bonus : o.id];
      if (e && e.price === o.price) o.triggeredAt = e.at;
      return Date.parse(o.triggeredAt ?? o.at) > Date.parse(args.since);
    });
    result.total = result.items.length;
  }
  result.items = result.items.slice(0, args.limit ?? 40);
  delete result.cleared;
  return result;
}

async function getGearUpgrades(ctx, args) {
  if (args.mode === 'bis60') return recommendations(ctx, args, 'bis60');
  const gear = await requireOwnerSection(ctx, 'gear',
    '還沒有上傳的裝備分析。請在遊戲完整掃描並 /reload，再到電腦執行 owner_sync.py。');
  const names = Object.keys(gear.specs);
  if (args.spec !== undefined && args.spec !== null && !names.includes(args.spec)) {
    throw new ToolError(`spec 必須是 ${names.join('、')} 其中一個。`);
  }
  const selected = args.spec ? [args.spec] : names;
  const level = ownCharacter(await readOwnerOnce(ctx), gear.character)?.level;
  for (const name of selected) {
    const analyzed = gear.specs[name].level;
    if (Number.isInteger(level) && Number.isInteger(analyzed) && level > analyzed) {
      throw new ToolError(`Syndicator 存檔為 ${level} 級，${name} 裝備分析仍為 ${analyzed} 級。請用最新存檔執行 owner_sync.py 重算。`);
    }
  }
  const slot = textArg(args.slot, 'slot', 10);
  const [market, catalog, shopping] = await Promise.all([
    readMarket(ctx).catch(() => null),
    cachedJson(ctx, ctx.marketUrl, CATALOG_TTL, prepareCatalog).catch(() => null),
    shoppingData(ctx.env).catch(() => null),
  ]);
  const owner = await readOwnerOnce(ctx);
  const live = shopping && shoppingView(shopping, priceSources(market, owner, ctx.now()), owner, ctx.now());
  const specs = selected.map(name => {
    const plan = gear.specs[name];
    const listedAt = plan.listings?.at;
    const recheck = market && Date.parse(market.updatedAt) > Date.parse(listedAt);
    const now = offer => {
      const priceAt = offer.priceAt ?? listedAt;
      const random = offer.bonus?.length > 0;
      const catalogValue = catalog?.vendorPrices.get(offer.id);
      const vendorSell = random && offer.vendorSellCopper != null
        ? offer.vendorSellCopper : catalogValue ?? offer.vendorSellCopper;
      const priced = { ...offer, priceAt, ...gearCost(offer.priceCopper, vendorSell),
        ...(live ? { shopping: live.quote(offer.id, 1, offer.bonus?.[0] || 0) } : {}) };
      if (!recheck) return priced;
      if (random) return { ...priced, apiNow: null };
      const ladder = ladderOf(market, offer.id);
      const listed = ladder.length > 0;
      return { ...priced, apiNow: listed ? { minPriceCopper: ladder[0][0], minPriceText: moneyText(ladder[0][0]), units: units(ladder),
        ...gearCost(ladder[0][0], vendorSell) }
        : unreadable(market, offer.id) ? null : { listed: false } };
    };
    const slots = (Array.isArray(plan.slots) ? plan.slots : [])
      .filter(row => slot === null || normalized(String(row.slot)).includes(slot))
      .map(row => ({ ...row, now: (row.now || []).map(now), later: (row.later || []).map(now) }));
    return { spec: name, label: plan.label, unit: plan.unit, level: plan.level,
      weightsSource: plan.weightsSource ?? null,
      listings: { kind: plan.listings?.kind, label: plan.listings?.label, at: listedAt, atTaipei: taipeiOrNull(listedAt) },
      character: { kind: plan.characterData?.kind, label: plan.characterData?.label, at: plan.characterData?.at,
        atTaipei: taipeiOrNull(plan.characterData?.at) },
      ...(recheck ? { apiRecheck: { at: market.updatedAt, atTaipei: taipeiText(market.updatedAt),
        note: `官方 API 比計算用的掛單新，每項附 apiNow（目前官方最低價與件數，listed:false 表示已下架）。${RANDOM_NOTE}`
          + '要重新挑選，請在遊戲完整掃描並 /reload 後再執行 owner_sync.py。' } } : {}),
      slots };
  });
  return { character: gear.character, computedAt: gear.computedAt, computedAtTaipei: taipeiOrNull(gear.computedAt),
    note: '各專精的評分來源見 weightsSource。標為「特效已計」的分數已含在總分內，＊ 表示提示框文字未另行估分。gain 是比現有同部位最好的一件（戒指、飾品是較差的那件）多出的分數。套裝、附魔及滿級命中上限請在遊戲內核對。',
    specs };
}

async function getMyAhBrief(ctx, args) {
  const category = args.category ?? '全部';
  if (!categories.includes(category)) throw new ToolError('用途必須是 ' + categories.join('、'));
  const zone = textArg(args.zone, 'zone', 40) ?? '';
  const done = args.doneWrits ?? [];
  if (!Array.isArray(done) || done.length > 150 || !done.every(Number.isSafeInteger)) throw new ToolError('doneWrits 必須是令狀物品 ID 陣列。');
  const { brief, sources, owner } = await buildOwnerBrief(ctx, category, zone, done);
  const gameScan = addonScanBrief(owner, ctx.now());
  const watchCount = brief.watch.length;
  brief.watch = brief.watch.slice(0, category === '全部' ? 8 : 150);
  const live = await loadShopping(ctx.env, ctx.now()).catch(() => null);
  if (live?.data) {
    const { view } = live;
    for (const row of [...brief.watch, ...brief.buy]) {
      if (row.id) row.shopping = view.quote(row.id, row.quantity || 1, row.bonus?.[0] || 0);
    }
    if (owner?.shop && (category === '全部' || category === '裝備')) {
      brief.upgrades60 = view.build({ mode: 'bis60', limit: 12 }).items;
    }
  }
  return { ...brief, watchCount, sources, market: '台區 PvP 部落 113', ...(gameScan ? { gameScan } : {}) };
}

// The notifier runs inside the Publisher. It needs the full watchlist to tell when an alert clears.
export function notificationBrief(env, zone = '') {
  return buildOwnerBrief({ env, owner: true, fetch, now: Date.now, marketUrl: MARKET_URL, auctionsUrl: AUCTIONS_URL }, '全部', zone, []);
}

async function buildOwnerBrief(ctx, category, zone, done) {
  const [owner, view, record, catalog] = await Promise.all([
    readOwnerOnce(ctx), priceView(ctx),
    cachedJson(ctx, ctx.auctionsUrl, AUCTIONS_TTL, data => data).catch(() => null),
    cachedJson(ctx, ctx.marketUrl, CATALOG_TTL, prepareCatalog).catch(() => null),
  ]);
  const character = ownerCharacter(owner);
  if (!character) throw new ToolError('主角色尚未同步，請執行 owner_sync.py。');
  const pick = id => {
    const quote = view?.pick(id);
    return { ...quote, ladder: quote?.ladder || [], at: view?.sources.find(s => s.kind === quote.source)?.at ?? null };
  };
  const brief = levelingBrief({ record, pick, owner, character, zone, category, done, privateView: true, now: ctx.now(),
    nameOf: id => catalog?.byId.get(id)?.name || String(id), vendorSellOf: id => catalog?.vendorPrices.get(id) });
  return { brief, character, owner, nameOf: id => catalog?.byId.get(id)?.name,
    sources: view?.header.sources ?? [], marketAt: view?.updatedAt ?? null };
}

const itemQuery = {
  anyOf: [{ type: 'string' }, { type: 'integer', minimum: 1 }],
  description: '物品的繁體中文名稱，或物品 ID。',
};
const quantity = { type: 'integer', minimum: 0, maximum: MAX_QUANTITY };
const annotations = { readOnlyHint: true, openWorldHint: true };
const OWNER_PRICES = '取得私人授權後，每項取三小時內最新的官方 API 或遊戲完整掃描資料，'
  + '每項附 source，sources 列出各來源時間。depthUnknown 表示只有最低價與總件數。';
const OWNER_LEVEL = '取得私人授權並查站主自己的角色時，等級取角色 API 與 Syndicator 存檔中較高的一個，levelSources 列出兩邊的等級與時間。';

const tools = new Map([
  ['get_item_prices', { ownerNote: OWNER_PRICES, run: getItemPrices, definition: {
    description: '查《魔獸世界：永恆》亞服 PvP 部落 113 號拍賣場的最新價階、七天低價、歷史最低與製造成本（shopping，單位銅），含在售件數、最低單價與前 8 個價位。'
      + '給 quantity 會試算由便宜往上買滿的總價與均價。價格是掛單的一口價，每小時更新。',
    inputSchema: { type: 'object', required: ['items'], properties: {
      feeCopper: { type: 'integer', minimum: 0, description: '已確認的整批代工費，銅' },
      items: { type: 'array', minItems: 1, maxItems: 50, description: '要查的物品，最多 50 筆。', items: { anyOf: [
        { type: 'string', description: '物品名稱或 ID。' },
        { type: 'integer', minimum: 1, description: '物品 ID。' },
        { type: 'object', required: ['query'], properties: {
          query: itemQuery, quantity: { ...quantity, description: '想買的件數，用來試算總價。' },
          bonus: { type: 'integer', minimum: 1, description: '選填，僅查指定隨機詞綴，結果見 shopping' },
        } },
      ] } },
    } },
  } }],
  ['get_item_trend', { ownerNote: OWNER_PRICES, run: getItemTrend, definition: {
    description: '查部落 113 號拍賣場每小時最低單價的走勢：最低、第一四分位、中位數、第三四分位、最高，'
      + '以及最近 12 筆變動（台灣時間）與即時前 3 個價階。逐小時紀錄約保留 7 天。',
    inputSchema: { type: 'object', required: ['items'], properties: {
      items: { type: 'array', minItems: 1, maxItems: 20, description: '要查的物品名稱或 ID，最多 20 筆。', items: itemQuery },
      days: { type: 'integer', minimum: 1, maximum: 30, default: 7, description: '往回統計幾天，預設 7。' },
    } },
  } }],
  ['check_buy_list', { ownerNote: OWNER_PRICES, run: checkBuyList, definition: {
    description: '把採買清單比對部落 113 號拍賣場的即時價階，判斷每項該不該買，並產生拍賣小幫手（Auctionator）匯入字串。'
      + 'status：buy_now 達觸發價且最多 3 件、at_trigger_plenty 達觸發價且貨多、near_trigger 高於觸發價 30% 內、'
      + 'above_planned 比路線估價貴超過 20%、ok_to_buy 可以買、out_of_stock 沒貨。'
      + 'auctionatorImport 是整份清單，auctionatorImportActionable 排除沒貨與太貴的。',
    inputSchema: { type: 'object', required: ['items'], properties: {
      listName: { type: 'string', default: 'MCP採買清單', description: '匯入後的購物清單名稱。' },
      items: { type: 'array', minItems: 1, maxItems: 50, description: '採買項目，最多 50 筆。', items: {
        type: 'object', required: ['query'], properties: {
          query: itemQuery,
          quantity: { ...quantity, description: '要買的件數。' },
          buyBelowCopper: { type: 'number', description: '觸發價（每件，銅）。與 buyBelowGold 同時給時以此為準。' },
          buyBelowGold: { type: 'number', description: '觸發價（每件，金）。' },
          plannedCopper: { type: 'number', description: '路線估價（每件，銅）。與 plannedGold 同時給時以此為準。' },
          plannedGold: { type: 'number', description: '路線估價（每件，金）。' },
          note: { type: 'string', description: '備註，原樣帶回。' },
        },
      } },
    } },
  } }],
  ['check_price_alerts', { ownerNote: OWNER_PRICES, run: checkPriceAlerts, compact: true, definition: {
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: '用一次查詢比對部落 113 號拍賣場的物品清單。單價小於或等於門檻時 status 為 match，'
      + 'alerts 回傳最低價、門檻、門檻內總件數和最低三檔 [單價, 件數]。其餘狀態為 no_match、stale、unavailable。',
    inputSchema: { type: 'object', required: ['items'], properties: {
      items: { type: 'array', minItems: 1, maxItems: 50, items: {
        type: 'object', required: ['itemId', 'maxUnitPriceCopper'], properties: {
          itemId: { type: 'integer', minimum: 1, description: '物品 ID。' },
          maxUnitPriceCopper: { type: 'integer', minimum: 1, description: '每件的到價門檻，單位為銅。' },
        },
      } },
      includeNonMatches: { type: 'boolean', default: false, description: '附上超價或缺貨物品的最低價，缺貨回 null。' },
      snapshotHour: { type: 'string', enum: ['current', 'previous'], default: 'current',
        description: '快照至少是本小時（current）或上一小時（previous）。' },
    } },
  } }],
  ['get_character_professions', { ownerNote: OWNER_LEVEL, run: getCharacterProfessions, definition: {
    description: '查《魔獸世界：永恆》台區角色的等級、職業、公會與各專業目前技能點數、上限和已學配方數。',
    inputSchema: { type: 'object', required: ['slug'], properties: {
      slug: { type: 'string', description: '角色的「名字-姓氏」，例如 測試-角色。' },
      includeRecipes: { type: 'boolean', default: false, description: '設為 true 才列出已學配方。' },
    } },
  } }],
]);

const ownerTools = new Map([
  ['get_my_inventory', { run: getMyInventory, definition: {
    description: '查站主所有角色的身上裝備、背包、銀行與信箱（Syndicator 存檔，站主 /reload 或登出後上傳）。'
      + '可依角色名或物品名稱、ID 篩選，回傳存檔時間。需要私人唯讀授權。',
    inputSchema: { type: 'object', properties: {
      character: { type: 'string', description: '角色名稱的一部分，例如名字或姓氏。' },
      item: { anyOf: [{ type: 'string' }, { type: 'integer', minimum: 1 }], description: '物品名稱的一部分，或物品 ID。' },
      parts: { type: 'array', items: { type: 'string', enum: PARTS }, description: '只看哪些位置，預設全部。' },
    } },
  } }],
  ['get_gear_upgrades', { run: getGearUpgrades, definition: {
    description: '滿級聖騎士請傳 mode=bis60，以插件 60 級評分比身上、背包、銀行、信箱，含 AH 低價與製造成本。預設舊版列每個部位列出現有最好的一件、現在能穿的升級與再升幾級能穿的升級，'
      + '附分數增加、一口價、商人回收價、使用淨成本、件數與屬性。官方 API 較新時逐項附目前官方價。需要私人唯讀授權。',
    inputSchema: { type: 'object', properties: {
      ...shopArgs, mode: { type: 'string', enum: ['bis60', 'legacy'] },
      spec: { type: 'string', description: '60 級用 prot（防護）、holy（神聖），練等用 ret（懲戒）、prot。省略時全部。' },
      slot: { type: 'string', description: '只看某部位，例如 頭部、雙手武器、手指。' },
    } },
  } }],
  ['get_my_ah_brief', { compact: true, run: getMyAhBrief, definition: {
    description: '主角色 AH 快訊。60 級坦補用星號查看缺件與指定上限，練等依已學、庫存、金額、星號、地區及七天低價算最多五筆採買與停買價。'
      + '裝備列核對到的 AH 一口價 buyoutCopper、商人回收價 vendorSellCopper 與使用淨成本 netCostCopper。'
      + '木箱算貢獻點，令狀算聲望。金額單位銅。',
    inputSchema: { type: 'object', properties: {
      category: { type: 'string', enum: categories, default: '全部' },
      zone: { type: 'string', description: '令狀交付地區，例如菲拉斯。' },
      doneWrits: { type: 'array', items: { type: 'integer' }, description: '今天已交的令狀物品 ID。' },
    } },
  } }],
  ['get_my_buy_advice', { compact: true, run: (ctx, args) => recommendations(ctx, args, 'advice'), definition: {
    description: '私人坦補 AH 全部升級及追蹤品，含較便宜次選、七天最低、歷史最低、代工成本、與實穿及最佳持有裝防禦差。單位銅。',
    inputSchema: { type: 'object', properties: shopArgs },
  } }],
  ['get_my_buy_signals', { compact: true, run: (ctx, args) => recommendations(ctx, args, 'signals'), definition: {
    description: '目前值得提醒的坦補升級或指定品。指定上限優先，否則七天 P25，至少有貨三天十二小時。since 篩選指定時間後觸發且仍在售的買點，未推播者依觀測時間，單位銅。',
    inputSchema: { type: 'object', properties: { ...shopArgs, since: { type: 'string' } } },
  } }],
]);

// New tools require an explicit grant for Muse and Grok. Discovery and execution use the same map.
const privateTools = new Map([...tools, ...ownerTools]);
const connectorNames = new Set([
  'get_item_prices', 'get_item_trend', 'check_buy_list', 'check_price_alerts', 'get_character_professions',
  'get_my_inventory', 'get_gear_upgrades', 'get_my_ah_brief', 'get_my_buy_advice', 'get_my_buy_signals',
]);
const connectorTools = new Map([...privateTools].filter(([name]) => connectorNames.has(name)));

function toolList(ctx) {
  return [...ctx.tools].map(([name, { definition, ownerNote }]) => ({ name, annotations, ...definition,
    ...(ctx.owner && ownerNote ? { description: definition.description + ownerNote } : {}) }));
}

// ---- JSON-RPC

const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

async function callTool(ctx, tool, args) {
  try {
    const payload = await tool.run(ctx, argumentsOf(args));
    return { content: [{ type: 'text', text: JSON.stringify(payload, null, tool.compact ? 0 : 2) }] };
  } catch (error) {
    const text = error instanceof ToolError ? error.message : '工具執行失敗，請稍後再試。';
    return { content: [{ type: 'text', text }], isError: true };
  }
}

// Returns null for messages that get no reply.
async function answer(ctx, message) {
  if (!isObject(message) || message.jsonrpc !== '2.0') return rpcError(null, -32600, 'Invalid Request');
  const { id, method, params = {} } = message;
  if (method === undefined && ('result' in message || 'error' in message)) return null;
  if (typeof method !== 'string') return rpcError(null, -32600, 'Invalid Request');
  if (id === undefined || method === 'notifications/initialized') return null;
  if (typeof id !== 'string' && !Number.isFinite(id)) return rpcError(null, -32600, 'Invalid Request');
  if (!isObject(params)) return rpcError(id, -32602, 'Invalid params');
  const reply = result => ({ jsonrpc: '2.0', id, result });
  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: PROTOCOLS.includes(params.protocolVersion) ? params.protocolVersion : DEFAULT_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'dawnblade-wow-forever', title: '黎明之劍', version: '1.0.0' },
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: toolList(ctx) });
    case 'tools/call': {
      const tool = ctx.tools.get(params.name);
      return tool ? reply(await callTool(ctx, tool, params.arguments)) : rpcError(id, -32602, 'Unknown tool');
    }
    default:
      return rpcError(id, -32601, 'Method not found');
  }
}

export async function mcpResponse(request, env, options = {}) {
  if (request.method === 'OPTIONS' || request.method === 'DELETE') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...headers, Allow: ALLOW } });

  const json = (body, status = 200) => Response.json(body, { status, headers });
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return json(rpcError(null, -32600, 'Request too large'), 413);
    body = JSON.parse(text);
  } catch {
    return json(rpcError(null, -32700, 'Parse error'), 400);
  }

  const connector = options.access === 'muse' || options.access === 'grok';
  const owner = options.access === 'owner';
  const ctx = { request, env, tools: connector ? connectorTools : owner ? privateTools : tools,
    owner: owner || connector, fetch: options.fetch ?? fetch, now: options.now ?? Date.now,
    marketUrl: options.marketUrl ?? MARKET_URL, auctionsUrl: options.auctionsUrl ?? AUCTIONS_URL };
  if (!Array.isArray(body)) {
    const reply = await answer(ctx, body);
    if (!reply) return new Response(null, { status: 202, headers });
    return json(reply, reply.error?.code === -32600 ? 400 : 200);
  }
  if (!body.length || body.length > MAX_BATCH) {
    return json(rpcError(null, -32600, `Batch must hold 1 to ${MAX_BATCH} messages`), 400);
  }
  const replies = [];
  // In turn, so later calls reuse what earlier ones cached.
  for (const message of body) {
    const reply = await answer(ctx, message);
    if (reply) replies.push(reply);
  }
  return replies.length ? json(replies) : new Response(null, { status: 202, headers });
}
