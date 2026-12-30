import { SNAPSHOT_KEYS, MARKET_LIFETIME, marketExpiry, readSnapshot, snapshotExpiry } from './snapshots.mjs';
import { collectAuctionIfNeeded } from './dispatch.mjs';
import { ownerSnapshotResponse, sameSecret } from './owner.mjs';
import { READ_ONLY_ACTIONS, dispatchDiscord } from './discord.mjs';
import { collectionStatus, scheduleCollection } from './collect-clock.mjs';
export { DiscordAlerts } from './discord.mjs';
export { AuctionClock } from './collect-clock.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
function authenticated(request, token) {
  return !!token && sameSecret(request.headers.get('Authorization'), 'Bearer ' + token);
}

const count = value => Number.isSafeInteger(value) && value >= 0;

// Craft rows from collect-alert-trends.mjs; anything else is dropped, the trends kept.
function validCrafts(crafts) {
  return crafts === undefined || (crafts && Array.isArray(crafts.rows) && crafts.rows.length <= 400
    && crafts.rows.every(row => row && Number.isSafeInteger(row.recipe) && Number.isSafeInteger(row.product)
      && typeof row.name === 'string' && row.name.length <= 100 && typeof row.profession === 'string'
      && [row.output, row.cost, row.low, row.units, row.profit].every(count)
      && [row.low7, row.high7].every(value => value === null || count(value))
      && (row.belowCost === null || (row.belowCost >= 0 && row.belowCost <= 1))));
}

function refreshBuy(env, options) {
  if (env.DISCORD_BUY_SIGNALS === true) return dispatchDiscord(env, 'buy-check', options);
}

function refreshDiscord(env, options) {
  if (env.DISCORD_HOURLY_ONLY === true) return dispatchDiscord(env, 'hourly', options);
  return Promise.all([dispatchDiscord(env, 'check'), dispatchDiscord(env, 'hourly', options)]);
}

