import { legacyOperatorPath, legacyReaderPath } from '../lib/routes.js';

const home = document.getElementById('homeView');
const scenes = [...home.querySelectorAll('[data-home-scene]')];
const localHashes = new Set(scenes.map((scene) => '#' + scene.id));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let frame;

function routeLegacyLink() {
  if (localHashes.has(location.hash)) return;
  const target = legacyOperatorPath(location.hash) ?? legacyReaderPath(location.hash);
  if (target) location.replace(target);
}
routeLegacyLink();
window.addEventListener('hashchange', routeLegacyLink);

function updateScenes() {
  frame = undefined;
  if (reduceMotion.matches) return;
  const viewport = window.innerHeight;
  const edges = scenes.map((scene) => scene.getBoundingClientRect());
  for (const [index, { top, bottom }] of edges.entries()) {
    if (bottom <= 0 || top >= viewport) continue;
    const scene = scenes[index];
    if (top < viewport * 0.68 && !scene.hasAttribute('data-home-entered')) {
      scene.dataset.homeEntered = '';
    }
    const limit = index === 0 ? 88 : 32;
    const drift = Math.round(Math.max(-limit, Math.min(limit, -top * 0.17)));
    scene.style.setProperty('--home-drift', `${drift}px`);
  }
}

function scheduleScenes() {
  if (!reduceMotion.matches && frame === undefined) frame = requestAnimationFrame(updateScenes);
}

window.addEventListener('scroll', scheduleScenes, { passive: true });
window.addEventListener('resize', scheduleScenes);
window.addEventListener('pageshow', scheduleScenes);
reduceMotion.addEventListener('change', scheduleScenes);
scheduleScenes();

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
