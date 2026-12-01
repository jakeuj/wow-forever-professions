import { loadDepth, loadItemData } from './quotes.mjs';

// The three market panels quote the same snapshot for this page visit.
export const depthRequest = loadDepth();
export const scanRequest = loadItemData({ cache: 'no-cache' });
