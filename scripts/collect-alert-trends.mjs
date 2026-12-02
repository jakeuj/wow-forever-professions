import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { summarizeAlertTrends } from '../market/alert-trends.mjs';

const { values } = parseArgs({ options: {
  data: { type: 'string', default: 'auction-data' },
  hour: { type: 'string' },
  publish: { type: 'boolean' },
} });
const record = JSON.parse(await readFile(join(values.data, 'auctions.json'), 'utf8'));
if (record.region !== 'tw' || record.ruleset !== 1 || record.house !== 113) throw new Error('預期台服 PvP 部落官方行情');
const hour = values.hour ? Number(values.hour) : record.hours.at(-1);
const endDay = new Date((hour + 8) * 3_600_000).toISOString().slice(0, 10);
const directory = join(values.data, 'hourly');
const days = (await readdir(directory)).filter(file => /^\d{4}-\d{2}-\d{2}\.jsonl$/u.test(file) && file.slice(0, 10) <= endDay)
  .sort().slice(-22);
const snapshots = [];
for (const day of days) {
  const data = await readFile(join(directory, day), 'utf8');
  snapshots.push(...data.trim().split('\n').filter(Boolean).map(line => JSON.parse(line)));
}
const trends = summarizeAlertTrends(record, snapshots, hour);

if (values.publish) {
  const { DAWNBLADE_PUBLISH_URL: url, DAWNBLADE_PUBLISH_TOKEN: token } = process.env;
  if (!url || !token) throw new Error('缺少個人 AH 行情發布設定');
  const age = Date.now() - Date.parse(trends.updatedAt);
  if (age < 0 || age >= 3 * 3_600_000 - 60_000) throw new Error('官方快照已超過發布時限');
  const catalog = JSON.parse(await readFile(new URL('../market/data.json', import.meta.url), 'utf8'));
  const indexes = ['id', 'class', 'quality', 'level'].map(field => catalog.fields.indexOf(field));
  const candidates = [];
  for (const item of catalog.items) {
    const [id, category, quality, level] = indexes.map(index => item[index]);
    const [units, series] = record.items[id] ?? [];
    const lowest = series?.at(-1)?.[1];
    if (!(lowest > 0 && lowest < 50_000) || !units || !trends.items[id]) continue;
    if (category !== 2 && category !== 4 && (units < 10 || lowest > 500)) continue;
    const potential = category === 2 || category === 4 ? (level ?? 1) * (quality + 1) : 3;
    candidates.push({ id, value: potential / lowest });
  }
  candidates.sort((a, b) => b.value - a.value || a.id - b.id);
  const chosen = candidates.slice(0, 12);
  const remainder = candidates.slice(12);
  if (remainder.length) {
    const start = (hour * 12) % remainder.length;
    for (let index = 0; index < Math.min(12, remainder.length); index++) {
      chosen.push(remainder[(start + index) % remainder.length]);
    }
  }
  try {
    trends.vendorPrices = JSON.parse(execFileSync('python3', [fileURLToPath(new URL('./alert-vendors.py', import.meta.url))], {
      input: JSON.stringify(chosen.map(row => row.id)), encoding: 'utf8', timeout: 35_000, stdio: ['pipe', 'pipe', 'ignore'],
    }));
  } catch {
    console.warn('NPC 收購價本輪無法核實，其他 AH 建議仍繼續。');
  }
  const response = await fetch(new URL('/market-alert-trends.json', url), {
    method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(trends), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error('AH 行情判讀發布失敗，HTTP ' + response.status);
  console.log('已發布同行情快照 ' + trends.updatedAt);
} else {
  console.log(JSON.stringify(trends));
}
