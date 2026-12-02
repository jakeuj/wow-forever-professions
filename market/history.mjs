export const auctionDataUrl = 'https://raw.githubusercontent.com/jakeuj/wow-forever-professions/refs/heads/auction-data/';

export async function loadAuctionHistory() {
  // Local previews can point at a test snapshot.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const fixture = local && new URLSearchParams(location.search).get('auctions');
  const response = await fetch(fixture || auctionDataUrl + 'auctions.json', { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`官方行情讀取失敗（${response.status}）`);
  return response.json();
}
