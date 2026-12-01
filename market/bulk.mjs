import { buyFromDepth, currentDepth, money, quoteLabel } from './quotes.mjs';
import { element, shoppingButtons, table } from './tools.mjs';
import { depthRequest, scanRequest } from './page-data.mjs';

const form = document.querySelector('#bulk-form');
const status = document.querySelector('#bulk-status');
const result = document.querySelector('#bulk-result');
const list = document.querySelector('#bulk-items');
const input = form.elements.namedItem('item');
const suggestionLimit = 50;
const linkedItem = new URLSearchParams(location.search).get('item');
if (/^\d+$/u.test(linkedItem) && !input.value) input.value = linkedItem;

const items = await scanRequest.then(scan => scan.names).catch(() => new Map());
const labels = new Map();
const uniqueNames = new Map();
for (const [id, name] of items) {
  labels.set(`${name} · ${id}`, id);
  uniqueNames.set(name, uniqueNames.has(name) ? null : id);
}

function updateSuggestions() {
  const query = input.value.trim().toLowerCase();
  const options = [];
  for (const label of labels.keys()) {
    if (!label.toLowerCase().includes(query)) continue;
    options.push(new Option(label, label));
    if (options.length === suggestionLimit) break;
  }
  list.replaceChildren(...options);
}

input.addEventListener('focus', updateSuggestions);
input.addEventListener('input', updateSuggestions);
if (document.activeElement === input) updateSuggestions();

const depth = await depthRequest;
status.textContent = quoteLabel(currentDepth(depth));
form.addEventListener('submit', event => {
  event.preventDefault();
  const query = input.value.trim();
  const id = labels.get(query) || (/^\d+$/u.test(query) ? Number(query) : uniqueNames.get(query));
  if (!id) {
    const message = uniqueNames.has(query) ? '有多個同名物品，請選擇含 ID 的項目，或直接輸入物品 ID。' : '請選一個搜尋結果，或輸入物品 ID。';
    result.replaceChildren(element('p', message));
    return;
  }
  const snapshot = currentDepth(depth);
  status.textContent = quoteLabel(snapshot);
  const name = items.get(id) || `物品 ${id}`;
  const quantity = form.elements.amount.valueAsNumber;
  const quote = buyFromDepth(snapshot, id, quantity);
  const summary = quote.unknown ? '目前無法確認價格或在售量。' : [
    `可買 ${quote.bought} 件 · 缺 ${quote.missing} 件`,
    `總價 ${money(quote.spent)}`,
    quote.bought ? `均價 ${money(quote.spent / quote.bought)}` : '',
  ].filter(Boolean).join(' · ');
  result.replaceChildren(element('p', `${name} × ${quantity} · ${summary}`));
  if (quote.tiers.length) result.append(table(['單價', '採買件數'], quote.tiers.map(tier => [money(tier.price), tier.units])));
  result.append(shoppingButtons('批量採買', [{ name, quantity }]));
});
form.querySelector('[type="submit"]').disabled = false;
if (linkedItem === input.value && /^\d+$/u.test(linkedItem)) form.requestSubmit();
