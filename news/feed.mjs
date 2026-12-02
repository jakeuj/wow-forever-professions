import { element } from '../market/tools.mjs';
import { editorialNews } from './editorial.mjs';

const feedUrl = 'https://raw.githubusercontent.com/jakeuj/wow-forever-professions/refs/heads/news-data/maintenance.json';
const forumTopic = 'https://tw.forums.blizzard.com/zh/wow/t/';
const categories = { announcement: '官方公告', hotfix: '熱修', maintenance: '維護' };
const taipeiDate = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Taipei' });
const taipeiFullDate = new Intl.DateTimeFormat('zh-TW', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Taipei',
});

async function loadMaintenance() {
  const response = await fetch(feedUrl, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error('Maintenance feed HTTP ' + response.status);
  const data = await response.json();
  if (data?.schema !== 1 || !Array.isArray(data.items)) throw new Error('Invalid maintenance feed');
  const items = new Map();
  for (const row of data.items) {
    if (!Number.isSafeInteger(row?.id) || row.id < 1 || row.url !== forumTopic + row.id
      || typeof row.title !== 'string' || !row.title.trim() || !Number.isFinite(Date.parse(row.publishedAt))) {
      throw new Error('Invalid maintenance entry');
    }
    items.set(row.id, { ...row, category: 'maintenance' });
  }
  return [...items.values()];
}

function newsRow(item, dateFormat) {
  const row = element('li');
  row.dataset.category = item.category;
  const link = element('a');
  link.href = item.url;
  if (item.language) link.hreflang = item.language;

  const meta = element('span');
  meta.className = 'news-item-meta';
  const category = element('span', categories[item.category]);
  category.className = 'news-item-category';
  const date = element('time', dateFormat.format(new Date(item.publishedAt)));
  date.dateTime = item.publishedAt;
  meta.append(category, date);
  if (item.language === 'en-US') meta.append(element('span', '英文原文'));

  const title = element('span', item.title);
  title.className = 'news-item-title';
  link.append(meta, title);
  row.append(link);
  return row;
}

const feed = document.querySelector('[data-news-feed]');
if (feed) {
  const list = feed.querySelector('[data-news-items]');
  const status = feed.querySelector('[data-news-status]');
  const fallback = feed.querySelector('[data-news-fallback]');
  const limit = Number(feed.dataset.limit) || undefined;
  const dateFormat = limit ? taipeiDate : taipeiFullDate;
  let maintenance = [];
  let maintenanceAvailable = true;
  try {
    maintenance = await loadMaintenance();
  } catch {
    maintenanceAvailable = false;
    status.textContent = '維護通知暫時無法讀取，可前往台灣官方論壇查閱。';
  }
  const items = [...editorialNews, ...maintenance].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  list.replaceChildren(...items.slice(0, limit).map(item => newsRow(item, dateFormat)));
  list.hidden = items.length === 0;
  status.hidden = maintenanceAvailable;
  fallback.hidden = Boolean(limit && maintenanceAvailable);
}
