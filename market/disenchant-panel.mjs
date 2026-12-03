import { currentDepth, money, quoteLabel, quoteLifetime } from './quotes.mjs';
import { depthRequest, scanRequest } from './page-data.mjs';
import { element, itemNameButton } from './tools.mjs';
import { loadAuctionHistory } from './history.mjs';
import { rankDisenchants, recentMaterialPrices } from './disenchant.mjs?v=20261203-recent-cap';

const percent = new Intl.NumberFormat('zh-TW', {
  style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1,
});
// Materials present in the addon catalog but absent from the local market scan.
const fallbackNames = new Map([[22445, '魔塵'], [22447, '次級異界精華'], [22448, '小塊稜石裂片']]);

function signedMoney(value) {
  return value > 0 ? '+' + money(value) : money(value);
}

function attachDetails(row, item, names, expanded) {
  const button = element('button', '拆解明細');
  button.type = 'button';
  button.className = 'de-details-button';
  button.setAttribute('aria-label', item.name + '拆解明細');
  const detailRow = row.parentNode.insertRow();
  detailRow.id = 'de-outcomes-' + item.id;
  detailRow.className = 'de-outcomes';
  button.setAttribute('aria-controls', detailRow.id);
  const cell = detailRow.insertCell();
  cell.colSpan = row.cells.length;

  function show(open) {
    detailRow.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (!open || cell.hasChildNodes()) return;
    const list = element('ul');
    for (const { material, quantity, probability, value, spread, capped } of item.details) {
      const line = element('li');
      const name = names.get(material) || fallbackNames.get(material) || '物品 #' + material;
      line.append(element('strong', name + ' ×' + quantity), element('span', percent.format(probability)),
        element('span', '估值 ' + money(value) + (capped ? '（按近七天中位數）' : '')),
        element('span', '損益 ' + signedMoney(spread)));
      list.append(line);
    }
    cell.append(list);
  }
  show(expanded.has(item.id));
  button.addEventListener('click', () => {
    const open = detailRow.hidden;
    if (open) expanded.add(item.id);
    else expanded.delete(item.id);
    show(open);
  });
  row.cells[0].append(button);
}

export async function mountDisenchantPanel(notify) {
  const panel = document.querySelector('#disenchant');
  const grid = panel.querySelector('table');
  const headings = Array.from(grid.tHead.rows[0].cells, cell => cell.textContent);
  const status = panel.querySelector('[role="status"]');
  const controls = panel.querySelectorAll('.tool-form input, .tool-form select');
  const includeNonPositive = panel.querySelector('[name="includeNonPositive"]');
  const buyoutLimit = panel.querySelector('[name="buyoutLimit"]');
  const minimumRate = panel.querySelector('[name="minimumRate"]');
  const minimumSpread = panel.querySelector('[name="minimumSpread"]');
  const quality = panel.querySelector('[name="gearQuality"]');
  const mode = panel.querySelector('[name="valuationMode"]');
  const more = panel.querySelector('.mk-more');
  const numericFilters = [
    [buyoutLimit, '一口價請輸入非負金額，最多四位小數（1 銅）'],
    [minimumRate, '回本率請輸入 0～100，最多一位小數'],
    [minimumSpread, '期望價差請輸入非負金額，最多四位小數（1 銅）'],
  ];
  const pageSize = 20;
  let limit = pageSize;

  try {
    const [snapshot, catalog, names, record] = await Promise.all([
      depthRequest,
      fetch(new URL('./disenchant.json', import.meta.url)).then(response => {
        if (!response.ok) throw new Error('catalog');
        return response.json();
      }),
      scanRequest.then(scan => scan.names).catch(() => new Map()),
      loadAuctionHistory().catch(() => null),
    ]);
    const recent = record ? recentMaterialPrices(record, catalog) : null;
    const expanded = new Set();
    let rows;

    function updateMode() {
      rows = snapshot ? rankDisenchants(catalog, snapshot.depth, mode.value, recent ?? {}) : [];
      resetPage();
    }

    function render() {
      const current = currentDepth(snapshot);
      for (const control of controls) control.disabled = !current || !rows.length;
      const invalid = numericFilters.find(([field]) => !field.validity.valid);
      const limitCopper = buyoutLimit.value === '' ? Infinity : Math.round(buyoutLimit.valueAsNumber * 10000);
      const spreadCopper = minimumSpread.value === '' ? -Infinity : Math.round(minimumSpread.valueAsNumber * 10000);
      // Compare with the same one-decimal percentage shown in the table.
      const rateTenths = minimumRate.value === '' ? 0 : Math.round(minimumRate.valueAsNumber * 10);
      const visible = current && !invalid ? rows.filter(row => (
        row.price < limitCopper && row.spread >= spreadCopper &&
        Math.round(row.breakEvenRate * 1000) >= rateTenths &&
        (!quality.value || row.quality === Number(quality.value)) &&
        (includeNonPositive.checked || row.spread > 0)
      )) : [];
      more.hidden = limit >= visible.length;
      grid.hidden = !visible.length;
      let note = '';
      if (current) {
        if (visible.length) note = ` · 顯示 ${Math.min(limit, visible.length)} / ${visible.length} 種裝備`;
        else if (!rows.length) note = ' · 目前沒有可完整估價的在售裝備';
        else if (invalid) note = ' · ' + invalid[1];
        else if (quality.value || numericFilters.some(([field]) => field.value !== '')) note = ' · 沒有符合篩選條件的裝備';
        else note = ' · 目前沒有正價差裝備';
      }
      if (current && !recent) note += ' · 近七天行情讀取失敗，材料暫按現價估';
      status.textContent = quoteLabel(current) + note;
      const body = grid.tBodies[0];
      body.replaceChildren();
      for (const item of visible.slice(0, limit)) {
        const row = body.insertRow();
        const name = element('th');
        name.scope = 'row';
        name.append(itemNameButton(item, notify));
        row.append(name);
        const fields = [signedMoney(item.spread), percent.format(item.breakEvenRate),
          money(item.value), money(item.price), `${item.count} 件`];
        fields.forEach((text, index) => {
          const cell = row.insertCell();
          cell.dataset.label = headings[index + 1];
          cell.textContent = text;
          if (index === 0) cell.className = item.spread > 0 ? 'de-positive' : 'de-spread';
        });
        attachDetails(row, item, names, expanded);
      }
    }

    function resetPage() { limit = pageSize; render(); }
    includeNonPositive.addEventListener('change', resetPage);
    quality.addEventListener('change', resetPage);
    for (const [field] of numericFilters) {
      field.addEventListener('input', () => { if (field.validity.valid) resetPage(); });
      field.addEventListener('blur', () => { if (!field.validity.valid) resetPage(); });
    }
    mode.addEventListener('change', updateMode);
    more.addEventListener('click', () => { limit += pageSize; render(); });
    updateMode();
    if (snapshot) setTimeout(render, Math.max(0, Date.parse(snapshot.updatedAt) + quoteLifetime - Date.now()));
  } catch {
    status.textContent = '分解估價資料暫時無法讀取，請重新整理。';
  }
}
