import { legacyOperatorPath, legacyReaderPath } from '../lib/routes.js';

const home = document.getElementById('homeView');
const localHashes = new Set([...home.querySelectorAll('[id]')].map((section) => '#' + section.id));

function routeLegacyLink() {
  if (localHashes.has(location.hash)) return;
  const target = legacyOperatorPath(location.hash) ?? legacyReaderPath(location.hash);
  if (target) location.replace(target);
}
routeLegacyLink();
window.addEventListener('hashchange', routeLegacyLink);

try {
  const snapshot = home.dataset.snapshotId;
  const saved = JSON.parse(localStorage.getItem('terra-reading-position-' + snapshot) || 'null');
  const legacy = localStorage.getItem('terra-source-notes-' + snapshot + '-last');
  if (saved?.chapterId || legacy) {
    document.getElementById('homeReadLabel').textContent = '继续阅读';
    document.getElementById('homeResumeLabel').textContent = '从上次停留的位置继续。';
  }
} catch {
  // The reader can still open when browser storage is unavailable.
}
window.dispatchEvent(new Event('archive:ready'));
