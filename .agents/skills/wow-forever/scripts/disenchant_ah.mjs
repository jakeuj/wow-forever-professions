import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { guildDataOrigin } from '../../../../guild/data-source.mjs';
import { rankDisenchants, recentMaterialPrices } from '../../../../market/disenchant.mjs';
import { auctionDataUrl } from '../../../../market/history.mjs';
import { currentDepth, money, quoteLabel } from '../../../../market/quotes.mjs';

function goldLimit(input) {
  if (input === undefined) return Infinity;
  const copper = Math.round(Number(input) * 10000);
  if (!/^\d+(?:\.\d{1,4})?$/.test(input) || !Number.isSafeInteger(copper)) {
    throw new Error('金額請填非負數，最多四位小數。');
  }
  return copper;
}

async function getSnapshot(local, root) {
  if (local) {
    const args = [fileURLToPath(new URL('./disenchant_scan.py', import.meta.url))];
    if (root) args.push('--root', root);
    return JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', args, {
      encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    }));
  }
  if (root) throw new Error('--root 須搭配 --local。');
  const response = await fetch(guildDataOrigin + '/market-depth.json', { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('無法取得部落行情。');
  return response.json();
}

// Official hourly record on the auction-data branch, used to cap materials at their recent typical price.
async function getRecent(catalog) {
  try {
    const response = await fetch(auctionDataUrl + 'auctions.json', { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(String(response.status));
    return recentMaterialPrices(await response.json(), catalog);
  } catch {
    return null;
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    local: { type: 'boolean' }, root: { type: 'string' }, top: { type: 'string' },
    below: { type: 'string' }, budget: { type: 'string' },
    'min-profit': { type: 'string', default: '1' },
    skip: { type: 'string', multiple: true, default: [] },
  } });
  const ceiling = goldLimit(values.below);
  const budget = goldLimit(values.budget);
  const minProfit = goldLimit(values['min-profit']);
  const top = values.top === undefined ? Infinity : Number(values.top);
  if (values.top !== undefined && (!Number.isSafeInteger(top) || top < 1)) throw new Error('--top 請填正整數。');
  const snapshot = await getSnapshot(values.local, values.root);
  if (!currentDepth(snapshot)) throw new Error(quoteLabel(snapshot) + '，需要三小時內的部落快照。');
  const catalog = JSON.parse(await readFile(new URL('../../../../market/disenchant.json', import.meta.url)));
  const recent = await getRecent(catalog);
  const ranked = rankDisenchants(catalog, snapshot.depth, 'sale', recent ?? {});
  const threshold = minProfit ? `每件期望淨利至少 ${minProfit / 10000} 金` : '所有正價差';
  console.log(quoteLabel(snapshot) + '｜' + threshold + '｜假設材料按估價售出，扣 5% 拍賣費。回本率只計分解結果的機率。'
    + (recent ? '材料取現價與近七天部落最低價中位數的較低者。' : '近七天行情讀取失敗，材料按現價估，單張高價掛單可能撐高估值。'));
  let spent = 0;
  let expectedSpread = 0;
  let matches = 0;
  for (const item of ranked) {
    if (item.spread <= 0 || item.spread < minProfit) break;
    if (item.price >= ceiling || values.skip.includes(item.name)) continue;
    const quantity = Math.min(item.count ?? 1, Math.floor((budget - spent) / item.price));
    if (!quantity) continue;
    const stock = item.count == null ? `該價件數未知（共掛 ${snapshot.listedTotals[item.id]} 件）` : `該價 ${item.count} 件`;
    console.log(`${item.name}｜最低一口價 ${money(item.price)}｜${stock}｜每件期望值 ${money(item.value)}｜每件期望淨利 +${money(item.spread)}｜回本率 ${(item.breakEvenRate * 100).toFixed(1)}%`
      + (budget < Infinity ? `｜預算可買 ${quantity} 件` : ''));
    spent += quantity * item.price;
    expectedSpread += quantity * item.spread;
    matches++;
    if (matches >= top) break;
  }
  if (!matches) console.log('這輪沒有達標的分解買點。');
  else if (budget < Infinity) console.log(`合計 ${money(spent)}｜預期價差 +${money(expectedSpread)}`);
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
