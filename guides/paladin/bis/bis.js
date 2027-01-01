(() => {
  'use strict';

  // 清單與來源以 HTML 為準，停用腳本仍可查閱。
  const filters = document.querySelector('.filters');
  const { source, query, pre, missing } = filters.elements;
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
    const aliases = [...row.querySelectorAll('[title]')].map(node => node.title);
    const text = [row.textContent, ...aliases, id].join(' ').toLowerCase();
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
  // 舊分享連結仍可找到已改列備選的裝備。
  const previous = [...document.querySelectorAll('[data-previous-source]')]
    .find(note => note.dataset.previousSource === params.get('source'));
  if (previous) source.add(new Option(previous.dataset.previousSource + '（備選）', previous.dataset.previousSource));
  if (previous || origins.has(params.get('source'))) source.value = params.get('source');
  pre.checked = params.get('pre') === '1';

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
        row.hidden = !active || (pre.checked && !row.hasAttribute('data-pre')) || (source.value && origin !== source.value)
          || (missing.checked && checkbox.checked) || !text.includes(needle);
        if (!row.hidden) visible++;
      }
      section.hidden = visible === 0;
      progress.textContent = '已取得 ' + owned + ' / ' + items.length;
      progress.hidden = false;
      total += visible;
    }
    count.textContent = '顯示 ' + total + ' 件裝備';
    clear.hidden = spec === 'both' && !source.value && !pre.checked && !needle && !missing.checked;
    if (previous) previous.hidden = source.value !== previous.dataset.previousSource;
    empty.hidden = total !== 0 || previous?.hidden === false;
  }

  function selectSpec(next) {
    spec = next;
    const url = new URL(location.href);
    if (spec === 'both') url.searchParams.delete('spec');
    else url.searchParams.set('spec', spec);
    if (source.value) url.searchParams.set('source', source.value);
    else url.searchParams.delete('source');
    if (pre.checked) url.searchParams.set('pre', '1');
    else url.searchParams.delete('pre');
    if (location.protocol !== 'file:') history.replaceState(history.state, '', url);
    render();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => selectSpec(button.dataset.spec));
  }
  source.addEventListener('change', () => selectSpec(spec));
  pre.addEventListener('change', () => selectSpec(spec));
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

// 從已包含天賦和附魔的面板值起算。這裡的選取只用於試算，不會勾選 T1 清單。
(() => {
  'use strict';
  const plan = document.querySelector('#defense-plan');
  if (!plan) return;
  const { base, pieces } = plan.elements;
  const result = plan.querySelector('output');
  const bonus = plan.querySelector('.set-bonus');
  const target = 440;
  const signed = n => n > 0 ? '+' + n : n < 0 ? '−' + -n : '0';
  const choices = [...plan.querySelectorAll('[data-defense]')].map(row => {
    const name = row.querySelector('a').textContent;
    const use = document.createElement('input');
    use.type = 'checkbox';
    use.defaultChecked = !row.closest('[data-optional]');
    use.setAttribute('aria-label', '計入' + name);
    row.cells[0].prepend(use);
    const old = document.createElement('input');
    old.type = 'number';
    old.inputMode = 'numeric';
    old.min = '0';
    old.max = '99';
    old.required = true;
    old.defaultValue = row.cells[1].textContent;
    old.setAttribute('aria-label', name + '要扣除的原防禦');
    row.cells[1].replaceChildren(old);
    return { row, use, old };
  });

  function calculate() {
    let gain = 0;
    let added = 0;
    let stamina = 0;
    let armor = 0;
    for (const { row, use, old } of choices) {
      old.disabled = !use.checked;
      const delta = Number(row.dataset.defense) - old.valueAsNumber;
      row.cells[2].textContent = use.checked && old.validity.valid ? signed(delta) : '—';
      if (!use.checked) continue;
      if (row.hasAttribute('data-deathbone')) added++;
      gain += delta;
      stamina += Number(row.dataset.stamina);
      armor += Number(row.dataset.armor);
    }
    const worn = Number(pieces.value);
    const extra = worn < 2 && worn + added >= 2 ? 3 : 0;
    bonus.cells[2].textContent = signed(extra);
    gain += extra;
    if (!plan.checkValidity()) {
      result.textContent = '請填入有效的防禦點數';
      return;
    }
    const total = base.valueAsNumber + gain;
    const diff = total - target;
    const status = diff === 0 ? '剛好達標' : diff > 0 ? '超出 ' + diff + ' 點' : '還差 ' + -diff + ' 點';
    const summary = document.createElement('span');
    summary.textContent = base.value + (gain < 0 ? ' − ' : ' + ') + Math.abs(gain);
    const score = document.createElement('strong');
    score.textContent = total + ' / ' + target;
    const gap = document.createElement('span');
    gap.className = 'gap';
    gap.textContent = status;
    const side = document.createElement('small');
    side.textContent = '耐力 ' + signed(stamina) + ' · 血量 ' + signed(stamina * 15) + ' · 護甲 ' + signed(armor);
    result.classList.toggle('short', diff < 0);
    result.replaceChildren(summary, ' ', score, ' ', gap, ' ', side);
  }

  plan.querySelector('#clear-plan').addEventListener('click', () => {
    for (const { use } of choices) use.checked = false;
    calculate();
  });
  plan.addEventListener('input', calculate);
  plan.querySelector('#reset-plan').addEventListener('click', () => {
    plan.reset();
    calculate();
  });
  plan.addEventListener('submit', event => event.preventDefault());
  plan.querySelector('.defense-controls').hidden = false;
  plan.querySelector('.plan-help').hidden = false;
  calculate();
})();

