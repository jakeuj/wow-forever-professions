export const groups = ['common', 'tank', 'healer', 'damage'];

const basicSupplies = [
  { id: 14530, name: '厚符文布繃帶', quantity: 10 },
  { id: 13446, name: '極效治療藥水', quantity: 5 },
];
const manaSupplies = [{ id: 13444, name: '極效法力藥水', quantity: 10 }];

export const raidPresets = {
  onyxia: {
    schema: 1,
    title: '奧妮克希亞基本物資',
    common: [...basicSupplies, { id: 13457, name: '強效火焰防護藥水', quantity: 5 }],
    tank: [{ id: 13457, name: '強效火焰防護藥水', quantity: 3 }],
    healer: manaSupplies,
    damage: [],
  },
  hyjal: {
    schema: 1,
    title: '海加爾兩本基本物資',
    common: basicSupplies,
    tank: [],
    healer: manaSupplies,
    damage: [],
  },
};

export function mergeItems(rows) {
  const items = new Map();
  for (const row of rows) {
    const stored = items.get(row.id || row.name);
    items.set(row.id || row.name, { ...row, quantity: row.quantity + (stored?.quantity || 0) });
  }
  return [...items.values()];
}

export function verifyPlan(data) {
  const title = data?.title;
  if (data?.schema !== 1 || typeof title !== 'string' || !title.trim() || title.length > 60) {
    throw new Error('分享連結的清單格式有誤。');
  }
  const plan = { schema: 1, title };
  for (const group of groups) {
    const rows = data[group];
    if (!Array.isArray(rows) || rows.length > 20) throw new Error('每組最多可放 20 個品項。');
    if (rows.some(row => !row || typeof row.name !== 'string' || !row.name.trim()
      || row.name.length > 75 || /[\r\n]/u.test(row.name) || (row.id !== null && (!Number.isSafeInteger(row.id) || row.id <= 0))
      || !Number.isSafeInteger(row.quantity) || row.quantity < 1 || row.quantity > 9999)) {
      throw new Error('有品項的名稱或數量有誤。');
    }
    plan[group] = rows.map(({ id, name, quantity }) => ({ id, name, quantity }));
  }
  if (!groups.some(group => plan[group].length)) throw new Error('請至少加入一項備戰物品。');
  return plan;
}
