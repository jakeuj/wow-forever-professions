import { buyFromDepth, currentDepth, loadDepth, loadItemData, money, quoteLabel } from '../market/quotes.mjs';
import { copyButton, element, link, readLocal, saveLocal, shoppingButtons, table } from '../market/tools.mjs';
import { groups, mergeItems, raidPresets, verifyPlan } from './model.mjs';

const planner = document.querySelector('#raid-planner');
const listPanel = document.querySelector('#raid-list-panel');
const editButton = document.querySelector('#raid-edit');
const editor = document.querySelector('#raid-editor');
const editorPanel = document.querySelector('#raid-editor-panel');
const editorStatus = document.querySelector('#raid-editor-status');
const roleForm = document.querySelector('#raid-role');
const roleSelect = roleForm.elements.role;
const status = document.querySelector('#raid-status');
const checklistTitle = document.querySelector('#raid-checklist-title');
const list = document.querySelector('#raid-checklist');
const quote = document.querySelector('#raid-quote');
const share = document.querySelector('#raid-share');
const presetButtons = document.querySelectorAll('#raid-presets [data-raid-preset]');
const presetContents = Object.fromEntries(Object.entries(raidPresets).map(([preset, data]) =>
  [preset, JSON.stringify(verifyPlan(data))]));
const itemCatalog = loadItemData({ signal: AbortSignal.timeout(5000) })
  .then(({ names }) => names)
  .catch(() => new Map())
  .then(items => {
    const ids = new Map();
    for (const [id, name] of items) ids.set(name, ids.has(name) ? null : id);
    return { items, ids };
  });
let plan;
let key;
let done;
let depth;
let submittedFields;

function parseGroup(text, { items, ids }, savedNames) {
  return text.split('\n').flatMap((row, index) => {
    if (!row.trim()) return [];
    const pair = row.match(/^(.+?)\s*[:：×]\s*(\d+)\s*$/u);
    if (!pair) throw new Error(`第 ${index + 1} 列請填「物品名稱：數量」，例如 13446：5。`);
    const name = pair[1].trim();
    const id = /^\d{1,9}$/u.test(name) ? Number(name) : ids.get(name) || null;
    const itemName = id ? items.get(id) || savedNames.get(id) || `物品 ${id}` : name;
    return [{ id, name: itemName, quantity: Number(pair[2]) }];
  });
}

function roleItems() {
  const role = roleSelect.value;
  return { rows: mergeItems([...plan.common, ...plan[role]]), checked: new Set(done[role] || []) };
}

function renderQuote() {
  const { rows, checked } = roleItems();
  const needed = rows.filter(row => !checked.has(row.id || row.name));
  if (!needed.length) {
    quote.replaceChildren(element('p', '這個職責的物品已經備妥。'));
    return;
  }
  if (depth === undefined) {
    quote.replaceChildren(element('p', '正在讀取拍賣行情…'));
    return;
  }
  const snapshot = currentDepth(depth);
  quote.replaceChildren(element('p', quoteLabel(snapshot)));
  const estimates = needed.map(row => ({
    ...row, estimate: row.id ? buyFromDepth(snapshot, row.id, row.quantity) : null,
  }));
  if (snapshot) {
    const complete = estimates.every(row => row.estimate && !row.estimate.missing);
    const total = estimates.reduce((sum, row) => sum + (row.estimate?.spent || 0), 0);
    quote.append(element('p', `${complete ? '缺料預估總價' : '缺料已知小計'} ${money(total)}`));
  }
  quote.append(table(['待補物品', '需求', '可買', '已知價格'], estimates.map(row => [
    row.id ? link(row.name, `../market/bulk/?item=${row.id}`) : row.name, row.quantity,
    row.estimate && !row.estimate.unknown ? row.estimate.bought : '待查',
    row.estimate?.spent ? money(row.estimate.spent) : '—',
  ])));
  quote.append(shoppingButtons('團本備戰', needed.filter(row => !row.name.startsWith('物品 '))));
}

