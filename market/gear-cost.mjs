import { money } from './quotes.mjs';

export function gearCost(price, vendorSell) {
  const buyoutCopper = Number.isSafeInteger(price) && price > 0 ? price : null;
  const vendorSellCopper = Number.isSafeInteger(vendorSell) && vendorSell >= 0 ? vendorSell : null;
  return { buyoutCopper, vendorSellCopper,
    netCostCopper: buyoutCopper === null || vendorSellCopper === null ? null : buyoutCopper - vendorSellCopper };
}

export function vendorSellPrices({ fields, items }) {
  const id = fields.indexOf('id');
  const value = fields.indexOf('vendorSellCopper');
  return value < 0 ? new Map() : new Map(items.map(row => [row[id], row[value] ?? null]));
}

export function gearCostText({ buyoutCopper, vendorSellCopper, netCostCopper, low, bonus }) {
  const amount = (value, fallback) => value === null ? fallback : money(value);
  const observation = buyoutCopper === null && low > 0
    ? '（' + (bonus?.length ? '底名最低 ' : '快照最低 ') + money(low) + '）' : '';
  return 'AH 一口價 ' + amount(buyoutCopper, '待確認掛單') + observation
    + ' · 商人回收價 ' + amount(vendorSellCopper, '待查')
    + ' · 使用淨成本 ' + amount(netCostCopper, '待查');
}
