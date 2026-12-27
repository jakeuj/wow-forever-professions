import { readFileSync } from 'node:fs';
import { priceSources, pickPrice } from '../../../../guild/worker/owner.mjs';
import { categories } from '../../../../market/leveling-guide.mjs';
import { levelingBrief, ownerCharacter } from '../../../../market/leveling-brief.mjs';
import { gearCostText, vendorSellPrices } from '../../../../market/gear-cost.mjs';
import { formatTaipei } from '../../../../guild/data-source.mjs';
import { money } from '../../../../market/quotes.mjs';

const data = JSON.parse(readFileSync(0, 'utf8'));
if (!categories.includes(data.category)) throw new Error('用途請選 ' + categories.join('、'));
const catalog = JSON.parse(readFileSync(new URL('../../../../market/data.json', import.meta.url), 'utf8'));
const names = new Map(catalog.items.map(row => [row[catalog.fields.indexOf('id')], row[catalog.fields.indexOf('name')]]));
const vendorPrices = vendorSellPrices(catalog);
const sources = priceSources(data.market, data.owner, Date.now());
const result = levelingBrief({ ...data, character: data.character ?? ownerCharacter(data.owner), privateView: true,
  pick: id => {
    const quote = pickPrice(sources, id);
    return { ...quote, at: sources.find(s => s.kind === quote.source)?.at };
  }, nameOf: id => names.get(id) || String(id), vendorSellOf: id => vendorPrices.get(id) });
if (data.json) console.log(JSON.stringify(result));
else {
  console.log('台區 PvP 部落 · ' + result.level + ' 級 · ' + sources.filter(s => s.usable).map(s => s.kind + ' ' + formatTaipei(s.at, true)).join(' / '));
  if (result.weightsSource && ['全部', '裝備'].includes(data.category)) console.log('裝備評分採用 ' + result.weightsSource);
  if (!result.buy.length) console.log('這輪可以等。');
  for (const r of result.buy) console.log(r.name + ' ×' + r.quantity + '，到 ' + money(r.limit) + ' 停，合計 ' + money(r.total) + ' · ' + r.purpose
    + (r.category === '裝備' ? ' · ' + gearCostText(r) : ''));
  for (const r of result.watch.slice(0, data.category === '全部' ? 5 : 150)) console.log(r.name + ' · ' + r.status
    + (r.category === '裝備' ? ' · ' + gearCostText(r) : r.low ? ' · 現價 ' + money(r.low) : '')
    + (r.limit ? ' · 等 ' + money(r.limit) : ''));
  if (result.supplies) {
    for (const [key, unit] of [['crates', '貢獻點'], ['writs', '聲望']]) {
      if ((data.category === '木箱' && key === 'writs') || (data.category === '令狀' && key === 'crates')) continue;
      for (const row of result.supplies[key].slice(0, data.category === '全部' ? 1 : 3)) {
        console.log(row.name + ' · 每 100 ' + unit + ' ' + money(row.per100) + (row.zone ? ' · ' + row.zone : ''));
      }
    }
  }
  if (result.shopping) console.log(result.shopping);
}
