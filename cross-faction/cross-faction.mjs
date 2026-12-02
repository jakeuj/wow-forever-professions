import { element } from '../market/tools.mjs';

const dataUrl = 'https://raw.githubusercontent.com/jakeuj/wow-forever-professions/refs/heads/cross-faction-data/cross-faction.json';
const markets = Object.entries({ horde: '部落', alliance: '聯盟', neutral: '中立' });
const hour = 3600000;
const goldFormat = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 4 });
const dateFormat = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const gold = copper => goldFormat.format(copper / 10000) + 'g';

function isRow(row) {
  if (!row || typeof row.name !== 'string' || typeof row.category !== 'string') return false;
  const positive = [row.id, row.horde, row.hordeMinUnits, row.hordeTotalUnits, row.alliance, row.spread];
  if (row.neutral !== null) positive.push(row.neutral);
  return positive.every(value => Number.isSafeInteger(value) && value > 0)
    && Number.isSafeInteger(row.profit);
}

async function loadSnapshot() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const fixture = local && new URLSearchParams(location.search).get('snapshot');
  const response = await fetch(fixture || dataUrl, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`跨陣營資料 HTTP ${response.status}`);
  const data = await response.json();
  if (data?.schema !== 1 || !Array.isArray(data.rows) || !data.rows.every(isRow)
    || !markets.every(([key]) => Number.isFinite(Date.parse(data.houseTimes?.[key])))) {
    throw new Error('跨陣營資料格式錯誤');
  }
  return data;
}

function cell(label, content, className) {
  const td = element('td');
  td.dataset.label = label;
  if (className) td.className = className;
  const span = element('span');
  span.append(...content);
  td.append(span);
  return td;
}

function rankingRow(row, index) {
  const tr = element('tr');
  if (row.profit <= 0) tr.className = 'cf-loss';

  const item = element('th');
  item.scope = 'row';
  const rank = element('span', index + 1);
  rank.className = 'cf-rank';
  const name = element('span', row.name || `物品 #${row.id}`);
  if (row.name) name.dataset.ah = row.name;
  item.append(rank, name);

  const alliance = element('a', gold(row.alliance));
  alliance.href = `https://wowamobi.com/items/${row.id}`;
  alliance.target = '_blank';
  alliance.rel = 'noopener noreferrer';
  alliance.setAttribute('aria-label', `${gold(row.alliance)}，在阿莫比查看${name.textContent}（另開分頁）`);
  const arrow = element('span', ' ↗');
  arrow.setAttribute('aria-hidden', 'true');
  alliance.append(arrow);

  const profit = row.profit < 0 ? `虧 ${gold(-row.profit)}` : `${row.profit > 0 ? '+' : ''}${gold(row.profit)}`;
  tr.append(
    item,
    cell('類型', [row.category || '—']),
    cell('部落最低', [gold(row.horde), element('small', `${row.hordeMinUnits}／${row.hordeTotalUnits} 件`)], 'eg-price'),
    cell('聯盟最低', [alliance]),
    cell('價差', [gold(row.spread), element('small', `×${(row.alliance / row.horde).toFixed(1)}`)], 'cf-spread'),
    cell('中立最低', [row.neutral === null ? '本次無一口價' : gold(row.neutral)]),
    cell('轉賣淨利', [profit], row.profit > 0 ? 'cf-gain' : 'cf-none'),
  );
  return tr;
}

const table = document.querySelector('#cf-table');
const body = table.tBodies[0];
const filter = document.querySelector('[data-cf-filter]');
const profitable = filter.querySelector('[data-cf-profit]');
const visibleCount = filter.querySelector('[data-cf-count]');
const status = document.querySelector('[data-cf-status]');

function updateFilter() {
  let shown = 0;
  for (const row of body.rows) {
    row.hidden = profitable.checked && row.classList.contains('cf-loss');
    if (!row.hidden) shown += 1;
  }
  filter.hidden = body.rows.length === 0;
  visibleCount.textContent = `列出 ${shown}／${body.rows.length} 項`;
}

function renderSnapshot(data) {
  const stamps = markets.map(([key, label]) => [Date.parse(data.houseTimes[key]), label]);
  const oldest = Math.min(...stamps.map(([stamp]) => stamp));
  const times = stamps.map(([stamp, label]) => `${label} ${dateFormat.format(stamp)}`);
  const gains = data.rows.filter(row => row.profit > 0).length;
  document.querySelector('[data-cf-chips]').replaceChildren(
    ...['台灣亞服 PvP', ...times, `${data.rows.length} 項價差至少 1g・${gains} 項估算有賺`]
      .map(text => element('li', text)),
  );
  table.caption.textContent = `Blizzard 官方最低一口價（台灣時間）。${times.join('、')}。轉賣淨利依中立抽成 15% 估算。`;
  body.replaceChildren(...data.rows.map(rankingRow));
  body.dispatchEvent(new Event('ah:items-added', { bubbles: true }));
  document.querySelector('[data-cf-archive]').hidden = true;
  document.querySelector('[data-cf-verified]').textContent = `官方 API / ${dateFormat.format(oldest)}`;
  document.querySelector('[data-cf-note]').textContent =
    '價差採 Blizzard 台灣 PvP 三個拍賣場在表列時間的最低一口價，涵蓋單件與可堆疊商品。抽成依中立 15% 估算，押金另計，實際以遊戲內為準。';

  const empty = data.rows.length === 0;
  table.hidden = empty;
  document.querySelector('[data-cf-empty]').hidden = !empty;
  status.textContent = Date.now() - oldest > 30 * hour
    ? '這份官方快照已超過 30 小時，資料已過期。'
    : '';
  updateFilter();
}

profitable.addEventListener('change', updateFilter);
updateFilter();
const snapshot = await loadSnapshot().catch(() => null);
if (snapshot) {
  renderSnapshot(snapshot);
} else {
  status.textContent = '暫時讀不到每日資料，以下為歷史快照。';
}
