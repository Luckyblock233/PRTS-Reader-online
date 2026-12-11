import { legacyOperatorPath, legacyReaderPath } from '../lib/routes.js';
import { readReadingHistory, resolveReadingPosition } from '../features/reader/reading-session.js';
import {
  frameUpperBodyFromAlpha,
  measurePortraitFraming,
} from '../features/figures/portrait-framing.js';
import { readData } from '../lib/static-data.js';
import { initWordmarkMotion } from './wordmark-motion.js';

const home = document.getElementById('homeView');
const localHashes = new Set([...home.querySelectorAll('[id]')].map((section) => '#' + section.id));
const coverImage = document.getElementById('homeReadingCover');
const readLabel = document.getElementById('homeReadLabel');
const resumeLabel = document.getElementById('homeResumeLabel');
const defaultCover = coverImage.getAttribute('src');
const firstVisitLabel = resumeLabel.textContent;
let readingChapters;
let cardRequest = 0;

function routeLegacyLink() {
  if (localHashes.has(location.hash)) return;
  const target = legacyOperatorPath(location.hash) ?? legacyReaderPath(location.hash);
  if (target) location.replace(target);
}
routeLegacyLink();
window.addEventListener('hashchange', routeLegacyLink);

async function updateReadingCard() {
  const request = ++cardRequest;
  const { last, previous } = readReadingHistory(home.dataset.snapshotId);
  const hasHistory = Boolean(previous?.chapterId || last);

  let chapter;
  if (hasHistory) {
    try {
      readingChapters ??= await readData('data/reading-covers.json');
      const { chapterId } = resolveReadingPosition(readingChapters, '', previous, last, {
        useDefaultChapter: false,
      });
      chapter = readingChapters.find(({ id }) => id === chapterId);
    } catch {
      // The resume link still works when the chapter details are unavailable.
    }
  }
  if (request !== cardRequest) return;
  const canResume = Boolean(chapter || (hasHistory && !readingChapters));
  readLabel.textContent = canResume ? '继续阅读' : '开始阅读';
  resumeLabel.textContent = canResume
    ? (chapter?.chapterLabel ?? '从上次停留的位置继续')
    : firstVisitLabel;

  const cover = canResume ? chapter?.cover : defaultCover;
  if (!cover) {
    coverImage.removeAttribute('src');
  } else if (coverImage.getAttribute('src') !== cover) {
    coverImage.removeAttribute('data-unavailable');
    coverImage.src = cover;
  }
}

coverImage.addEventListener('load', () => {
  coverImage.removeAttribute('data-unavailable');
});
function markCoverUnavailable() {
  coverImage.setAttribute('data-unavailable', '');
}
coverImage.addEventListener('error', markCoverUnavailable);
if (defaultCover && coverImage.complete && !coverImage.naturalWidth) markCoverUnavailable();

function frameOperatorArtwork(image) {
  const frame = measurePortraitFraming(image, frameUpperBodyFromAlpha);
  if (!frame) return;
  image.style.setProperty('--portrait-ratio', image.naturalWidth / image.naturalHeight);
  for (const [property, value] of Object.entries(frame)) {
    image.style.setProperty(`--portrait-${property}`, value);
  }
  image.setAttribute('data-framed', '');
}

for (const image of home.querySelectorAll('.homeCardArtwork img')) {
  const showFallback = () => {
    image.hidden = true;
  };
  image.addEventListener('error', showFallback, { once: true });
  if (image.complete && !image.naturalWidth) showFallback();
  if (!image.hasAttribute('data-upper-body')) continue;
  if (image.complete) frameOperatorArtwork(image);
  else image.addEventListener('load', () => frameOperatorArtwork(image), { once: true });
}

updateReadingCard();
window.addEventListener('pageshow', (event) => {
  if (event.persisted) updateReadingCard();
});
try {
  await initWordmarkMotion(home.querySelector('.homeMasthead'));
} finally {
  window.dispatchEvent(new Event('archive:ready'));
}
