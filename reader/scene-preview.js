import { dockedReadingRowCrop, readingRowFits } from './reading-session.js';
import { initSceneCast } from './scene-cast.js';
import { initSceneWindow } from './scene-window.js';
import { setControlLabel } from './ui-controls.js';
import { buildCastTimeline, speakingSlot, storyCastAt } from './story-cast.js';
import { buildSceneTimeline, sceneArtworkAt } from './story-scene.js';
import { loadStoryArtworkResolver, storyArtworkDetails } from './story-art.js';

const $ = (id) => document.getElementById(id);

export function initReaderScenePreview(options) {
  const workspace = $('readerView');
  const scrollArea = workspace.querySelector('main');
  const mobileBar = $('mobileReaderBar');
  const tools = $('readerTools');
  const dock = tools.querySelector('.readerDock');
  const locator = dock.querySelector('.readerLocator');
  const toggle = $('storySceneToggle');
  return initScenePreview({
    ...options,
    workspace,
    scrollArea,
    panel: $('storyScene'),
    toggle,
    findRow: (index) => $('line-' + index),
    readingViewport() {
      const { top, bottom, left, right } = scrollArea.getBoundingClientRect();
      if (tools.hidden) return { top, bottom, left, right };
      let edge = Math.max(top, dock.getBoundingClientRect().bottom);
      // On narrow screens the breadcrumb extends below its zero-height dock.
      if (tools.hasAttribute('data-chapter-scrolled')) {
        edge = Math.max(edge, locator.getBoundingClientRect().bottom);
      }
      return { top: edge, bottom, left, right };
    },
    windowViewport({ left, top, right, bottom }) {
      const railWidth = parseFloat(
        getComputedStyle(workspace).getPropertyValue('--reader-rail-width'),
      );
      return { left: left + (railWidth || 0), top, right, bottom: bottom - mobileBar.offsetHeight };
    },
    resizeWith: [mobileBar],
    beforeLayoutChange: () => window.dispatchEvent(new Event('reader:layoutchange')),
    returnFocus: () => (toggle.getClientRects().length ? toggle : $('readerRailToggle')),
  });
}

