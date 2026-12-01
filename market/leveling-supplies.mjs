import { crates, names as crateNames, payouts } from '../waylaid/data.mjs';
import { writs } from '../waylaid/writs.mjs';
import { take } from '../waylaid/optimizer.mjs';

// Suggested travel ranges, not quest requirements. A chosen destination overrides this filter.
export const zones = {
  '荊棘谷': [30, 50], '塵泥沼澤': [35, 45], '大河林地': [35, 45], '荒蕪之地': [35, 45],
  '悲傷沼澤': [35, 45], '阿拉希高地': [30, 40], '淒涼之地': [30, 40], '奧特蘭克山脈': [30, 40],
  '菲拉斯': [40, 50], '塔納利斯': [40, 50], '辛特蘭': [40, 52], '灼熱峽谷': [45, 52],
  '艾薩拉': [45, 55], '詛咒之地': [45, 55], '安戈洛環形山': [48, 55], '費伍德森林': [48, 55],
  '燃燒平原': [50, 60], '西瘟疫之地': [50, 60], '冬泉谷': [55, 60], '東瘟疫之地': [55, 60],
  '希利蘇斯': [55, 60], '月光林地': [55, 60], '逆風小徑': [55, 60], '海加爾山': [55, 60],
  '千針石林': [25, 35], '梣谷': [18, 30], '石爪山脈': [15, 27], '希爾斯布萊德丘陵': [20, 30],
  '暮色森林': [20, 30], '濕地': [20, 30],
};

export function supplyOptions({ level, zone, held, pick, nameOf, done = [], money = Infinity }) {
  const line = (id, quantity, bound = false) => {
    const owned = Math.min(held(id), quantity);
    const need = quantity - owned;
    const quote = pick(id);
    if (need && (bound || quote.depthUnknown || quote.unreadable)) return null;
    const fill = take(quote.ladder, 0, need);
    return fill && { id, name: nameOf(id), quantity: need, owned, cost: fill.cost, limit: fill.top, at: quote.at, source: quote.source };
  };
  const compare = (a, b) => a.per100 - b.per100 || a.cost - b.cost || a.id - b.id;
  const boxes = [];
  for (const [id, tier, quality, required, bundles] of crates) {
    if (required > level) continue;
    const box = line(id, 1);
    if (!box) continue;
    const material = bundles.map(([item, qty]) => line(item, qty)).filter(Boolean).sort((a, b) => a.cost - b.cost)[0];
    if (!material) continue;
    const [points, refund] = payouts[tier][quality - 1];
    const cost = box.cost + material.cost;
    if (cost <= money) boxes.push({ id, name: crateNames.get(id), cost, points, refund,
      per100: Math.max(0, cost - refund) * 100 / points, lines: [box, material] });
  }
  const orders = [];
  for (const [id, item, count, points, destination, bound] of writs) {
    if (!destination || done.includes(id)) continue;
    if (zone ? zone !== destination : !zones[destination] || level < zones[destination][0] || level > zones[destination][1]) continue;
    const order = line(id, 1);
    const material = line(item, count, bound);
    if (!order || !material) continue;
    const cost = order.cost + material.cost;
    if (cost <= money) orders.push({ id, name: nameOf(id), cost, points, per100: cost * 100 / points,
      zone: destination, lines: [order, material] });
  }
  return { crates: boxes.sort(compare).slice(0, 3), writs: orders.sort(compare).slice(0, 3),
    note: '木箱扣交付退費，按每 100 商人貢獻點排序。令狀按每 100 聲望排序，每種每天一次。自有物按本次支出 0 計。' };
}
