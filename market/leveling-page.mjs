import { readFavorites } from './favorites.mjs';
import { loadAuctionHistory } from './history.mjs';
import { vendorSellPrices } from './gear-cost.mjs';
import { mountLevelingPanel } from './leveling-panel.mjs?v=20261202-navigation';
import { scanRequest } from './page-data.mjs';

try {
  const [record, { data, names }] = await Promise.all([
    loadAuctionHistory().catch(() => null),
    scanRequest,
  ]);
  mountLevelingPanel(record, names, readFavorites, vendorSellPrices(data));
} catch {
  document.querySelector('#leveling-status').textContent = '物品資料暫時無法讀取，請重新整理頁面。';
}
