import { initSceneCast } from './scene-cast.js';
import { initSceneWindow } from './scene-window.js';
import { buildCastTimeline, speakingSlot, storyCastAt } from './story-cast.js';
import { buildSceneTimeline, sceneArtworkAt } from './story-scene.js';
import { loadStoryArtworkResolver, storyArtworkDetails } from './story-art.js';

const $ = (id) => document.getElementById(id);

export function initScenePreview({
  visibleIndex,
  getSelected,
  selectVisibleLine,
  isReading,
  openImage,
}) {
  const storageKey = 'terra-illustrated-reading-v1';
  const portraitModeKey = 'terra-scene-portrait-mode-v1';
  const main = document.querySelector('#readerView main');
  const toggle = $('storySceneToggle');
  const panel = $('storyScene');
  const portraitMode = $('storyScenePortraitMode');
  const frame = $('storySceneOpen');
  const placeholder = $('storyScenePlaceholder');
  const castLayer = $('storySceneCast');
  const cast = initSceneCast(castLayer);
  let enabled = false;
  try {
    enabled = localStorage.getItem(storageKey) === 'on';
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
  let revision = 0;

  const sceneWindow = initSceneWindow({
    panel,
    workspace: $('readerView'),
    changeReadingLayout(change) {
      const scrollTop = main.scrollTop;
      window.dispatchEvent(new Event('reader:layoutchange'));
      change();
      main.scrollTop = scrollTop;
      schedule();
    },
  });

  function resetImage(message) {
    revision++;
    displayedKey = displayedUrl = null;
    frame.disabled = true;
    frame.querySelector('img')?.remove();
    castLayer.style.removeProperty('--scene-art-ratio');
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
    resetImage('正在加载画面…');
    displayedKey = key;
    const ticket = revision;
    try {
      const resolve = await loadStoryArtworkResolver();
      if (ticket !== revision) return;
      const url = resolve(cue);
      if (!url) {
        placeholder.textContent = '固定资源版本暂无此图';
        return;
      }
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => {
        if (ticket !== revision) return;
        displayedUrl = url;
        castLayer.style.setProperty('--scene-art-ratio', img.naturalWidth / img.naturalHeight);
        placeholder.hidden = true;
        frame.append(img);
        frame.disabled = false;
      };
      img.onerror = () => {
        if (ticket === revision) placeholder.textContent = '画面加载失败';
      };
      img.src = url;
    } catch {
      if (ticket === revision) placeholder.textContent = '图片目录加载失败';
    }
  }

  function lineInView(index, viewport) {
    const bounds = $('line-' + index)?.getBoundingClientRect();
    return bounds && bounds.bottom > viewport.top && bounds.top < viewport.bottom;
  }

  function updateViewport() {
    scheduled = undefined;
    if (!enabled || !chapter || !isReading()) return;
    const viewport = main.getBoundingClientRect();
    let selected = getSelected();
    if (selected && !lineInView(selected.index, viewport)) selected = null;
    const index = selected?.index ?? visibleIndex();
    if (!selected && index !== null && lineInView(index, viewport)) {
      selected = selectVisibleLine(index);
    }
    timeline ??= buildSceneTimeline(chapter.lines);
    castTimeline ??= buildCastTimeline(chapter.lines);
    const artwork = sceneArtworkAt(timeline, index);
    const stage = storyCastAt(castTimeline, index);
    void display(artwork);
    if (artwork?.kind === 'image') cast.clear();
    else cast.show(stage.actors, speakingSlot(stage, selected, chapter.lines));
  }

  function schedule() {
    if (enabled && scheduled === undefined) scheduled = requestAnimationFrame(updateViewport);
  }

  function applyMode() {
    panel.hidden = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    sceneWindow.refresh();
    art = undefined;
    resetImage(chapter ? '当前段落暂无明确画面' : '正在载入本篇…');
    cast.clear();
    schedule();
  }

  function toggleMode() {
    window.dispatchEvent(new Event('reader:layoutchange'));
    enabled = !enabled;
    applyMode();
    try {
      localStorage.setItem(storageKey, enabled ? 'on' : 'off');
    } catch {
      /* The current mode remains active. */
    }
  }
  function setPortraitMode(half) {
    cast.setHalfFraming(half);
    portraitMode.setAttribute('aria-pressed', String(half));
    portraitMode.textContent = half ? '半身' : '全身';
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
  $('storySceneHide').onclick = () => {
    toggleMode();
    (toggle.getClientRects().length ? toggle : $('readerRailToggle')).focus({
      preventScroll: true,
    });
  };
  frame.onclick = () => {
    if (displayedUrl && art && chapter)
      openImage(storyArtworkDetails(art, chapter.meta, displayedUrl), frame);
  };
  main.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('reader:viewchange', () => {
    cast.clear();
    schedule();
  });
  for (const event of ['reader:appearance', 'reader:layoutchange'])
    window.addEventListener(event, schedule);
  new ResizeObserver(schedule).observe(main);
  applyMode();

  return {
    setChapter(next) {
      chapter = next;
      timeline = castTimeline = art = undefined;
      if (enabled) applyMode();
    },
    refresh: schedule,
  };
}
