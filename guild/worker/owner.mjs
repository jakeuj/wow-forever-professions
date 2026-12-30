// The owner's own game data, pushed from their computer by owner_sync.py.
// Only the Publisher (OWNER_PUSH_TOKEN) writes it. The Reader accepts independent
// read-only MCP credentials for the owner, Muse and Grok.
import { MARKET_LIFETIME, marketExpiry } from './snapshots.mjs';

export const OWNER_KEY = 'owner-snapshot';
export const OWNER_LIFETIME = 30 * 24 * 3600 * 1000;
export const OWNER_MAX_BYTES = 4 * 1024 * 1024;
// Each section comes from its own save file and carries that file's time.
export const OWNER_SECTIONS = ['scan', 'auctionator', 'syndicator', 'gear', 'favorites', 'professions', 'quests', 'shop'];

const encoder = new TextEncoder();

// Constant time for secrets of equal length; Node and Workers alike.
export function sameSecret(given, secret) {
  if (typeof given !== 'string' || typeof secret !== 'string' || !secret) return false;
  const a = encoder.encode(given);
  const b = encoder.encode(secret);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index];
  return diff === 0;
}

const bearer = request => request.headers.get('Authorization')?.match(/^Bearer (.+)$/u)?.[1] ?? null;

// 'owner', 'muse', 'grok', 'public', or 404. Any other Authorization on /mcp stays public, as before the owner
// route existed; a 401 there would also send MCP clients looking for OAuth.
export function mcpAccess(request, env, pathname) {
  if (pathname === '/mcp') {
    const token = bearer(request);
    if (sameSecret(token, env.OWNER_MCP_KEY)) return 'owner';
    if (sameSecret(token, env.MUSE_MCP_KEY)) return 'muse';
    if (sameSecret(token, env.GROK_MCP_KEY)) return 'grok';
    return 'public';
  }
  // Only the original owner connector supports a credential in the URL.
  const key = pathname.slice('/mcp/'.length);
  if (!key || key.includes('/')) return 404;
  try {
    return sameSecret(decodeURIComponent(key), env.OWNER_MCP_KEY) ? 'owner' : 404;
  } catch {
    return 404;
  }
}

const stamp = value => typeof value === 'string' ? Date.parse(value) : NaN;
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function validAddonSummary(summary, now) {
  if (!isObject(summary) || (summary.historyAt !== null && !(stamp(summary.historyAt) <= now + 60_000))) return false;
  return Object.entries({ deals: 'median', watch: 'limit', disenchant: 'profit' }).every(([kind, field]) =>
    Array.isArray(summary[kind]) && summary[kind].length <= 3 && summary[kind].every(row => isObject(row)
      && Number.isSafeInteger(row.id) && row.id > 0 && Number.isSafeInteger(row.count) && row.count > 0
      && [row.price, row[field]].every(number => Number.isFinite(number) && number > 0)
      && (kind !== 'disenchant' || typeof row.evidence === 'boolean')));
}

export function addonScanBrief(owner, now) {
  const scan = owner?.scan;
  const at = stamp(scan?.at);
  if (scan?.origin !== 'forever-ah' || at > now + 60_000 || !(at + MARKET_LIFETIME > now)
    || !validAddonSummary(scan.summary, now)) return null;
  return { at: scan.at, ...scan.summary };
}

function validSection(name, section, now) {
  if (section === null || section === undefined) return true;
  if (!isObject(section) || !(stamp(section.at) <= now + 60_000)) return false;
  if (name === 'shop') return typeof section.character === 'string' && isObject(section.specs)
    && ['prot', 'holy'].every(k => Array.isArray(section.specs[k]) && section.specs[k].length <= 12000
      && section.specs[k].every(r => isObject(r) && Number.isSafeInteger(r.id) && r.id > 0
        && Number.isSafeInteger(r.bonus) && r.bonus >= 0 && Number.isFinite(r.gain) && r.gain > 0
        && typeof r.name === 'string' && typeof r.slot === 'string'
        && [r.actual, r.best].every(a => !a || (Array.isArray(a) && a.length === 6 && a.every(Number.isFinite)))));
  if (name === 'professions') return typeof section.character === 'string' && isObject(section.skills)
    && Object.values(section.skills).every(skill => isObject(skill) && Number.isInteger(skill.skill) && Array.isArray(skill.known));
  if (name === 'quests') return typeof section.character === 'string' && Array.isArray(section.completed);
  if (name === 'favorites') return typeof section.character === 'string' && Array.isArray(section.items)
    && section.items.every(row => isObject(row) && Number.isSafeInteger(row.id) && row.id > 0);
  if (name === 'scan') return isObject(section.levels) && Array.isArray(section.unread)
    && (section.summary === undefined || (section.origin === 'forever-ah' && validAddonSummary(section.summary, now)));
  if (name === 'auctionator') return isObject(section.items) && (section.random === undefined || isObject(section.random));
  if (name === 'syndicator') return Array.isArray(section.characters) && section.characters.every(isObject);
  return isObject(section.specs);
}

