import { levelingBrief } from './leveling-brief.mjs';
import { gearCostText } from './gear-cost.mjs';
import { FAV_KEY } from './favorites.mjs';
import { categories } from './leveling-guide.mjs';
import { zones } from './leveling-supplies.mjs';
import { depthRequest } from './page-data.mjs';
import { money, quoteLabel, currentDepth } from './quotes.mjs';
import { element, copyButton } from './tools.mjs';

const cash = n => Number.isFinite(n) ? money(n).replace(/^0金 /u, '').replace(/^0銀 /u, '') : '待查';

function itemRow(row) {
  const box = element('details');
  const title = element('summary');
  const action = row.quantity ? '買 ' + row.quantity + ' 個，共 ' + cash(row.total) : row.status;
  const pricing = row.category === '裝備' ? gearCostText(row) : '現價 ' + cash(row.low);
  title.append(element('strong', row.name), element('span', action), element('small', pricing + ' · 單價上限 ' + cash(row.limit)));
  box.append(title, element('p', row.purpose + (row.minutes ? ' · ' + row.minutes + ' 分鐘，每小時 ' + cash(row.hourly) : '')));
  const h = row.history;
  box.append(element('p', '七天中位 ' + cash(h.median) + ' · 有貨 ' + h.days + ' 天，' + h.samples + ' / ' + h.observed + ' 次快照。'
    + (row.depthUnknown ? '只知道最低價與總量。' : '最低一檔 ' + row.units + ' 件。')
    + (row.next ? '下一檔 ' + cash(row.next[0]) + ' ×' + row.next[1] : '')));
  if (h.dailyMedians.length) box.append(element('p', '每日中位數　' + h.dailyMedians.map(([day, price]) =>
    new Date(day * 86400000).toISOString().slice(5, 10) + ' ' + cash(price)).join(' › ')));
  if (row.craftCost !== null) box.append(element('p', '自製一份的材料價 ' + cash(row.craftCost)));
  if (row.vendor) box.append(element('p', row.vendor + ' · 商店基準價 ' + cash(row.vendorCopper)));
  if (row.alternatives?.length) box.append(element('p', row.alternatives.map(a => a.description).join('。')));
  box.append(copyButton('複製搜尋名稱', row.search));
  return box;
}

function supplySection(output, title, rows, unit) {
  output.append(element('h3', title));
  if (!rows.length) output.append(element('p', '目前沒有價階與數量可確認的方案。'));
  for (const row of rows) {
    const box = element('details');
    box.append(element('summary', row.name + ' · 每 100 ' + unit + ' ' + cash(row.per100) + (row.zone ? ' · ' + row.zone : '')),
      element('p', '交付 ' + row.points + ' ' + unit + '，需付 ' + cash(row.cost)
        + (row.refund ? '，交付退回 ' + cash(row.refund) : '，每種每天一次')));
    for (const l of row.lines) box.append(element('p', l.name + ' ×' + l.quantity + ' · 最高單價 ' + cash(l.limit)));
    output.append(box);
  }
}

export function mountLevelingPanel(record, names, getStars, vendorPrices) {
  const form = document.querySelector('#leveling-filters');
  const output = document.querySelector('#leveling-results');
  const status = document.querySelector('#leveling-status');
  let depth;
  for (const category of categories) form.elements.category.add(new Option(category, category));
  for (const zone of Object.keys(zones)) form.elements.zone.add(new Option(zone, zone));
  function render() {
    const level = form.elements.level.valueAsNumber;
    if (!form.checkValidity()) return;
    const category = form.elements.category.value;
    const current = currentDepth(depth);
    const snapshot = current && !(Date.parse(record?.updatedAt) > Date.parse(current.updatedAt)) ? current : null;
    const nameOf = id => names.get(id) ?? String(id);
    const stars = [...getStars()].map(id => ({ id, name: nameOf(id) }));
    const pick = id => {
      if (snapshot) return { ladder: snapshot.depth[id] || [], unreadable: snapshot.depth[id] === null,
        at: snapshot.updatedAt, source: snapshot.source };
      const [count, series] = record?.items?.[id] || [];
      const low = series?.at(-1)?.[1];
      return { ladder: count && low ? [[low, count]] : [], depthUnknown: true, at: record?.updatedAt, source: 'api' };
    };
    const brief = levelingBrief({ level, zone: form.elements.zone.value, category, record, pick, nameOf, stars,
      vendorSellOf: id => vendorPrices.get(id) });
    output.replaceChildren();
    status.textContent = (snapshot ? quoteLabel(snapshot) : '價階待更新，可先看歷史低價。') + ' · 依選擇的等級估算，未扣個人庫存。';
    if (!['木箱', '令狀'].includes(category)) {
      output.append(element('h3', '現在值得買'));
      if (!brief.buy.length) output.append(element('p', '這輪可以等。'));
      output.append(...brief.buy.map(itemRow));
      if (brief.shopping) output.append(copyButton('複製 Auctionator 採買清單', brief.shopping));
      if (brief.watch.length) {
        const more = element('details');
        more.append(element('summary', '等價與替代選項（' + brief.watch.length + '）'), ...brief.watch.map(itemRow));
        output.append(more);
      }
      if (category === '星號' && !stars.length) {
        const hint = element('p', '在');
        const link = element('a', '部落拍賣行情');
        link.href = new URL('./', import.meta.url);
        hint.append(link, '點 ☆，即可在這裡追價。');
        output.append(hint);
      }
      if (category === '圖紙工具') {
        for (const row of brief.training) output.append(element('p', row.name + ' · 採礦 ' + row.skill + ' · ' + row.location));
      }
      if (category === '任務備料') {
        for (const q of brief.quests) {
          const link = element('a', q.name);
          link.href = q.url;
          output.append(link, element('p', q.minimumLevel + ' 級可接' + (q.selfGather ? ' · 自取 ' + q.selfGather + ' · 另付 ' + cash(q.fixedCopper) : '')));
        }
      }
    }
    if (brief.supplies) {
      if (category !== '令狀') supplySection(output, '便宜木箱', brief.supplies.crates.slice(0, category === '全部' ? 1 : 3), '貢獻點');
      if (category !== '木箱') supplySection(output, '順路令狀', brief.supplies.writs.slice(0, category === '全部' ? 1 : 3), '聲望');
    }
  }
  form.addEventListener('change', render);
  window.addEventListener('storage', event => { if (event.key === FAV_KEY || event.key === null) render(); });
  render();
  depthRequest.then(data => {
    depth = data;
    render();
    if (data) setTimeout(render, Math.max(0, Date.parse(data.updatedAt) + 3 * 3600000 - Date.now() + 1));
  });
}
