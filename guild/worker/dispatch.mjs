import { marketExpiry } from './snapshots.mjs';
import { ensureCollection, nextCollectAt } from './collect-clock.mjs';

// Starts auction-collect.yml (workflow_dispatch).
// GITHUB_DISPATCH_TOKEN is a fine-grained token for this repository with
// Actions: Read and write; a failed request throws, so it shows up as an error
// in the Worker's cron events.
export const AUCTION_DISPATCH_URL =
  'https://api.github.com/repos/jakeuj/wow-forever-professions/actions/workflows/auction-collect.yml/dispatches';

export async function dispatchAuctionCollect(env, fetcher = fetch, { forceRefresh = false } = {}) {
  if (!env.GITHUB_DISPATCH_TOKEN) throw new Error('GITHUB_DISPATCH_TOKEN is not set; auction-collect.yml was not started');
  const response = await fetcher(AUCTION_DISPATCH_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'dawnblade-guild-publish',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({ ref: 'main', ...(forceRefresh ? { inputs: { force_refresh: 'true' } } : {}) }),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 200);
    throw new Error(`auction-collect.yml dispatch failed: HTTP ${response.status} ${detail}`);
  }
}

// Cron fallback. The AuctionClock Durable Object normally starts each collection about a
// minute after the snapshot is due; this dispatches only when the ladder is missing or a new
// snapshot is 15 minutes overdue (Thursday maintenance, a lost alarm), and restarts the clock.
export const OVERDUE = 15 * 60_000;

export async function collectAuctionIfNeeded(controller, env, { fetcher = fetch, now = Date.now() } = {}) {
  const snapshot = await env.SNAPSHOTS.get('market-depth', 'json');
  const valid = marketExpiry(snapshot) > now;
  const updatedAt = snapshot?.updatedAt ?? null;
  const dueAt = valid ? nextCollectAt(updatedAt) : null;
  const details = { scheduledAt: new Date(controller.scheduledTime).toISOString(), updatedAt,
    dueAt: dueAt ? new Date(dueAt).toISOString() : null };
  if (valid && now - dueAt < OVERDUE) {
    console.info('Auction snapshot not overdue', details);
  } else {
    await dispatchAuctionCollect(env, fetcher, { forceRefresh: !valid });
    console.info('Auction collection dispatched', { ...details, forceRefresh: !valid });
  }
  await ensureCollection(env);
}