function render() {
  const role = roleSelect.value;
  const { rows, checked } = roleItems();
  const checklist = element('ul');
  checklist.className = 'tool-steps';
  for (const item of rows) {
    const row = element('li');
    const label = element('label');
    const control = element('input');
    const id = item.id || item.name;
    control.type = 'checkbox';
    control.checked = checked.has(id);
    control.addEventListener('change', () => {
      if (control.checked) checked.add(id);
      else checked.delete(id);
      done[role] = [...checked];
      saveLocal(key, done);
      renderQuote();
    });
    label.append(control, `${item.name} × ${item.quantity}`);
    row.append(label);
    checklist.append(row);
  }
  list.replaceChildren(rows.length ? checklist : element('p', '這個職責沒有待辦項目。'));
  renderQuote();
}

function load(data, { updateUrl = false } = {}) {
  const nextPlan = verifyPlan(data);
  const contents = JSON.stringify(nextPlan);
  const url = new URL(location.href);
  url.hash = `plan=${encodeURIComponent(contents)}`;
  if (url.href.length > 12000) throw new Error('清單連結過長，請減少品項或縮短名稱。');
  if (updateUrl) {
    history.replaceState(null, '', url);
    status.textContent = '';
  }
  plan = nextPlan;
  key = `dawnblade.raid.v1:${contents}`;
  done = readLocal(key, {});
  if (['tank', 'healer', 'damage'].includes(done.role)) roleSelect.value = done.role;
  for (const button of presetButtons) {
    button.setAttribute('aria-pressed', String(presetContents[button.dataset.raidPreset] === contents));
  }
  checklistTitle.textContent = plan.title;
  share.replaceChildren(copyButton('複製分享連結', url.href));
  render();
}

function clearEditorStatus() {
  submittedFields = null;
  editorStatus.textContent = '';
}

function showChecklist(focusTarget) {
  clearEditorStatus();
  editorPanel.hidden = true;
  listPanel.hidden = false;
  focusTarget.focus();
}

editButton.addEventListener('click', () => {
  editor.elements.title.value = plan.title;
  for (const group of groups) {
    editor.elements[group].value = plan[group].map(item =>
      `${item.id || item.name}：${item.quantity}`).join('\n');
  }
  listPanel.hidden = true;
  editorPanel.hidden = false;
  document.querySelector('#raid-editor-title').focus();
});
document.querySelector('#raid-cancel').addEventListener('click', () => showChecklist(editButton));

roleForm.addEventListener('change', () => {
  done.role = roleSelect.value;
  saveLocal(key, done);
  render();
});
editor.addEventListener('input', clearEditorStatus);
editor.addEventListener('reset', () => {
  clearEditorStatus();
  editor.elements.title.focus();
});
editor.addEventListener('submit', async event => {
  event.preventDefault();
  const fields = new FormData(editor);
  submittedFields = fields;
  editorStatus.textContent = '正在讀取物品資料…';
  const catalog = await itemCatalog;
  if (submittedFields !== fields) return;
  try {
    const title = fields.get('title').trim();
    if (!title) throw new Error('請填寫清單名稱。');
    const savedNames = new Map(groups.flatMap(group => plan[group].map(item => [item.id, item.name])));
    const data = Object.fromEntries(groups.map(group => {
      try {
        return [group, parseGroup(fields.get(group), catalog, savedNames)];
      } catch (error) {
        throw new Error(`${editor.elements[group].labels[0].textContent.trim()} ${error.message}`);
      }
    }));
    load({ schema: 1, title, ...data }, { updateUrl: true });
    showChecklist(checklistTitle);
  } catch (error) {
    editorStatus.textContent = error.message;
    editorStatus.focus();
  }
});
for (const button of presetButtons) {
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true' && !status.textContent) return;
    load(raidPresets[button.dataset.raidPreset], { updateUrl: true });
  });
}

if (location.hash.startsWith('#plan=')) {
  try {
    load(JSON.parse(decodeURIComponent(location.hash.slice(6))));
  } catch {
    status.textContent = '無法載入分享清單，已顯示奧妮克希亞物資。';
  }
}
if (!plan) load(raidPresets.onyxia);
document.querySelector('#raid-fallback').hidden = true;
planner.hidden = false;

loadDepth().then(snapshot => {
  depth = snapshot;
  renderQuote();
});
