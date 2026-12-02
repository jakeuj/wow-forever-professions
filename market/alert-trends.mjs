import { quantile } from './leveling-brief.mjs';
import { priceAt } from './model.mjs';

const hourMs = 3_600_000;
const taipeiDay = hour => Math.floor((hour + 8) / 24);
const taipeiHour = hour => (hour + 8) % 24;
const sorted = values => values.filter(value => value > 0).sort((a, b) => a - b);
const middle = (values, minimum) => {
  const prices = sorted(values);
  return prices.length >= minimum ? quantile(prices, 0.5) : null;
};

function fitsMove(current, reference, direction) {
  return current > 0 && reference > 0
    && direction * (current - reference) >= Math.max(500, 0.25 * reference);
}

function seasonalObservations(item, days, anchor) {
  const slot = Math.floor(taipeiHour(anchor) / 6);
  const observations = [];
  for (const [day, rows] of days) {
    if (rows.length < 18) continue;
    const values = rows.map(row => [taipeiHour(row.hour), item(row)?.price]);
    const median = middle(values.map(([, price]) => price), 12);
    if (!median) continue;
    const ratios = [0, 1, 2, 3].map(index => {
      const price = middle(values.filter(([hour]) => Math.floor(hour / 6) === index).map(([, price]) => price), 4);
      return price ? price / median : null;
    });
    if (ratios[slot] !== null) observations.push({ day, ratios });
  }

  const week = observations.filter(({ day }) => day >= taipeiDay(anchor) - 7);
  const nextSlotWith = compare => week.length === 7
    ? [1, 2, 3].map(offset => (slot + offset) % 4)
      .find(next => week.filter(({ ratios }) => ratios[next] && compare(ratios[next], ratios[slot])).length >= 5)
    : undefined;
  const cheaper = nextSlotWith((next, current) => next <= current * 0.9);
  const dearer = nextSlotWith((next, current) => next >= current * 1.1);
  const anchorDay = taipeiDay(anchor);
  const weekday = observations.filter(({ day }) => (anchorDay - day) % 7 === 0);
  const weekdayNormal = observations.length >= 21 && weekday.length >= 3
    ? middle(weekday.map(({ ratios }) => ratios[slot]), 3) : null;
  return { cheaperHour: cheaper === undefined ? null : cheaper * 6,
    dearerHour: dearer === undefined ? null : dearer * 6, weekdayNormal };
}

