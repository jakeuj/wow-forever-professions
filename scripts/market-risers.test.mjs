import assert from 'node:assert/strict';
import test from 'node:test';
import { loadRiserHours, rankRisers } from '../market/risers.mjs';

const last = Math.floor(Date.parse('2026-12-02T13:41+08:00') / 3600000);
const windows = [...Array(6)].map((_, index) => last - 5 + index);
const hours = [...windows.map(hour => hour - 24), ...windows];
const at = hour => new Date(hour * 3600000 + 41 * 60000).toISOString();

function fixture() {
  const record = {
    hours, updatedAt: at(last),
    items: {
      1: [100, [[hours[0], 1000], [windows[0], 5800]]],
      2: [60, [[hours[0], 1000], [last, 100000]]],
      3: [19, [[hours[0], 1000], [windows[0], 2000]]],
      4: [10, [[hours[0], 10000], [windows[0], 15000]]],
      5: [2, [[hours[0], 10000], [windows[0], 30000]]],
      6: [8, [[hours[0], 10000], [hours[2], null], [windows[0], 30000]]],
      7: [55, [[hours[0], 1000], [windows[0], 2500]]],
      8: [30, [[hours[0], 1000], [windows[0], 2500], [last, 1300]]],
    },
  };
  const snapshots = hours.map(hour => ({
    hour, at: at(hour),
    items: {
      1: [hour >= windows[0] ? 5800 : 1000, 100, hour >= windows[0] ? 6000 : 1000],
      2: [1000, 60, hour === last ? 100000 : 1000],
      3: [1000, 19, hour >= windows[0] ? 2000 : 1000],
      7: [1000, hour === hours[0] || hour === hours[1] ? 19 : 55, hour >= windows[0] ? 2500 : 1000],
      8: [1000, 30, hour === last ? 1300 : hour >= windows[0] ? 2500 : 1000],
    },
  }));
  return { record, snapshots };
}

test('rank durable rises by cheapest 20, distinguish a new spike, and screen thin or fading rows', () => {
  const { record, snapshots } = fixture();
  const depth = { updatedAt: record.updatedAt, source: 'official', depth: { 1: [[5800, 2]], 4: [[15000, 3]] } };
  const catalog = new Map([[1, '火囊']]);
  const result = rankRisers(record, snapshots, catalog, depth);
  assert.deepEqual(result.stackables.map(row => row.id), [1]);
  assert.deepEqual(result.singles.map(row => row.id), [4]);
  assert.deepEqual(result.spikes.map(row => row.id), [2]);
  assert.deepEqual(result.stackables[0], {
    id: 1, name: '火囊', baseline: 1000, recent: 6000, price: 6000,
    gain: 5, units: 100, lowest: 5800, lowestUnits: 2,
  });
  assert.equal(result.spikes[0].baseline, 1000);
  assert.equal(result.singles[0].lowestUnits, 3);
});

test('missing hours are excluded and earlier ladders do not supply latest quantities', () => {
  const { record, snapshots } = fixture();
  const depth = { updatedAt: at(last - 1), source: 'official', depth: { 1: [[5800, 2]] } };
  const oneMissing = snapshots.slice(1);
  assert.equal(rankRisers(record, oneMissing, new Map(), depth).stackables[0].lowestUnits, null);
  const noBaseline = rankRisers(record, snapshots.slice(2), new Map());
  assert.equal(noBaseline.stackReady, false);
  assert.equal(noBaseline.singlesReady, true);
  const noLatest = rankRisers(record, snapshots.slice(0, -1), new Map());
  assert.equal(noLatest.stackReady, false);
  assert.equal(noLatest.singlesReady, false);
  const skipped = { ...record, hours: hours.filter(hour => hour !== hours[0] && hour !== hours[1]) };
  assert.equal(rankRisers(skipped, snapshots, new Map()).singlesReady, false);
});

test('read only the required Taipei dates when both six-hour windows cross midnight', async () => {
  const hour = Math.floor(Date.parse('2026-12-02T01:41+08:00') / 3600000);
  const days = [];
  const snapshots = await loadRiserHours({ hours: [hour] }, day => {
    days.push(day);
    return '{"hour":1,"items":{}}\r\n';
  });
  assert.deepEqual(days, ['2026-11-30', '2026-12-01', '2026-12-02']);
  assert.equal(snapshots.length, 3);
});
