import { formatTaipei } from '../guild/data-source.mjs';
import { quoteLifetime } from './quotes.mjs';
import { auctionDataUrl, riserPriceText } from './risers.mjs?v=20261202-home';
import { element } from './tools.mjs';

const percent = new Intl.NumberFormat('zh-TW', { style: 'percent', signDisplay: 'always' });

function previewItem(item) {
  const row = element('li');
  const price = element('span', riserPriceText(item.price));
  price.className = 'market-preview-price';
  const gain = element('span', percent.format(item.gain));
  gain.className = 'market-preview-gain';
  row.append(element('strong', item.name), price, gain);
  return row;
}

async function loadPreview(panel) {
  const status = panel.querySelector('[data-market-status]');
  const list = panel.querySelector('[data-market-items]');
  try {
    const response = await fetch(auctionDataUrl + 'home-risers.json', { signal: AbortSignal.timeout(4000) });
    if (!response.ok) throw new Error('Auction summary HTTP ' + response.status);
    const data = await response.json();
    const updatedAt = Date.parse(data?.updatedAt);
    const age = Date.now() - updatedAt;
    if (data?.schema !== 1 || !Number.isFinite(updatedAt) || age < 0 || typeof data?.ready !== 'boolean'
      || !Array.isArray(data.items) || data.items.some(item => typeof item?.name !== 'string' || !item.name
        || !Number.isFinite(item.price) || item.price <= 0 || !Number.isFinite(item.gain) || item.gain <= 0)) {
      throw new Error('Invalid auction summary');
    }

    const timestamp = `官方快照 ${formatTaipei(data.updatedAt, true)}（台灣時間）`;
    const showStale = () => {
      list.hidden = true;
      status.textContent = `${timestamp} · 快照已超過 3 小時`;
    };
    if (age >= quoteLifetime) {
      showStale();
      return;
    }

    const rows = data.items.slice(0, 3);
    const hasRows = data.ready && rows.length > 0;
    const detail = data.ready ? '目前沒有符合條件的物品' : '這個時段的官方快照不足';
    status.textContent = hasRows ? timestamp : `${timestamp} · ${detail}`;
    if (hasRows) {
      list.replaceChildren(...rows.map(previewItem));
      list.hidden = false;
    }
    setTimeout(showStale, quoteLifetime - age);
  } catch {
    status.textContent = '急漲摘要暫時無法讀取，可前往完整排行。';
  }
}

const panel = document.querySelector('[data-market-preview]');
if (panel) void loadPreview(panel);