// Only actual official hourly samples count. Folded daily lows and missing hours are never filled in.
export function summarizeAlertTrends(record, snapshots, anchor = record.hours.at(-1)) {
  if (!record.hours.includes(anchor)) throw new Error('找不到指定的官方行情小時');
  const recorded = new Set(record.hours);
  const days = new Map();
  const byHour = new Map();
  const firstDay = taipeiDay(anchor) - 21;
  for (const row of snapshots) {
    if (!Number.isSafeInteger(row?.hour) || row.hour > anchor || taipeiDay(row.hour) < firstDay || !row.items) continue;
    byHour.set(row.hour, row);
    const day = taipeiDay(row.hour);
    if (day >= taipeiDay(anchor)) continue;
    if (!days.has(day)) days.set(day, new Map());
    days.get(day).set(row.hour, row);
  }
  const completeDays = [...days].sort(([a], [b]) => a - b).map(([day, rows]) => [day, [...rows.values()]]);
  const latest = byHour.get(anchor);
  if (!latest || Math.floor(Date.parse(latest.at) / hourMs) !== anchor) throw new Error('缺同一輪官方材料價量');
  const currentHours = Array.from({ length: 6 }, (_, index) => anchor - 5 + index);
  const previousHours = currentHours.map(hour => hour - 24);
  const historyHours = record.hours.filter(hour => hour >= record.hourlyFrom && hour < anchor && hour >= anchor - 168);
  const commodityHours = [...byHour.keys()].filter(hour => hour < anchor && hour >= anchor - 168);
  const items = {};

  for (const [id, [, series]] of Object.entries(record.items)) {
    const commodity = Object.hasOwn(latest.items, id);
    if (!commodity && !(priceAt(series, anchor) > 0)) continue;
    const stack = row => {
      const value = row?.items[id];
      return value ? { price: value[1] >= 20 ? value[2] : null, low: value[0], units: value[1] } : null;
    };
    const read = commodity
      ? hour => stack(byHour.get(hour))
      : hour => recorded.has(hour) && hour >= record.hourlyFrom
        ? { price: priceAt(series, hour), low: priceAt(series, hour) } : null;
    const prices = [];
    const minimums = [];
    const dayPrices = new Map();
    for (const hour of commodity ? commodityHours : historyHours) {
      const sample = read(hour);
      if (sample?.low > 0) minimums.push(sample.low);
      if (!(sample?.price > 0)) continue;
      const day = taipeiDay(hour);
      prices.push(sample.price);
      if (!dayPrices.has(day)) dayPrices.set(day, []);
      dayPrices.get(day).push(sample.price);
    }
    const daily = [...dayPrices].sort(([a], [b]) => a - b).map(([, values]) => middle(values, 3)).filter(Boolean);
    const baseline = daily.length >= 5 && prices.length >= 24 ? sorted(daily) : [];
    const recent = middle(currentHours.map(hour => read(hour)?.price), 5);
    const prior = middle(previousHours.map(hour => read(hour)?.price), 5);
    const current = read(anchor);
    const before = read(anchor - 1);
    const confirmed = direction => fitsMove(current?.price, prior, direction) && fitsMove(recent, prior, direction);
    const rising = confirmed(1);
    const falling = confirmed(-1);
    const movement = rising ? 'rise' : falling ? 'fall' : commodity && recent
      && Math.abs((current?.price ?? recent) / recent - 1) >= 0.5
      && Math.abs((current?.price ?? recent) - recent) >= 500 ? 'spike' : null;
    const priorSupply = middle(previousHours.map(hour => read(hour)?.units), 5);
    const recentSupply = middle(currentHours.map(hour => read(hour)?.units), 5);
    const supply = priorSupply && recentSupply ? recentSupply / priorSupply - 1 : null;
    const lastDays = [3, 2, 1].map(offset => middle(dayPrices.get(taipeiDay(anchor) - offset) ?? [], 3));
    const down = lastDays.every(Boolean) && lastDays[0] > lastDays[1] && lastDays[1] > lastDays[2]
      && lastDays[2] <= lastDays[0] * 0.85;
    const rebound = before?.price > 0 && current?.price >= before.price * 1.10;
    const prevObserved = Array.from({ length: 12 }, (_, index) => anchor - index - 1)
      .filter(hour => commodity ? byHour.has(hour) : recorded.has(hour) && hour >= record.hourlyFrom);
    const relisted = prevObserved.length >= 10 && prevObserved.every(hour => !read(hour)?.low);
    const common = baseline.length > 0;
    const seasonal = commodity && (movement || down)
      ? seasonalObservations(stack, completeDays, anchor) : {};
    const median = quantile(baseline, 0.5);
    const weekdayExpected = median && seasonal.weekdayNormal ? median * seasonal.weekdayNormal : null;

    items[id] = { low: common ? quantile(baseline, 0.25) : null, median,
      high: common ? quantile(baseline, 0.75) : null, materialLow: minimums.length >= 24
        ? quantile(sorted(minimums), 0.25) : null,
      commodity, movement, down, rebound, relisted, current: current?.price ?? null, prior, supply,
      cheaperHour: seasonal.cheaperHour ?? null, dearerHour: seasonal.dearerHour ?? null,
      weekdayNormal: Boolean(weekdayExpected && current?.price && Math.abs(current.price / weekdayExpected - 1) <= 0.10) };
  }
  return { schema: 1, region: record.region, ruleset: record.ruleset, house: record.house,
    updatedAt: latest.at, items };
}
