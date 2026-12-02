import { loadDepth, loadItemData } from './quotes.mjs';

// Keep one request per data source for each tool visit.
export const depthRequest = loadDepth();
export const scanRequest = loadItemData({ cache: 'no-cache' });