export function initScenePreview({
  workspace,
  scrollArea,
  panel,
  toggle,
  findRow,
  visibleIndex,
  fullyVisibleIndex,
  getSelection,
  selectVisibleLine,
  isReading,
  openImage,
  readingViewport = () => scrollArea.getBoundingClientRect(),
  windowViewport,
  resizeWith,
  beforeLayoutChange,
  returnFocus = () => toggle,
  preferencePrefix = 'terra',
  defaultEnabled = false,
  requireArtwork = false,
}) {
  const storageKey = `${preferencePrefix}-illustrated-reading-v1`;
  const portraitModeKey = `${preferencePrefix}-scene-portrait-mode-v1`;
  const control = (suffix) => $(panel.id + suffix);
  const portraitMode = control('PortraitMode');
  const frame = control('Open');
  const placeholder = control('Placeholder');
  const castLayer = control('Cast');
  const readingRows = scrollArea.querySelector('#content').children;
  const cast = initSceneCast(castLayer);
  let enabled = defaultEnabled;
  let available = !requireArtwork;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'on' || saved === 'off') enabled = saved === 'on';
    setPortraitMode(localStorage.getItem(portraitModeKey) === 'half');
  } catch {
    // The reading mode can still be changed for this page.
  }

  let chapter;
  let timeline;
  let castTimeline;
  let scheduled;
  let art;
  let displayedKey;
  let displayedUrl;
  let croppedRow;
  let revision = 0;

  function changeReadingLayout(change) {
    const scrollTop = scrollArea.scrollTop;
    beforeLayoutChange?.();
    change();
    scrollArea.scrollTop = scrollTop;
    schedule();
  }

  const sceneWindow = initSceneWindow({
    panel,
    workspace,
    scrollArea,
    windowViewport,
    resizeWith,
    storageKey: `${preferencePrefix}-scene-window-v1`,
    onGeometryChange: schedule,
    changeReadingLayout,
  });

  function setAspectRatio(ratio) {
    const value = ratio ? String(ratio) : '';
    if (panel.style.getPropertyValue('--scene-art-ratio') === value) return;
    changeReadingLayout(() => {
      if (value) panel.style.setProperty('--scene-art-ratio', value);
      else panel.style.removeProperty('--scene-art-ratio');
      sceneWindow.refresh();
    });
  }

  function resetImage(message, keepRatio = false) {
    revision++;
    displayedKey = displayedUrl = null;
    frame.disabled = true;
    frame.querySelector('img')?.remove();
    if (!keepRatio) setAspectRatio();
    placeholder.textContent = message;
    placeholder.hidden = false;
  }

  async function display(cue) {
    if (cue === art) return;
    art = cue;
    if (!cue) {
      resetImage('当前段落暂无明确画面');
      return;
    }
    const key = `${cue.kind}/${cue.ref}`;
    if (key === displayedKey) return;
    resetImage('正在加载画面…', true);
    displayedKey = key;
    const ticket = revision;
    try {
      const resolve = await loadStoryArtworkResolver();
      if (ticket !== revision) return;
      const url = resolve(cue);
      if (!url) {
        placeholder.textContent = '固定资源版本暂无此图';
        setAspectRatio();
        return;
      }
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        if (ticket !== revision) return;
        displayedUrl = url;
        setAspectRatio(img.naturalWidth / img.naturalHeight);
        placeholder.hidden = true;
        frame.append(img);
        frame.disabled = false;
      };
      img.onerror = () => {
        if (ticket !== revision) return;
        placeholder.textContent = '画面加载失败';
        setAspectRatio();
      };
      img.src = url;
    } catch {
      if (ticket !== revision) return;
      placeholder.textContent = '图片目录加载失败';
      setAspectRatio();
    }
  }

  function paintReadingCrop(crop) {
    if (croppedRow && croppedRow !== crop?.row) croppedRow.style.removeProperty('--scene-row-clip');
    croppedRow = crop?.row;
    if (crop) croppedRow.style.setProperty('--scene-row-clip', `inset(${crop.inset} 0 0)`);
  }

  function viewportSelection(viewport, floatingWindow, coveredRow) {
    const { line, fromScroll } = getSelection();
    const row = line && findRow(line.index);
    const bounds = row?.getBoundingClientRect();
    const covered = Boolean(row && row === coveredRow);
    if (bounds && !covered) {
      const inView = fromScroll
        ? readingRowFits(bounds, viewport, floatingWindow)
        : bounds.bottom > viewport.top && bounds.top < viewport.bottom;
      if (inView) return line;
    }
    const index = fullyVisibleIndex(viewport, floatingWindow);
    if (index !== null || (line && (fromScroll || covered))) return selectVisibleLine(index);
    return null;
  }

  function updateViewport() {
    scheduled = undefined;
    if (panel.hidden || !chapter || !isReading()) {
      paintReadingCrop(null);
      return;
    }
    const viewport = readingViewport();
    const floatingWindow = panel.hasAttribute('data-floating')
      ? panel.getBoundingClientRect()
      : null;
    const crop = floatingWindow ? null : dockedReadingRowCrop(readingRows, viewport);
    paintReadingCrop(crop);
    const selected = viewportSelection(viewport, floatingWindow, crop?.covered ? crop.row : null);
    const index = selected?.index ?? visibleIndex();
    timeline ??= buildSceneTimeline(chapter.lines);
    castTimeline ??= buildCastTimeline(chapter.lines);
    const artwork = sceneArtworkAt(timeline, index);
    const stage = storyCastAt(castTimeline, index);
    void display(artwork);
    if (artwork?.kind === 'image') cast.clear();
    else cast.show(stage.actors, speakingSlot(stage, selected, chapter.lines));
  }

  function schedule() {
    if (!panel.hidden && scheduled === undefined) scheduled = requestAnimationFrame(updateViewport);
  }

  function applyMode() {
    panel.hidden = !enabled || !available;
    if (panel.hidden) paintReadingCrop(null);
    if (requireArtwork) toggle.hidden = !available;
    toggle.setAttribute('aria-checked', String(!panel.hidden));
    sceneWindow.refresh();
    art = undefined;
    resetImage(chapter ? '当前段落暂无明确画面' : '正在载入本篇…');
    cast.clear();
    schedule();
  }

  function toggleMode() {
    changeReadingLayout(() => {
      enabled = !enabled;
      applyMode();
    });
    try {
      localStorage.setItem(storageKey, enabled ? 'on' : 'off');
    } catch {
      /* The current mode remains active. */
    }
  }
  function setPortraitMode(half) {
    cast.setHalfFraming(half);
    portraitMode.setAttribute('aria-pressed', String(half));
    setControlLabel(portraitMode, half ? '半身' : '全身');
    portraitMode.setAttribute('aria-label', half ? '半身立绘，切换到全身' : '全身立绘，切换到半身');
  }
  portraitMode.onclick = () => {
    const half = portraitMode.getAttribute('aria-pressed') !== 'true';
    setPortraitMode(half);
    try {
      localStorage.setItem(portraitModeKey, half ? 'half' : 'full');
    } catch {
      /* The current framing remains active. */
    }
  };
  toggle.onclick = toggleMode;
  control('Hide').onclick = () => {
    toggleMode();
    returnFocus().focus({ preventScroll: true });
  };
  frame.onclick = () => {
    if (displayedUrl && art && chapter)
      openImage(storyArtworkDetails(art, chapter.meta, displayedUrl), frame);
  };
  scrollArea.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('reader:viewchange', () => {
    cast.clear();
    schedule();
  });
  for (const event of ['reader:appearance', 'reader:layoutchange'])
    window.addEventListener(event, schedule);
  document.fonts?.addEventListener('loadingdone', schedule);
  new ResizeObserver(schedule).observe(scrollArea);
  applyMode();

  return {
    setChapter(next) {
      chapter = next;
      timeline = castTimeline = art = undefined;
      if (requireArtwork) {
        timeline = next ? buildSceneTimeline(next.lines) : [];
        castTimeline = next ? buildCastTimeline(next.lines) : [];
        available =
          timeline.some(({ artwork }) => artwork) ||
          castTimeline.some(({ actors }) => actors.length);
      }
      applyMode();
    },
    refresh: schedule,
  };
}
