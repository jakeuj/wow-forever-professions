import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { formatTaipei, guildDataOrigin } from '../../../../guild/data-source.mjs';
import { money } from '../../../../market/quotes.mjs';
import { auctionDataUrl, loadRiserHours, rankRisers } from '../../../../market/risers.mjs';

async function fetchText(url, { allowMissing = false } = {}) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (allowMissing && response.status === 404) return '';
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
  return response.text();
}

async function main() {
  const { values } = parseArgs({ options: {
    'data-dir': { type: 'string' }, top: { type: 'string', default: '12' }, json: { type: 'boolean' },
  } });
  const top = Number(values.top);
  if (!Number.isSafeInteger(top) || top < 1) throw new Error('--top 請填正整數。');
  const read = (path, allowMissing = false) => values['data-dir']
    ? readFile(resolve(values['data-dir'], path), 'utf8').catch(error => {
      if (allowMissing && error.code === 'ENOENT') return '';
      throw error;
    })
    : fetchText(auctionDataUrl + path, { allowMissing });
  const [record, catalog, depth] = await Promise.all([
    read('auctions.json').then(JSON.parse),
    readFile(new URL('../../../../market/data.json', import.meta.url), 'utf8').then(JSON.parse),
    values['data-dir'] ? null : fetchText(`${guildDataOrigin}/market-depth.json`).then(JSON.parse).catch(() => null),
  ]);
  const id = catalog.fields.indexOf('id');
  const name = catalog.fields.indexOf('name');
  const names = new Map(catalog.items.map(row => [row[id], row[name]]));
  const hours = await loadRiserHours(record, day => read(`hourly/${day}.jsonl`, true));
  const result = rankRisers(record, hours, names, depth);
  if (values.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  const stamp = iso => formatTaipei(iso, true);
  console.log(`台服 PvP 部落｜官方 ${stamp(result.updatedAt)}｜基準 ${stamp(result.baselineFrom)}～${stamp(result.baselineTo)}`);
  for (const [label, ready, rows] of [
    ['可堆疊物品（前 20 件均價）', result.stackReady, result.stackables],
    ['單件掛單（最低一口價）', result.singlesReady, result.singles],
    ['單輪急漲（對比上一輪前 20 件均價）', result.stackReady && result.previousAt, result.spikes],
  ]) {
    console.log(`\n${label}｜${ready ? `${rows.length} 項` : '官方快照不足'}`);
    for (const row of rows.slice(0, top)) {
      const atLow = row.lowestUnits == null ? '' : `，最低價 ${row.lowestUnits} 件`;
      console.log(`${row.name} [${row.id}] ${money(row.baseline)} → ${money(row.price)}（+${(row.gain * 100).toFixed(0)}%）｜在架 ${row.units} 件${atLow}`);
    }
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
