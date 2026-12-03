import { legacyOperatorPath, legacyReaderPath } from '../lib/routes.js';

const home = document.getElementById('homeView');
const scenes = [...home.querySelectorAll('[data-home-scene]')];
const chapters = [...home.querySelectorAll('.homeSequence a')];
const localHashes = new Set(scenes.map((scene) => '#' + scene.id));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let currentScene;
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
  const viewport = window.innerHeight;
  const edges = scenes.map((scene) => scene.getBoundingClientRect());
  let active = 0;
  for (const [index, edge] of edges.entries()) {
    if (edge.top < viewport * 0.55) active = index;
    if (
      edge.top < viewport * 0.68 &&
      edge.bottom > 0 &&
      !scenes[index].hasAttribute('data-home-entered')
    )
      scenes[index].dataset.homeEntered = '';
  }
  if (active !== currentScene) {
    chapters[currentScene]?.removeAttribute('aria-current');
    chapters[active].setAttribute('aria-current', 'location');
    currentScene = active;
  }
  if (reduceMotion.matches) home.style.removeProperty('--hero-drift');
  else
    home.style.setProperty('--hero-drift', `${Math.min(88, Math.max(0, -edges[0].top * 0.17))}px`);
}

function scheduleScenes() {
  if (frame === undefined) frame = requestAnimationFrame(updateScenes);
}

currentScene = 0;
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
    document.getElementById('homeResumeLabel').textContent = '已保存阅读进度 · 点击继续阅读';
  }
} catch {
  // The reader can still open when browser storage is unavailable.
}
window.dispatchEvent(new Event('archive:ready'));
