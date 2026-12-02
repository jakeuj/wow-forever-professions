export const FAV_KEY = 'wfp.market.favorites';

export function parseFavoriteIds(text) {
  return [...new Set(String(text ?? '').split(/[.,\s]+/).map(Number)
    .filter(id => Number.isInteger(id) && id > 0))].slice(0, 500);
}

export function readFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    return Array.isArray(stored) ? parseFavoriteIds(stored.join('.')) : [];
  } catch {
    return [];
  }
}
