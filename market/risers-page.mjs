import { loadAuctionHistory } from './history.mjs';
import { depthRequest, scanRequest } from './page-data.mjs';
import { mountRisersPanel } from './risers-panel.mjs?v=20261202-navigation';
import { showToast } from './tools.mjs';

mountRisersPanel(document.querySelector('#risers'), {
  loadRecord: loadAuctionHistory,
  depthRequest,
  scanRequest,
  notify: showToast(),
});
