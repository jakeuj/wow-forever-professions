import { formatTaipei, loadGuildSnapshot } from '../../guild/data-source.mjs';
import { loadAuctionHistory } from '../history.mjs';
import { loadDepth, money, quoteLabel } from '../quotes.mjs';
import { parseFavoriteIds } from '../favorites.mjs';
import { copyButton, element, link, readLocal, shoppingText } from '../tools.mjs';
import {
  craftQuote, gear, gearRecipes, goldInput, historyStats, listing, marketSources, matchesSpec, stationQuote,
} from './model.mjs?v=4';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const selected = parseFavoriteIds(params.get('items'));
const subset = gear.filter(item => selected.includes(item.id));
const catalog = subset.length ? subset : gear;
$('reset').hidden = !subset.length;
const tabs = [...document.querySelectorAll('[data-spec]')];
const labels = { both: '坦補共用', prot: '防護', holy: '神聖', quest: '魂鑄前置' };
const key = 'wow-forever-professions:gear-market:v1:';
const state = new Map(catalog.map(({ id }) => [id, { ...readLocal(key + id, {}) }]));
const prefs = id => state.get(id);
const acquired = id => Boolean(prefs(id).owned);
// Fees saved before stations were priced separately may already include one.
const paysStation = id => prefs(id).station ?? !(goldInput(prefs(id).fee ?? '') > 0);
const priceText = n => n == null ? '—' : (n / 10000).toLocaleString('zh-TW', { maximumFractionDigits: 2 });
const hourLabel = (h, time = true) => {
  const date = new Date((h + 8) * 3600000);
  return (date.getUTCMonth() + 1) + '/' + date.getUTCDate() + (time ? ' ' + String(date.getUTCHours()).padStart(2, '0') + ' 時' : '');
};
const icon = item => 'https://wow.zamimg.com/images/wow/icons/large/' + item.icon + '.jpg';
let active = catalog.find(item => item.id === Number(params.get('item'))) ?? catalog[0];
let spec = tabs.find(b => b.dataset.spec === params.get('spec'))?.dataset.spec ?? 'all';
let sources, recipes, roster, stats, lastLoad = 0, visible = [];

function save() {
  try { localStorage.setItem(key + active.id, JSON.stringify(prefs(active.id))); }
  catch { $('persistence').textContent = '瀏覽器無法儲存設定，本次修改只在此頁有效。'; }
}

function display(node, amount, fallback = '—') {
  node.textContent = amount == null ? fallback : priceText(amount);
  node.title = amount == null ? '' : money(amount);
  return node;
}

function plot(data, mini = false) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 336 88');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const span = data.prices.at(-1) - data.low;
  const y = p => span ? 80 - (p - data.low) * 72 / span : 44;
  function draw(path, name) {
    const line = document.createElementNS(ns, 'path');
    line.setAttribute('class', name);
    line.setAttribute('d', path);
    svg.append(line);
  }
  if (!mini) draw('M0 ' + y(data.median) + 'h336', 'mid');
  let path = '';
  data.points.forEach(({ price }, i) => {
    if (price == null) return;
    path += (data.points[i - 1]?.price != null ? 'L' : 'M') + (i * 2 + 1) + ' ' + y(price).toFixed(2) + 'h0.2';
  });
  draw(path, 'trace');
  return svg;
}

function readHour() {
  const index = Number($('hour').value);
  const point = stats.get(active.id).points[index];
  const quote = point.price ? money(point.price) : point.scanned ? '無掛單' : '無快照';
  $('reading').textContent = hourLabel(point.hour) + ' · ' + quote;
  $('hour').setAttribute('aria-valuetext', $('reading').textContent);
  $('graph').style.setProperty('--x', (index + .5) * 100 / 168 + '%');
}

function showHistory(data) {
  display($('best'), data?.best?.price);
  $('best-day').textContent = data?.best ? hourLabel(data.best.hour, false) : '';
  display($('low'), data?.low);
  display($('median'), data?.median);
  $('trend').hidden = !data?.prices.length;
  const info = $('observations');
  if (!data) { info.textContent = '歷史資料暫時無法讀取。'; return; }
  if (!data.prices.length) {
    info.textContent = data.best ? '近七天沒有一口價紀錄。' : '保留的歷史紀錄中沒有成品掛價。';
    return;
  }
  $('graph').replaceChildren(plot(data));
  $('hour').value = data.points.findLastIndex(point => point.price > 0);
  readHour();
  $('from').textContent = hourLabel(data.points[0].hour);
  $('to').textContent = hourLabel(data.points.at(-1).hour);
  info.textContent = '七天內 ' + data.observed + ' 次快照，有貨 ' + data.prices.length + ' 次。'
    + (data.cheap ? '低檔參考 ' + priceText(data.cheap) + ' 金以內。' : '樣本較少，暫不估低檔價。');
}

