export function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function table(headings, rows) {
  const box = element('div');
  box.className = 'tool-table';
  const grid = element('table');
  const head = grid.createTHead().insertRow();
  for (const label of headings) {
    const cell = element('th', label);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = grid.createTBody();
  for (const cells of rows) {
    const row = body.insertRow();
    for (const cell of cells) row.insertCell().append(cell);
  }
  box.append(grid);
  return box;
}

export function link(text, url) {
  const anchor = element('a', text);
  anchor.href = url;
  anchor.className = 'text-link';
  return anchor;
}

export function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

export function saveLocal(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); }
  catch { /* The form works for the current visit. */ }
}

export function shoppingText(title, rows) {
  const quantities = new Map();
  for (const { name, quantity } of rows) {
    if (!name || /[\^;"\r\n]/u.test(name)) continue;
    const count = Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 0;
    quantities.set(name, (quantities.get(name) || 0) + count);
  }
  const terms = [...quantities].map(([name, quantity]) => {
    const exact = `"${name}"`;
    if (!quantity || !Number.isSafeInteger(quantity)) return exact;
    // Auctionator stores quantity after ten filter fields, the tier marker, and expansion.
    return [exact, ...Array(10).fill(''), '#', '', quantity].join(';');
  });
  return terms.length ? [title, ...terms].join('^') : '';
}

export function copyButton(label, text) {
  const button = element('button', label);
  button.type = 'button';
  button.className = 'button-compact';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(typeof text === 'function' ? text() : text);
      button.textContent = '已複製';
    } catch {
      const field = element('textarea');
      field.readOnly = true;
      field.value = typeof text === 'function' ? text() : text;
      button.replaceWith(field);
      field.select();
    }
  });
  return button;
}

export function shoppingButtons(title, rows) {
  const box = element('div');
  box.className = 'tool-actions';
  if (rows.length) {
    const text = shoppingText(title, rows);
    if (text) box.append(copyButton('複製拍賣小幫手清單', text));
    box.append(copyButton('複製含數量清單', rows.map(row => `${row.name} × ${row.quantity}`).join('\n')));
  }
  return box;
}

export function numericItems(text) {
  const items = new Map();
  for (const token of text.trim().split(/[\n,，]+/u).filter(Boolean)) {
    const pair = token.trim().match(/^(\d+)\s*[:：×x\s]\s*(\d+)$/u);
    if (!pair || !pair.slice(1).every(value => Number.isSafeInteger(Number(value)) && Number(value) > 0)) {
      throw new Error('每列填「物品 ID：數量」，例如 12359：20。');
    }
    const id = Number(pair[1]);
    const count = Number(pair[2]) + (items.get(id) || 0);
    if (!Number.isSafeInteger(count)) throw new Error('數量過大。');
    items.set(id, count);
  }
  return items;
}

export function itemNameButton(item, notify) {
  const name = document.createElement('button');
  name.type = 'button';
  name.className = `mk-name q${item.quality ?? 1}`;
  name.textContent = item.name;
  name.title = `複製「${item.name}」`;
  name.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(item.name);
      notify(`已複製「${item.name}」，到拍賣場搜尋欄貼上`);
    } catch {
      notify(`無法自動複製，請手動選取「${item.name}」`);
    }
  });
  return name;
}

export function showToast() {
  const toast = element('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  document.body.append(toast);
  let timer;
  return message => {
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('visible'), 3200);
  };
}