// 留白代表不換，填 0 代表換下沒有防禦的裝備。試算不寫入 T1 進度。
(() => {
  'use strict';
  const form = document.querySelector('#gormak-plan');
  if (!form) return;
  const { base, bonus } = form.elements;
  const result = form.querySelector('output');
  const list = form.querySelector('.materials');
  const pieces = [...form.querySelectorAll('tbody tr:has(input)')].map(row => ({
    old: row.querySelector('input'),
    defense: Number(row.cells[1].textContent),
    points: Number(row.querySelector('th b').textContent),
    materials: [...row.querySelectorAll('.mats > span')].map(item =>
      [item.querySelector('[data-ah]').dataset.ah, Number(item.querySelector('.qty').textContent)]),
  }));

  function calculate() {
    const selected = pieces.filter(piece => piece.old.value !== '');
    const valid = form.checkValidity();
    result.hidden = !selected.length && valid;
    list.hidden = !valid || result.hidden;
    result.replaceChildren();
    if (result.hidden) return;
    if (!valid) {
      result.textContent = '請填入有效的防禦點數，減少的附魔與套裝效果請填負數。';
      return;
    }
    const materials = new Map();
    let gain = bonus.valueAsNumber;
    let points = 0;
    for (const piece of selected) {
      gain += piece.defense - piece.old.valueAsNumber;
      points += piece.points;
      for (const [name, amount] of piece.materials) {
        materials.set(name, (materials.get(name) ?? 0) + amount);
      }
    }
    const total = base.valueAsNumber + gain;
    const delta = document.createElement('strong');
    delta.textContent = '防禦 ' + (gain > 0 ? '+' : '') + gain;
    const status = document.createElement('span');
    status.className = 'gap';
    status.textContent = !base.value ? '填面板防禦可算缺口'
      : '換後 ' + total + ' / 440 · ' + (total < 440 ? '還差 ' + (440 - total) + ' 點' : '已達標');
    result.classList.toggle('short', total < 440);
    list.textContent = '合計用料　' + [...materials].map(([name, amount]) => name + ' ×' + amount).join('、');
    result.append(delta, ' ', status, ' ', '全換 ' + selected.length + ' 張圖需 ' + points + ' 點');
  }

  form.querySelector('.defense-controls button').addEventListener('click', () => {
    form.reset();
    calculate();
  });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('input', calculate);
  for (const field of form.querySelectorAll('.defense-controls, .note, table [hidden]')) field.hidden = false;
  calculate();
})();