function highlight(price, limit, data) {
  return Boolean(price && (limit != null ? price <= limit : price <= data?.cheap && price < data?.median));
}

function showBudget() {
  const limit = goldInput($('limit').value);
  const { price } = listing(sources, active.id);
  const data = stats.get(active.id);
  const status = $('hits');
  const selectedPrice = $('rows').querySelector('[aria-pressed=true] > :nth-child(3)');
  selectedPrice.classList.toggle('good', highlight(price, limit, data));
  status.className = '';
  if (limit == null) {
    status.textContent = $('limit').validity.valid ? '填入後查看到價次數' : '請輸入非負金額，最多四位小數';
    return;
  }
  const hits = data?.prices.filter(p => p <= limit).length;
  status.className = price && price <= limit ? 'good' : '';
  status.textContent = (!price ? '無現價' : price <= limit ? '已到價' : '超出預算')
    + (data?.prices.length ? ' · 七天內 ' + hits + ' / ' + data.prices.length + ' 次到價' : '');
}

function updateQuote() {
  const { id, name } = active;
  const recipe = recipes.get(id);
  const fee = goldInput($('fee').value);
  const station = stationQuote(sources, active.station);
  const stationCost = $('station').checked ? station?.price ?? 0 : 0;
  const quote = craftQuote(recipe, sources.depth, fee, prefs(id).inventory, stationCost);
  const order = [];
  quote.materials.forEach((m, i) => {
    const cells = $('materials').rows[i].cells;
    const from = [m.bought && 'AH ×' + m.bought, m.npc && '商人 ×' + m.npc, m.missing && '缺 ' + m.missing].filter(Boolean);
    cells[3].textContent = m.bound ? '工匠自備' : from.join('、') || '已備齊';
    display(cells[4], m.bound ? null : m.spent);
    if (m.bought) order.push({ name: m.name, quantity: m.bought });
  });
  if (stationCost && !station.estimated) order.push({ name: station.name, quantity: 1 });
  const { price } = listing(sources, id);
  const result = $('result');
  display($('material-cost'), quote.subtotal);
  $('material-cost').textContent = (quote.missing ? '已知小計 ' : '買料 ') + priceText(quote.subtotal) + ' 金';
  result.className = '';
  if (quote.missing) result.textContent = '材料不足，補齊後才能比較總價。';
  else if (fee == null) result.textContent = '請填入工錢及工匠自備材料的報價，最多四位小數。';
  else {
    const delta = price == null ? null : price - quote.total;
    result.className = delta > 0 ? 'good' : '';
    result.textContent = '代工合計 ' + priceText(quote.total) + ' 金'
      + (delta == null ? ' · 無成品可比' : delta === 0 ? ' · 與直購同價'
        : ' · ' + (delta > 0 ? '代工省 ' : '直購省 ') + priceText(Math.abs(delta)) + ' 金');
    if (price > quote.supplies) result.append(element('small', '工錢低於 ' + money(price - quote.supplies) + ' 才比直購省。'));
  }
  const text = shoppingText('聖騎士-' + name + '材料', order);
  $('shopping').replaceChildren();
  if (text) $('shopping').append(copyButton('複製材料清單', text));
  $('shopping').append(link('查看配方 ↗', '../../professions/recipes/?recipe=' + recipe.id));
  $('shopping-note').textContent = '清單只含台服 AH 可買的缺料和已勾選的工作台。自備、商店及綁定材料另計。';
}

function showStation() {
  const station = stationQuote(sources, active.station);
  const box = $('station');
  box.disabled = !station?.price;
  box.hidden = box.disabled;
  box.checked = !box.disabled && paysStation(active.id);
  $('station-text').textContent = !station ? '工作台未查到，請先問工匠。'
    : !station.price ? station.name + '沒有行情，請併入代工費。'
      : '另付' + station.name + (station.estimated ? '約 ' : ' ') + priceText(station.price) + ' 金'
        + (station.estimated ? '（缺貨，七天中位數）' : '');
}

