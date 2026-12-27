(() => {
  'use strict';

  // 清單與來源以 HTML 為準，停用腳本仍可查閱。
  const filters = document.querySelector('.filters');
  const { source, query, missing } = filters.elements;
  const buttons = [...filters.querySelectorAll('[data-spec]')];
  const clear = document.querySelector('#clear');
  const count = document.querySelector('#count');
  const saveNote = document.querySelector('#save-note');
  const empty = document.querySelector('.empty');
  const keyPrefix = 'wow-forever-professions:paladin-bis:p1:v1:';
  const params = new URLSearchParams(location.search);
  let spec = buttons.find(b => b.dataset.spec === params.get('spec'))?.dataset.spec ?? 'both';

  function storageError() {
    saveNote.textContent = '瀏覽器無法存取進度，勾選只在本頁有效';
  }

  function setupItem(row) {
    const item = row.querySelector('.item');
    const id = item.href.split('item=')[1];
    const raidStatus = document.querySelector(`[data-raid-id="${id}"]`);
    const origin = row.querySelector('b').textContent;
    const text = [row.textContent, item.title, id].join(' ').toLowerCase();
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.setAttribute('aria-label', '已取得' + item.textContent);
    const key = keyPrefix + id;
    try {
      checkbox.checked = localStorage.getItem(key) === '1';
    } catch {
      storageError();
    }
    checkbox.addEventListener('change', () => {
      try {
        if (checkbox.checked) localStorage.setItem(key, '1');
        else localStorage.removeItem(key);
      } catch {
        storageError();
      }
      render();
    });
    label.append(checkbox);
    row.append(label);
    return { row, origin, text, checkbox, raidStatus };
  }

  const groups = [...document.querySelectorAll('.gear-list')].map(section => ({
    section,
    progress: section.querySelector('.progress'),
    items: [...section.querySelectorAll('li')].map(setupItem),
  }));

  const origins = new Set(groups.flatMap(group => group.items.map(item => item.origin)));
  for (const name of origins) source.add(new Option(name, name));
  if (origins.has(params.get('source'))) source.value = params.get('source');

  function render() {
    const needle = query.value.trim().toLowerCase();
    let total = 0;
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.spec === spec));
    }
    for (const { section, progress, items } of groups) {
      const active = spec === 'both' || spec === section.id;
      let visible = 0;
      let owned = 0;
      for (const { row, origin, text, checkbox, raidStatus } of items) {
        if (checkbox.checked) owned++;
        if (raidStatus) raidStatus.hidden = !checkbox.checked;
        row.hidden = !active || (source.value && origin !== source.value)
          || (missing.checked && checkbox.checked) || !text.includes(needle);
        if (!row.hidden) visible++;
      }
      section.hidden = visible === 0;
      progress.textContent = '已取得 ' + owned + ' / ' + items.length;
      progress.hidden = false;
      total += visible;
    }
    count.textContent = '顯示 ' + total + ' 件裝備';
    clear.hidden = spec === 'both' && !source.value && !needle && !missing.checked;
    empty.hidden = total !== 0;
  }

  function selectSpec(next) {
    spec = next;
    const url = new URL(location.href);
    if (spec === 'both') url.searchParams.delete('spec');
    else url.searchParams.set('spec', spec);
    if (source.value) url.searchParams.set('source', source.value);
    else url.searchParams.delete('source');
    if (location.protocol !== 'file:') history.replaceState(history.state, '', url);
    render();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => selectSpec(button.dataset.spec));
  }
  source.addEventListener('change', () => selectSpec(spec));
  query.addEventListener('input', render);
  missing.addEventListener('change', render);
  filters.addEventListener('submit', event => event.preventDefault());
  clear.addEventListener('click', () => {
    filters.reset();
    selectSpec('both');
    buttons[0].focus({ preventScroll: true });
  });
  filters.hidden = false;
  saveNote.hidden = false;
  render();
})();