export function validOwnerSnapshot(snapshot, now = Date.now()) {
  return isObject(snapshot) && snapshot.schema === 1 && stamp(snapshot.pushedAt) <= now + 60_000
    && OWNER_SECTIONS.every(name => validSection(name, snapshot[name], now));
}

function isOlderSection(name, old, fresh) {
  if (name === 'gear' && old.character && old.character === fresh.character) {
    // All specs use the same save and listings. gear.at is the later of the two,
    // so a fresh auction API response alone could otherwise roll back the character.
    const previous = Object.values(old.specs ?? {})[0];
    const incoming = Object.values(fresh.specs ?? {})[0];
    for (const source of ['characterData', 'listings']) {
      const before = stamp(previous?.[source]?.at);
      const after = stamp(incoming?.[source]?.at);
      if (!Number.isFinite(before) || !Number.isFinite(after)) break;
      if (before !== after) return before > after;
    }
  }
  return stamp(old.at) > stamp(fresh.at);
}

// Use the same targets for the private shopping list and the hourly price report.
// Only the main character's own gear counts. An alt may have a soulbound copy.
export function missingWatches(owner, config) {
  const character = owner?.shop?.character ?? owner?.gear?.character;
  const person = owner?.syndicator?.characters?.find(row => row.slug === character);
  if (!character || !Array.isArray(config) || person?.classId !== 2 || person.level !== 60
    || (!owner.shop?.specs?.holy && !owner.gear?.specs?.holy && owner.favorites?.source !== 'price-watch')) return null;
  const counts = new Map();
  for (const part of ['equipped', 'bags', 'bank', 'mail']) {
    for (const [id, count] of person[part] ?? []) counts.set(id, (counts.get(id) ?? 0) + count);
  }
  return config.flatMap(row => {
    if (row.applyTo && (!counts.has(row.applyTo)
      || person.enchants?.some(([id, effect]) => id === row.applyTo && effect === row.enchant))) return [];
    const need = (row.quantity ?? 1) - (counts.get(row.id) ?? 0);
    if (need <= 0) return [];
    return [row.quantity ? { ...row, quantity: need } : row];
  });
}

// A computer with older saves (or without the game) cannot wipe what another one sent.
export function mergeOwnerSnapshot(previous, next, priceWatch) {
  const merged = { schema: 1, pushedAt: next.pushedAt };
  const kept = {};
  for (const name of OWNER_SECTIONS) {
    const old = isObject(previous?.[name]) ? previous[name] : null;
    const fresh = isObject(next[name]) ? next[name] : null;
    const sameScanOlderSave = name === 'favorites' && old && fresh && old.at === fresh.at
      && stamp(old.savedAt) > stamp(fresh.savedAt);
    const sameScanPreferAddon = name === 'scan' && old?.origin === 'forever-ah'
      && fresh && fresh.origin !== 'forever-ah' && old.at === fresh.at;
    const keepOld = old && (!fresh || isOlderSection(name, old, fresh) || sameScanOlderSave || sameScanPreferAddon);
    merged[name] = keepOld ? old : fresh;
    kept[name] = merged[name] ? { at: merged[name].at, from: keepOld ? 'stored' : 'push' } : null;
  }
  const targets = missingWatches(merged, priceWatch);
  if (targets) {
    const at = merged.syndicator.at;
    merged.favorites = { character: merged.shop?.character ?? merged.gear.character, source: 'price-watch', at, savedAt: next.pushedAt,
      items: targets.map(({ id, name, purpose, maxCopper, quantity }) =>
        ({ id, name, purpose, maxCopper, need: quantity ?? 1, suffix: 0, petSpeciesID: 0 })) };
    kept.favorites = { at, from: 'price-watch' };
  }
  return { merged, kept };
}

export async function readOwner(env, now = Date.now()) {
  const snapshot = await env.SNAPSHOTS.get(OWNER_KEY, 'json');
  return isObject(snapshot) && snapshot.schema === 1 && stamp(snapshot.pushedAt) > now - OWNER_LIFETIME ? snapshot : null;
}