function showRecipe(recipe) {
  const { id, name } = active;
  const hasBound = recipe.materials.find(m => m.bound);
  const artisans = roster?.artisans.filter(a => a.professions.some(p => p.recipeIds.includes(recipe.id)));
  const directory = $('artisans');
  directory.textContent = !artisans ? '查公會工匠 ↗' : artisans.length ? '公會工匠 ' + artisans.length + ' 位 ↗' : '公會暫無紀錄 ↗';
  directory.href = '../../professions/artisans/?q=' + encodeURIComponent(name);
  directory.title = roster ? '名冊更新 ' + formatTaipei(roster.fetchedAt, true) : '';
  $('fee-label').textContent = hasBound ? '含' + hasBound.name + '（金）' : '代工費（金）';
  $('fee').value = prefs(id).fee ?? (hasBound ? '' : '0');
  $('fee').placeholder = hasBound ? '請填總工錢' : '0';
  showStation();
  $('materials').replaceChildren();
  for (const { id: mid, name: mat, quantity, bound } of recipe.materials) {
    const row = $('materials').insertRow();
    const target = bound ? 'https://www.wowhead.com/forever/tw/item=' + mid : '../bulk/?item=' + mid;
    row.insertCell().append(link(mat, target));
    row.insertCell().textContent = quantity;
    const cell = row.insertCell();
    if (bound) cell.textContent = '綁定';
    else {
      const input = element('input');
      Object.assign(input, { type: 'number', inputMode: 'numeric', min: 0, max: quantity, step: 1,
        value: prefs(id).inventory?.[mid] || 0 });
      input.setAttribute('aria-label', '自備' + mat);
      input.onchange = () => {
        const value = Math.min(quantity, Math.max(0, Math.trunc(input.valueAsNumber) || 0));
        input.value = value;
        (prefs(id).inventory ??= {})[mid] = value;
        save();
        updateQuote();
      };
      cell.append(input);
    }
    row.insertCell();
    row.insertCell();
  }
  updateQuote();
}

function showItem() {
  const { id, name, spec, slot, profession } = active;
  const { price, units, atPrice } = listing(sources, id);
  $('icon').src = icon(active);
  $('item-name').textContent = name;
  $('item-name').href = 'https://www.wowhead.com/forever/tw/item=' + id;
  $('item-meta').replaceChildren(...[labels[spec], slot, profession, '#' + id].filter(Boolean)
    .map((text, i) => element('span', (i ? ' · ' : '') + text)));
  $('owned').checked = acquired(id);
  $('picker').value = id;
  display($('price'), price, units === 0 ? '無貨' : '待更新');
  $('supply').textContent = units ? (atPrice ? '同價 ' + atPrice + ' 件 · ' : '') + '共 ' + units + ' 件' : '';
  $('limit').value = prefs(id).limit ?? '';
  showHistory(stats.get(id));
  showBudget();
  $('shield-guide').hidden = id !== 279262;
  const recipe = recipes.get(id);
  $('workbench').hidden = !recipe || !sources.depth;
  const actions = $('item-actions');
  actions.replaceChildren(copyButton('複製裝備名稱', name));
  if (profession && $('workbench').hidden) {
    actions.append(element('small', !recipe ? '配方讀取失敗，請重新查價。' : '等待完整價階，暫停代工試算。'));
  } else if (recipe) showRecipe(recipe);
}

function render() {
  visible = catalog.filter(item => matchesSpec(item, spec) && (!$('unowned').checked || !acquired(item.id)));
  for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.spec === spec);
  if (visible.length && !visible.includes(active)) active = visible[0];
  $('count').textContent = '· ' + visible.length;
  $('rows').replaceChildren();
  $('picker').replaceChildren();
  $('detail').hidden = !visible.length;
  const needed = [];
  for (const item of visible) {
    const { id, name, slot, spec: role } = item;
    const entry = element('button');
    entry.className = 'columns entry';
    entry.dataset.id = id;
    entry.setAttribute('aria-pressed', item === active);
    entry.setAttribute('aria-controls', 'detail');
    const identity = element('span');
    const image = element('img');
    Object.assign(image, { width: 36, height: 36, src: icon(item), alt: '' });
    const description = element('span');
    description.append(element('b', name), element('small', labels[role] + ' · ' + slot + (acquired(id) ? ' · 已取得' : '')));
    identity.append(image, description);
    const chart = element('span');
    const data = stats.get(id);
    if (data?.prices.length) chart.append(plot(data, true));
    else chart.textContent = '—';
    const { price, units } = listing(sources, id);
    const quote = display(element('span'), price, units === 0 ? '無貨' : '待更新');
    const limit = goldInput(prefs(id).limit ?? '');
    if (highlight(price, limit, data)) quote.className = 'good';
    const materials = element('span', '—');
    if (item.profession && sources.depth && recipes.has(id)) {
      const station = stationQuote(sources, item.station);
      const craft = craftQuote(recipes.get(id), sources.depth, 0, {}, station?.price ?? 0);
      if (craft.missing) materials.textContent = '缺料';
      else {
        display(materials, craft.supplies);
        materials.title += station?.price ? '，含' + station.name + (station.estimated ? '估價 ' : ' ') + money(station.price) : '，未含工作台';
        if (station?.estimated) materials.prepend('≈');
        const bound = craft.materials.some(m => m.bound);
        if (bound) materials.title += '，另加工匠自備材料';
        if (bound || !station?.price) materials.append('＋');
        if (price) materials.append(element('small', price > craft.supplies ? '工錢 < ' + priceText(price - craft.supplies) : '直購較省'));
      }
    }
    entry.append(identity, chart, quote, display(element('span'), data?.low), materials);
    entry.onclick = () => select(id, true);
    $('rows').append(entry);
    $('picker').add(new Option(name, id));
    if (!acquired(id) && price) needed.push({ name, quantity: 1 });
  }
  if (!visible.length) $('rows').append(element('p', '沒有符合條件的裝備，請調整用途或取消「只看未取得」。'));
  else showItem();
  $('export').replaceChildren();
  if (needed.length) {
    $('export').append(copyButton('複製有貨未取得清單（' + needed.length + '）', shoppingText('聖騎士裝備', needed)));
  }
}

