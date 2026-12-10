import { legacyOperatorPath, legacyReaderPath } from '../lib/routes.js';
import { readReadingHistory, resolveReadingPosition } from '../features/reader/reading-session.js';
import { readData } from '../lib/static-data.js';

const home = document.getElementById('homeView');
const localHashes = new Set([...home.querySelectorAll('[id]')].map((section) => '#' + section.id));
const coverImage = document.getElementById('homeReadingCover');
const resumeLabel = document.getElementById('homeResumeLabel');
const defaultCover = coverImage.src;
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
  document.getElementById('homeReadLabel').textContent = hasHistory ? '继续阅读' : '开始阅读';
  resumeLabel.textContent = hasHistory ? '从上次停留的位置继续。' : firstVisitLabel;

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
  if (chapter?.chapterLabel) resumeLabel.textContent = `上次读到 ${chapter.chapterLabel}`;
  const cover = chapter?.cover ?? defaultCover;
  if (coverImage.src !== cover) coverImage.src = cover;
}

coverImage.addEventListener('error', () => {
  if (coverImage.src !== defaultCover) coverImage.src = defaultCover;
});
updateReadingCard();
window.addEventListener('pageshow', (event) => {
  if (event.persisted) updateReadingCard();
});
window.dispatchEvent(new Event('archive:ready'));
