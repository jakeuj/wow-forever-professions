import { legacyHomeUrl } from './guild/legacy-links.mjs?v=20261202-guild';

function redirectLegacyLink() {
  const destination = legacyHomeUrl(location.href);
  if (destination) location.replace(destination);
  return Boolean(destination);
}

if (!redirectLegacyLink()) {
  window.addEventListener('hashchange', redirectLegacyLink);
  void import('./market/home-preview.mjs?v=1');
}