export default {
  async scheduled(controller, env) {
    await Promise.all([collectAuctionIfNeeded(controller, env), refreshDiscord(env), refreshBuy(env)]);
  },

  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/discord-alerts/')) {
      const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/u)?.[1];
      const action = path.slice('/discord-alerts/'.length);
      if (!sameSecret(token, env.OWNER_PUSH_TOKEN)
        && !(['buy-preview', 'buy-status'].includes(action) && sameSecret(token, env.WINDOWS_SYNC_TOKEN)))
        return new Response(null, { status: 401, headers });
      if (!['buy-preview', 'buy-status', 'status', 'test', 'confirm-test', 'check', 'hourly', 'hourly-preview', 'daily', 'daily-preview'].includes(action)) {
        return new Response(null, { status: 404, headers });
      }
      if (request.method !== (READ_ONLY_ACTIONS.includes(action) ? 'GET' : 'POST')) return new Response(null, { status: 405, headers });
      const response = await dispatchDiscord(env, action, { force: action === 'hourly' });
      if (action !== 'status' || !response.ok) return response;
      return Response.json({ ...await response.json(), collection: await collectionStatus(env) }, { headers });
    }
    // The owner's own saves have their own token (OWNER_PUSH_TOKEN), kept on their computer.
    if (path === '/owner-snapshot.json') {
      const result = await ownerSnapshotResponse(request, env, headers);
      if (result.ok && request.method === 'PUT') {
        const { addonScanAt } = await result.clone().json();
        ctx?.waitUntil(refreshDiscord(env, { expectScan: Date.parse(addonScanAt) }));
        if (env.DISCORD_BUY_SIGNALS) {
          const { pushedAt } = await result.clone().json();
          ctx?.waitUntil(refreshBuy(env, { expectScan: Date.parse(pushedAt) }));
        }
      }
      return result;
    }
    if (!authenticated(request, env.PUBLISH_TOKEN)) return new Response(null, { status: 401, headers });
    if (path === '/battle-net-token.json') {
      if (request.method !== 'PUT') return new Response(null, { status: 405, headers });
      const { accessToken } = await request.json().catch(() => ({})) || {};
      if (typeof accessToken !== 'string' || !/^[A-Za-z0-9._~+\/-]{10,2048}={0,2}$/u.test(accessToken)) {
        return new Response(null, { status: 400, headers });
      }
      await env.SNAPSHOTS.put('battle-net-token', accessToken, { expirationTtl: 3 * 3600 });
      return new Response(null, { status: 204, headers });
    }
    if (path === '/character-exclusions.json') {
      if (request.method !== 'PUT') return new Response(null, { status: 405, headers });
      const ids = await request.json().catch(() => null);
      if (!Array.isArray(ids) || !ids.every(id => Number.isSafeInteger(id) && id > 0)) {
        return new Response(null, { status: 400, headers });
      }
      await env.SNAPSHOTS.put('character-exclusions', JSON.stringify(ids));
      return new Response(null, { status: 204, headers });
    }
    if (path === '/market-shopping.json') {
      if (request.method !== 'PUT') return new Response(null, { status: 405, headers });
      const data = await request.json().catch(() => null);
      const stamp = Date.parse(data?.updatedAt);
      const now = Date.now();
      if (data?.schema !== 1 || data.region !== 'tw' || data.house !== 113 || data.ruleset !== 1
        || !(stamp <= now + 60_000 && stamp > now - MARKET_LIFETIME)
        || ![data.stats, data.variants, data.products, data.npc].every(x => x && typeof x === 'object' && !Array.isArray(x))
        || !Object.keys(data.stats).length) return new Response(null, { status: 400, headers });
      const prev = await env.SNAPSHOTS.getWithMetadata('market-shopping');
      if (!(prev.metadata?.stamp > stamp)) {
        await env.SNAPSHOTS.put('market-shopping', JSON.stringify(data), { metadata: { stamp } });
        if (env.DISCORD_BUY_SIGNALS) ctx?.waitUntil(refreshBuy(env, { expect: data.updatedAt }));
      }
      return new Response(null, { status: 204, headers });
    }
    if (path === '/market-alert-trends.json') {
      if (request.method !== 'PUT') return new Response(null, { status: 405, headers });
      const snapshot = await request.json().catch(() => null);
      const stamp = Date.parse(snapshot?.updatedAt);
      const now = Date.now();
      if (snapshot?.schema !== 1 || snapshot.region !== 'tw' || snapshot.ruleset !== 1 || snapshot.house !== 113
        || !snapshot.items || Array.isArray(snapshot.items) || typeof snapshot.items !== 'object'
        || Object.keys(snapshot.items).length > 20_000 || !(stamp <= now && stamp + MARKET_LIFETIME >= now + 60_000)) {
        return new Response(null, { status: 400, headers });
      }
      const previous = await env.SNAPSHOTS.get('market-alert-trends', 'json');
      if (!(Date.parse(previous?.updatedAt) >= stamp)) {
        if (!validCrafts(snapshot.crafts)) delete snapshot.crafts;
        await env.SNAPSHOTS.put('market-alert-trends', JSON.stringify(snapshot),
          { expiration: Math.floor((stamp + MARKET_LIFETIME) / 1000) });
        ctx?.waitUntil(refreshDiscord(env, { expect: snapshot.updatedAt }));
      }
      return new Response(null, { status: 204, headers });
    }
    const key = SNAPSHOT_KEYS.get(path);
    if (!key) return new Response(null, { status: 404, headers });
    if (request.method === 'GET') {
      const snapshot = await readSnapshot(env.SNAPSHOTS, key);
      return snapshot ? Response.json(snapshot, { headers }) : new Response(null, { status: 404, headers });
    }
    if (request.method === 'DELETE' && key === 'artisans') {
      await env.SNAPSHOTS.delete(key);
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'PUT') return new Response(null, { status: 405, headers });

    let snapshot;
    try {
      snapshot = await request.json();
    } catch {
      return new Response(null, { status: 400, headers });
    }
    const now = Date.now();
    if (key === 'market-depth') {
      const expires = marketExpiry(snapshot);
      const stamp = Date.parse(snapshot?.updatedAt);
      if (!(expires >= now + 60_000) || stamp > now + 60_000) return new Response(null, { status: 400, headers });
      const previous = await env.SNAPSHOTS.get(key, 'json');
      if (!(marketExpiry(previous) > now && Date.parse(previous.updatedAt) >= stamp)) {
        await env.SNAPSHOTS.put(key, JSON.stringify(snapshot), { expiration: Math.floor(expires / 1000) });
        ctx?.waitUntil(Promise.all([refreshDiscord(env, { expect: snapshot.updatedAt }), scheduleCollection(env, snapshot.updatedAt)]));
      }
      return new Response(null, { status: 204, headers });
    }
    const expires = snapshotExpiry(snapshot);
    const rows = { artisans: snapshot?.artisans, overview: snapshot?.classes, recipes: snapshot?.recipes }[key];
    if (!(expires >= now + 60_000) || Date.parse(snapshot?.fetchedAt) > now + 60_000 || !Array.isArray(rows)) {
      return new Response(null, { status: 400, headers });
    }
    await env.SNAPSHOTS.put(key, JSON.stringify(snapshot), { expiration: Math.floor(expires / 1000) });
    return new Response(null, { status: 204, headers });
  },
};
