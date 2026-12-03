import { marketExpiry } from './snapshots.mjs';
import { dispatchAuctionCollect } from './dispatch.mjs';

// The official snapshot comes out once an hour, at the same minute all week; the minute
// moves after the Thursday maintenance. A new one can be read about 14 s after its
// Last-Modified, so the next collection is due an hour and 45 s after the last one.
const minute = 60_000;
export const SNAPSHOT_INTERVAL = 60 * minute;
export const READY_DELAY = 45_000;
// Past this much lateness the clock stops retrying; the cron fallback keeps trying.
export const GIVE_UP_AFTER = 3 * 60 * minute;

export function nextCollectAt(updatedAt) {
  return Date.parse(updatedAt) + SNAPSHOT_INTERVAL + READY_DELAY;
}

// Every 2 minutes for the first 10 tries (a late snapshot), then every 10 minutes (maintenance).
export function retryDelay(attempt) {
  return attempt < 10 ? 2 * minute : 10 * minute;
}

const iso = time => new Date(time).toISOString();

export class AuctionClock {
  constructor(ctx, env) {
    this.storage = ctx.storage;
    this.env = env;
    this.fetcher = (...args) => fetch(...args);
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/schedule') {
      const { updatedAt } = await request.json().catch(() => ({}));
      return Response.json(await this.schedule(updatedAt));
    }
    if (path === '/ensure') return Response.json(await this.ensure());
    if (path === '/status') return Response.json(await this.status());
    return new Response(null, { status: 404 });
  }

  async status() {
    const state = await this.storage.get('clock') ?? {};
    const alarm = await this.storage.getAlarm();
    return { ...state, alarm: alarm ? iso(alarm) : null };
  }

  // A newer snapshot reached KV: wait for the one after it.
  async schedule(updatedAt, now = Date.now()) {
    const stamp = Date.parse(updatedAt);
    const state = await this.storage.get('clock') ?? {};
    if (!Number.isFinite(stamp) || stamp > now + minute) return this.status();
    if (stamp > Date.parse(state.snapshotAt ?? 0) || !await this.storage.getAlarm()) {
      const expected = nextCollectAt(updatedAt);
      Object.assign(state, { snapshotAt: iso(stamp), expectedAt: iso(expected), attempt: 0, result: 'waiting' });
      await this.storage.put('clock', state);
      await this.storage.setAlarm(Math.max(expected, now + 1000));
    }
    return this.status();
  }

  // After a deploy, or if an alarm was lost: restart from the stored price ladder.
  async ensure(now = Date.now()) {
    if (await this.storage.getAlarm()) return this.status();
    const snapshot = await this.env.SNAPSHOTS.get('market-depth', 'json');
    if (!(marketExpiry(snapshot) > now)) return this.status();
    const state = await this.storage.get('clock') ?? {};
    if (state.result === 'gave_up' && Date.parse(state.snapshotAt) >= Date.parse(snapshot.updatedAt)) return this.status();
    return this.schedule(snapshot.updatedAt, now);
  }

  async alarm() {
    const now = Date.now();
    const state = await this.storage.get('clock') ?? {};
    const snapshot = await this.env.SNAPSHOTS.get('market-depth', 'json').catch(() => null);
    const valid = marketExpiry(snapshot) > now;
    if (valid && Date.parse(snapshot.updatedAt) > Date.parse(state.snapshotAt ?? 0)) {
      await this.schedule(snapshot.updatedAt, now); // The Publisher's own call did not get here.
      return;
    }
    const expected = Date.parse(state.expectedAt);
    if (!Number.isFinite(expected)) return;
    if (now - expected > GIVE_UP_AFTER) {
      state.result = 'gave_up';
      await this.storage.put('clock', state);
      return;
    }
    state.attempt = (state.attempt ?? 0) + 1;
    state.dispatchedAt = iso(now);
    try {
      await dispatchAuctionCollect(this.env, this.fetcher, { forceRefresh: !valid });
      state.result = 'dispatched';
    } catch (error) {
      state.result = 'dispatch_failed';
      console.error('Auction collection dispatch failed', String(error?.message ?? error));
    }
    await this.storage.put('clock', state);
    await this.storage.setAlarm(now + retryDelay(state.attempt - 1));
  }
}

function clock(env) {
  return env.AUCTION_CLOCK?.get(env.AUCTION_CLOCK.idFromName('official'));
}

export function scheduleCollection(env, updatedAt) {
  const stub = clock(env);
  if (!stub) return Promise.resolve(null);
  return stub.fetch('https://clock.internal/schedule', { method: 'POST', body: JSON.stringify({ updatedAt }) })
    .catch(error => console.error('Auction clock schedule failed', String(error?.message ?? error)));
}

export function ensureCollection(env) {
  const stub = clock(env);
  if (!stub) return Promise.resolve(null);
  return stub.fetch('https://clock.internal/ensure', { method: 'POST' })
    .catch(error => console.error('Auction clock ensure failed', String(error?.message ?? error)));
}

export async function collectionStatus(env) {
  const stub = clock(env);
  if (!stub) return null;
  return stub.fetch('https://clock.internal/status').then(response => response.json()).catch(() => null);
}