function select(id, scroll = false) {
  active = visible.find(item => item.id === id);
  for (const row of $('rows').children) row.setAttribute('aria-pressed', Number(row.dataset.id) === id);
  showItem();
  const url = new URL(location.href);
  url.searchParams.set('item', id);
  url.searchParams.set('spec', spec);
  history.replaceState(null, '', url);
  if (scroll && matchMedia('(max-width: 960px)').matches) {
    $('detail').focus({ preventScroll: true });
    $('detail').scrollIntoView({ block: 'start' });
  }
}

async function load() {
  if ($('refresh').disabled) return;
  $('refresh').disabled = true;
  $('refresh').textContent = '查價中…';
  try {
    const [snapshot, archive, library, members] = await Promise.all([
      loadDepth(), loadAuctionHistory().catch(() => null),
      fetch('../../crafting-leveling/auto-recipes.json', { signal: AbortSignal.timeout(8000) })
        .then(r => r.json()).then(gearRecipes).catch(() => new Map()),
      loadGuildSnapshot('artisans').catch(() => null),
    ]);
    recipes = library;
    roster = members;
    sources = marketSources(snapshot, archive);
    const { depth, record, latest } = sources;
    stats = new Map(catalog.map(item => [item.id, historyStats(record, item.id)]));
    $('stamp').replaceChildren(latest ? '台區 PvP 部落 · 官方行情 ' + formatTaipei(latest.updatedAt, true) + '（僅最低價）' : quoteLabel(depth),
      element('span', record ? '　七天 ' + stats.get(active.id).observed + ' 次快照' : '　歷史暫時無法讀取'));
    if (record) {
      const start = Math.min(...Object.values(record.items).map(([, points]) => points[0]?.[0] ?? Infinity));
      $('history-source').textContent = '歷史資料更新至 ' + formatTaipei(record.updatedAt, true)
        + (Number.isFinite(start) ? '，最早保留至 ' + hourLabel(start, false) + '。' : '。');
    } else $('history-source').textContent = '歷史行情讀取失敗，請稍後再試。';
    render();
    $('workspace').hidden = false;
    lastLoad = Date.now();
  } finally {
    $('refresh').disabled = false;
    $('refresh').textContent = '重新查價';
  }
}

for (const tab of tabs) tab.onclick = () => {
  spec = tab.dataset.spec;
  render();
  const url = new URL(location.href);
  url.searchParams.set('spec', spec);
  if (visible.length) url.searchParams.set('item', active.id);
  else url.searchParams.delete('item');
  history.replaceState(null, '', url);
};
$('unowned').onchange = render;
$('owned').onchange = () => { prefs(active.id).owned = $('owned').checked; save(); render(); };
$('picker').onchange = () => select(Number($('picker').value));
$('hour').oninput = readHour;
$('hour').onpointermove = event => {
  if (event.pointerType !== 'mouse' || event.buttons) return;
  $('hour').value = Math.floor(168 * event.offsetX / $('hour').clientWidth);
  readHour();
};
$('limit').oninput = () => {
  prefs(active.id).limit = $('limit').value;
  save();
  showBudget();
};
$('fee').oninput = () => {
  prefs(active.id).station = $('station').disabled ? undefined : $('station').checked;
  prefs(active.id).fee = $('fee').value;
  save();
  updateQuote();
};
$('station').onchange = () => { prefs(active.id).station = $('station').checked; save(); updateQuote(); };
$('refresh').onclick = load;
function refreshIfNeeded() {
  if (!document.hidden && Date.now() - lastLoad >= 15 * 60_000 && !document.activeElement.matches('input,select,textarea')) load();
}
document.addEventListener('visibilitychange', refreshIfNeeded);
setInterval(refreshIfNeeded, 60000);
load();
