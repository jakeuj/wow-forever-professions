import { buyFromDepth, loadDepth, quoteLabel } from '../market/quotes.mjs';

const goldFormat = new Intl.NumberFormat('zh-TW', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function gold(copper) {
  return `${goldFormat.format(copper / 10000)}g`;
}

function materialCost(row, snapshot) {
  let spent = 0;
  const missing = [];
  for (const material of row.querySelectorAll('[data-material]')) {
    const quote = buyFromDepth(snapshot, Number(material.dataset.material), Number(material.dataset.quantity));
    spent += quote.spent;
    if (quote.unknown) {
      missing.push(`${material.textContent} ×${quote.missing}（價量未確認）`);
    } else if (quote.missing) {
      missing.push(`${material.textContent} ×${quote.missing}`);
    }
  }
  return missing.length ? `可買部分 ${gold(spent)}，缺 ${missing.join('、')}` : gold(spent);
}

async function updateWeaponCosts(table) {
  const snapshot = await loadDepth();
  if (!snapshot) return;

  for (const row of table.tBodies[0].rows) {
    row.querySelector('[data-material-cost]').textContent = materialCost(row, snapshot);
  }
  for (const listing of table.querySelectorAll('[data-auction-item]')) {
    const ladder = snapshot.depth[Number(listing.dataset.auctionItem)];
    const [lowest] = ladder || [];
    listing.textContent = lowest ? `${gold(lowest[0])} ×${lowest[1]}`
      : ladder === null ? '價量未確認' : '無掛單';
  }
  table.caption.textContent = quoteLabel(snapshot);
}

const table = document.querySelector('[data-weapon-costs]');
if (table) void updateWeaponCosts(table);