// Publisher route: GET, PUT and DELETE with OWNER_PUSH_TOKEN.
export async function ownerSnapshotResponse(request, env, headers) {
  if (!sameSecret(bearer(request), env.OWNER_PUSH_TOKEN)
    && !(request.method === 'PUT' && sameSecret(bearer(request), env.WINDOWS_SYNC_TOKEN))) return new Response(null, { status: 401, headers });
  if (request.method === 'GET') {
    const snapshot = await readOwner(env);
    return snapshot ? Response.json(snapshot, { headers }) : new Response(null, { status: 404, headers });
  }
  if (request.method === 'DELETE') {
    await env.SNAPSHOTS.delete(OWNER_KEY);
    return new Response(null, { status: 204, headers });
  }
  if (request.method !== 'PUT') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, PUT, DELETE' } });
  const text = await request.text();
  if (encoder.encode(text).length > OWNER_MAX_BYTES) return new Response(null, { status: 413, headers });
  let snapshot;
  try {
    snapshot = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400, headers });
  }
  const now = Date.now();
  if (!validOwnerSnapshot(snapshot, now)) return new Response(null, { status: 400, headers });
  const { merged, kept } = mergeOwnerSnapshot(await readOwner(env, now), snapshot, env.DISCORD_PRICE_WATCH);
  const encoded = JSON.stringify(merged);
  if (encoder.encode(encoded).length > OWNER_MAX_BYTES) return new Response(null, { status: 413, headers });
  await env.SNAPSHOTS.put(OWNER_KEY, encoded, { expirationTtl: OWNER_LIFETIME / 1000 });
  return Response.json({ sections: kept, pushedAt: merged.pushedAt,
    ...(merged.scan?.origin === 'forever-ah' && merged.scan.summary ? { addonScanAt: merged.scan.at } : {}) }, { headers });
}

// ---- Prices: the newest source that knows the item

export const SOURCE_LABELS = {
  api: '官方拍賣 API',
  scan: '無限副本手冊完整掃描',
  auctionator: '拍賣小幫手完整掃描',
};

const ladderRows = value => Array.isArray(value) ? value.filter(row => Array.isArray(row) && row.length === 2
  && row.every(number => Number.isFinite(number) && number > 0)) : null;

// Each source answers for an item with a ladder, or null when it cannot tell (the caller asks an
// older source). An item a complete scan did not see was not listed, so its ladder is empty.
function apiSource(market) {
  return { kind: 'api', at: market.updatedAt, pick: id => {
    if (!Object.hasOwn(market.depth, id)) return { ladder: [] };
    const ladder = ladderRows(market.depth[id]);
    return ladder ? { ladder } : null;
  } };
}

function scanSource(scan) {
  const unread = new Set(scan.unread.map(String));
  return { kind: 'scan', origin: scan.origin, at: scan.at,
    ...(scan.origin === 'forever-ah' ? { label: '永恆拍賣買點掃描' } : {}),
    pick: id => unread.has(String(id)) ? null
    : { ladder: ladderRows(scan.levels[id]) ?? [] } };
}

// Auctionator keeps only the lowest price and the units seen, not each price level.
function auctionatorSource(auctionator) {
  return { kind: 'auctionator', at: auctionator.at, mode: auctionator.mode, pick: id => {
    const row = auctionator.items[id];
    const [low, units] = Array.isArray(row) ? row : [];
    return Number.isFinite(low) && low > 0 && Number.isInteger(units) && units > 0
      ? { ladder: [[low, units]], depthUnknown: true } : { ladder: [] };
  } };
}

// Newest first. DungeonsForever reads its scan from the one Auctionator just made, so when the two
// are one visit (as in auctionator_prices.SAME_VISIT) its price levels go first and Auctionator
// only answers for the items it could not read. Sources older than the market lifetime are
// listed with their time but never used.
export const SAME_VISIT = 30 * 60 * 1000;

export function priceSources(market, owner, now) {
  const all = [];
  if (Number.isFinite(marketExpiry(market))) all.push(apiSource(market));
  if (isObject(owner?.scan)) all.push(scanSource(owner.scan));
  if (isObject(owner?.auctionator)) all.push(auctionatorSource(owner.auctionator));
  const [scan, auctionator] = ['scan', 'auctionator'].map(kind => all.find(source => source.kind === kind));
  for (const source of all) {
    const at = stamp(source.at);
    source.usable = at <= now + 60_000 && at + MARKET_LIFETIME > now;
    source.order = at;
  }
  if (scan && auctionator && Math.abs(stamp(scan.at) - stamp(auctionator.at)) <= SAME_VISIT) {
    if (scan.origin === 'forever-ah') {
      // A summary from this visit cannot replace complete levels. Keep the official
      // snapshot's real position if it is newer than the standalone observation.
      if (scan.usable) auctionator.order = Math.min(auctionator.order, scan.order - 1);
    } else {
      scan.order = Math.max(scan.order, auctionator.order) + 1;
    }
  }
  return all.sort((a, b) => b.order - a.order);
}

export function pickPrice(sources, id) {
  const usable = sources.filter(source => source.usable);
  for (const source of usable) {
    const found = source.pick(id);
    if (found) return { ...found, source: source.kind };
  }
  return { ladder: [], unreadable: true, source: usable[0]?.kind ?? null };
}

// Random-stat listings from Auctionator, per bonus id: [[bonus, lowest, units], ...].
export function randomRows(owner, id) {
  const rows = owner?.auctionator?.random?.[id];
  return Array.isArray(rows) ? rows.filter(row => Array.isArray(row) && row.length === 3 && row.every(Number.isFinite)) : [];
}
