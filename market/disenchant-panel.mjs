import { currentDepth, money, quoteLabel, quoteLifetime } from './quotes.mjs';
import { depthRequest } from './page-data.mjs';
import { element, itemNameButton } from './tools.mjs';
import { rankDisenchants } from './disenchant.mjs';

export async function mountDisenchantPanel(notify) {
  const panel = document.querySelector('#disenchant');
  const grid = panel.querySelector('table');
  const headings = Array.from(grid.tHead.rows[0].cells, cell => cell.textContent);
  const status = panel.querySelector('[role="status"]');
  const toggle = panel.querySelector('input[type="checkbox"]');
  const buyoutLimit = panel.querySelector('[name="buyoutLimit"]');
  const more = panel.querySelector('button');
  const pageSize = 20;
  let limit = pageSize;

  try {
    const [snapshot, catalog] = await Promise.all([
      depthRequest,
      fetch(new URL('./disenchant.json', import.meta.url)).then(response => {
        if (!response.ok) throw new Error('catalog');
        return response.json();
      }),
    ]);
    const rows = snapshot ? rankDisenchants(catalog, snapshot.depth) : [];
    const positive = rows.filter(row => row.spread > 0);

    function render() {
      const current = currentDepth(snapshot);
      toggle.disabled = !current || !rows.length;
      buyoutLimit.disabled = toggle.disabled;
      const candidates = toggle.checked ? rows : positive;
      const limitCopper = buyoutLimit.value === '' ? Infinity : Math.round(buyoutLimit.valueAsNumber * 10000);
      const visible = current && buyoutLimit.validity.valid ? candidates.filter(row => row.price < limitCopper) : [];
      more.hidden = limit >= visible.length;
      grid.hidden = !visible.length;
      let note = '';
      if (current) {
        if (visible.length) note = ` · 顯示 ${Math.min(limit, visible.length)} / ${visible.length} 種裝備`;
        else if (!rows.length) note = ' · 目前沒有可完整估價的在售裝備';
        else if (!buyoutLimit.validity.valid) note = ' · 請輸入非負金額，最多四位小數（1 銅）';
        else if (buyoutLimit.value !== '') note = ' · 沒有符合篩選條件的裝備';
        else note = ' · 目前沒有正價差裝備';
      }
      status.textContent = quoteLabel(current) + note;
      const body = grid.tBodies[0];
      body.replaceChildren();
      for (const item of visible.slice(0, limit)) {
        const row = body.insertRow();
        const name = element('th');
        name.scope = 'row';
        name.append(itemNameButton(item, notify));
        row.append(name);
        const fields = [`${item.spread > 0 ? '+' : ''}${money(item.spread)}`, money(item.value), money(item.price), `${item.count} 件`];
        fields.forEach((text, index) => {
          const cell = row.insertCell();
          cell.dataset.label = headings[index + 1];
          cell.textContent = text;
          if (index === 0) cell.className = item.spread > 0 ? 'de-positive' : 'de-spread';
        });
      }
    }

    function resetPage() { limit = pageSize; render(); }
    toggle.addEventListener('change', resetPage);
    buyoutLimit.addEventListener('input', resetPage);
    more.addEventListener('click', () => { limit += pageSize; render(); });
    render();
    if (snapshot) setTimeout(render, Math.max(0, Date.parse(snapshot.updatedAt) + quoteLifetime - Date.now()));
  } catch {
    status.textContent = '分解估價資料暫時無法讀取，請重新整理。';
  }
}
