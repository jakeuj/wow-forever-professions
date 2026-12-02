import { formatTaipei } from '../guild/data-source.mjs';
import { auctionDataUrl, loadRiserHours, rankRisers } from './risers.mjs';
import { element, itemNameButton } from './tools.mjs';

const amount = new Intl.NumberFormat('zh-TW');
const pct = new Intl.NumberFormat('zh-TW', { style: 'percent', signDisplay: 'always' });
const dayText = at => formatTaipei(at, true);
const priceText = copper => {
  if (copper >= 10000) return `${(copper / 10000).toFixed(2)} 金`;
  if (copper >= 100) return `${(copper / 100).toFixed(2)} 銀`;
  return `${Number(copper.toFixed(1))} 銅`;
};

async function getDay(day) {
  const response = await fetch(`${auctionDataUrl}hourly/${day}.jsonl`, {
    cache: 'no-cache', signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return '';
  if (!response.ok) throw new Error(`Hourly prices: HTTP ${response.status}`);
  return response.text();
}

function showGroup(container, rows, { ready, baselineLabel, priceLabel, limit, notify }) {
  const summary = container.querySelector('[data-riser-count]');
  const table = container.querySelector('table');
  const button = container.querySelector('button');
  if (!ready || !rows.length) {
    summary.textContent = ready ? '目前沒有符合條件的物品。' : '這個時段的官方快照不足。';
    return;
  }
  summary.textContent = `${amount.format(rows.length)} 項`;
  const body = table.tBodies[0];
  const labels = [baselineLabel, priceLabel, '漲幅', '在架'];
  const showLowestUnits = container.hasAttribute('data-riser-singles');
  const appendRows = next => {
    for (const item of next) {
      const row = body.insertRow();
      const name = element('th');
      name.scope = 'row';
      name.append(itemNameButton(item, notify));
      row.append(name);
      const stock = !showLowestUnits || item.lowestUnits == null
        ? amount.format(item.units)
        : `${amount.format(item.units)}（最低價 ${amount.format(item.lowestUnits)}）`;
      const texts = [priceText(item.baseline), priceText(item.price), pct.format(item.gain), stock];
      texts.forEach((text, i) => {
        const cell = row.insertCell();
        cell.dataset.label = labels[i];
        cell.textContent = text;
        if (i === 2) cell.className = 'mk-up';
      });
    }
  };
  appendRows(rows.slice(0, limit));
  table.hidden = false;
  if (rows.length <= limit) return;
  button.textContent = `再顯示 ${rows.length - limit} 項`;
  button.hidden = false;
  button.addEventListener('click', () => {
    appendRows(rows.slice(limit));
    body.rows[limit].querySelector('button').focus({ preventScroll: true });
    button.hidden = true;
  }, { once: true });
}

export function mountRisersPanel(panel, { officialRequest, scanRequest, depthRequest, notify }) {
  const status = panel.querySelector('[role="status"]');
  const groups = panel.querySelector('[data-riser-groups]');
  const load = async () => {
    try {
      const record = await officialRequest;
      const [hours, { names }, depth] = await Promise.all([
        loadRiserHours(record, getDay), scanRequest.catch(() => ({ names: new Map() })), depthRequest,
      ]);
      const result = rankRisers(record, hours, names, depth);
      const baseline = `${dayText(result.baselineFrom)}～${dayText(result.baselineTo)}`;
      const stale = Date.now() - Date.parse(result.updatedAt) >= 3 * 3600e3;
      status.textContent = `官方快照 ${dayText(result.updatedAt)}（台灣時間）・比較基準 ${baseline}`
        + (stale ? '・快照已超過 3 小時' : '');
      showGroup(panel.querySelector('[data-riser-stackables]'), result.stackables, {
        ready: result.stackReady, baselineLabel: '昨天基準', priceLabel: '前 20 件均價', limit: 12, notify,
      });
      showGroup(panel.querySelector('[data-riser-singles]'), result.singles, {
        ready: result.singlesReady, baselineLabel: '昨天基準', priceLabel: '最低一口價', limit: 8, notify,
      });
      showGroup(panel.querySelector('[data-riser-spikes]'), result.spikes, {
        ready: result.stackReady && result.previousAt, baselineLabel: '上一輪均價', priceLabel: '前 20 件均價', limit: 5, notify,
      });
      groups.hidden = false;
    } catch {
      status.textContent = '急漲資料暫時無法讀取，請重新整理頁面。';
    }
  };

  if (!('IntersectionObserver' in window) || location.hash === '#risers') {
    void load();
    return;
  }
  const observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      observer.disconnect();
      void load();
    }
  }, { rootMargin: '320px' });
  observer.observe(panel);
}
