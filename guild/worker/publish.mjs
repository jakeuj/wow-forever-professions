import { SNAPSHOT_KEYS, MARKET_LIFETIME, marketExpiry, readSnapshot, snapshotExpiry } from './snapshots.mjs';
import { collectAuctionIfNeeded } from './dispatch.mjs';
import { ownerSnapshotResponse, sameSecret } from './owner.mjs';
import { dispatchDiscord } from './discord.mjs';
export { DiscordAlerts } from './discord.mjs';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
function authenticated(request, token) {
  return !!token && sameSecret(request.headers.get('Authorization'), 'Bearer ' + token);
}

export default {
  async scheduled(controller, env) {
    if (controller.cron === '0 2 * * *') {
      await dispatchDiscord(env, 'daily');
      return;
    }
    const jobs = [collectAuctionIfNeeded(controller, env), dispatchDiscord(env, 'check')];
    // During the same Taipei morning hour, recover a missed trigger or a definitive Discord rejection.
    if (new Date(controller.scheduledTime).getUTCHours() === 2) jobs.push(dispatchDiscord(env, 'daily'));
    await Promise.all(jobs);
  },

  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/discord-alerts/')) {
      const token = request.headers.get('Authorization')?.match(/^Bearer (.+)$/u)?.[1];
      if (!sameSecret(token, env.OWNER_PUSH_TOKEN)) return new Response(null, { status: 401, headers });
      const action = path.slice('/discord-alerts/'.length);
      if (!['status', 'test', 'confirm-test', 'check', 'daily', 'daily-preview'].includes(action)) return new Response(null, { status: 404, headers });
      if (request.method !== (['status', 'daily-preview'].includes(action) ? 'GET' : 'POST')) return new Response(null, { status: 405, headers });
      return dispatchDiscord(env, action);
    }
    // The owner's own saves have their own token (OWNER_PUSH_TOKEN), kept on their computer.
    if (path === '/owner-snapshot.json') {
      const result = await ownerSnapshotResponse(request, env, headers);
      if (result.ok && request.method === 'PUT') ctx?.waitUntil(dispatchDiscord(env, 'check'));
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
        await env.SNAPSHOTS.put('market-alert-trends', JSON.stringify(snapshot),
          { expiration: Math.floor((stamp + MARKET_LIFETIME) / 1000) });
        ctx?.waitUntil(dispatchDiscord(env, 'check'));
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
        ctx?.waitUntil(dispatchDiscord(env, 'check'));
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
