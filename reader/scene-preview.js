import { initStoryMusic } from './music-player.js';
import { initSceneCast } from './scene-cast.js';
import { initSceneWindow } from './scene-window.js';
import { buildCastTimeline, speakingSlot, storyCastAt } from './story-cast.js';
import { buildSceneTimeline, sceneArtworkAt } from './story-scene.js';
import { loadStoryArtworkResolver, storyArtworkDetails, storyArtworkLabels } from './story-art.js';
import { buildMusicTimeline, storyMusicAt } from './story-music.js';

const $ = (id) => document.getElementById(id);

export function initScenePreview({ visibleIndex, isReading, openImage }) {
  const storageKey = 'terra-illustrated-reading-v1';
  const main = document.querySelector('#readerView main');
  const toggle = $('storySceneToggle');
  const panel = $('storyScene');
  const frame = $('storySceneOpen');
  const placeholder = $('storyScenePlaceholder');
  const caption = $('storySceneCaption');
  const castLayer = $('storySceneCast');
  const cast = initSceneCast(castLayer);
  const music = initStoryMusic();
  let enabled = false;
  try {
    enabled = localStorage.getItem(storageKey) === 'on';
  } catch {
    // The reading mode can still be changed for this page.
  }

  let chapter;
  let timeline;
  let castTimeline;
  let musicTimeline;
  let focus;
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
      if (focus) focus.scrollTop = main.scrollTop;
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
      caption.textContent = '场景随正文切换';
      resetImage('当前段落暂无明确画面');
      return;
    }
    caption.textContent = `${storyArtworkLabels[cue.kind]} · ${cue.ref} · 脚本 #${cue.index}`;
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

  function updateViewport() {
    scheduled = undefined;
    if (!enabled || !chapter || !isReading()) {
      music.setCue(null);
      return;
    }
    if (focus && Math.abs(main.scrollTop - focus.scrollTop) > 0.5) focus = null;
    const index = focus?.index ?? visibleIndex();
    timeline ??= buildSceneTimeline(chapter.lines);
    castTimeline ??= buildCastTimeline(chapter.lines);
    musicTimeline ??= buildMusicTimeline(chapter.lines);
    const artwork = sceneArtworkAt(timeline, index);
    const stage = storyCastAt(castTimeline, index);
    void display(artwork);
    if (artwork?.kind === 'image') cast.clear();
    else cast.show(stage.actors, focus ? speakingSlot(stage, chapter.lines[focus.index]) : null);
    music.setCue(storyMusicAt(musicTimeline, index));
  }

  function schedule() {
    if (enabled && scheduled === undefined) scheduled = requestAnimationFrame(updateViewport);
  }

  function applyMode() {
    panel.hidden = !enabled;
    toggle.setAttribute('aria-pressed', String(enabled));
    sceneWindow.refresh();
    if (enabled) void music.prepare();
    else music.disable();
    art = undefined;
    resetImage(chapter ? '当前段落暂无明确画面' : '正在载入本篇…');
    cast.clear();
    caption.textContent = '场景随正文切换';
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
    music.setCue(null);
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
      timeline = castTimeline = musicTimeline = focus = art = undefined;
      music.setCue(null);
      if (enabled) applyMode();
    },
    followViewport() {
      focus = null;
      schedule();
    },
    focusAt(index) {
      const selected = { index, scrollTop: main.scrollTop };
      focus = selected;
      queueMicrotask(() => {
        if (focus !== selected) return;
        // Keyboard and deep link selection can scroll immediately after selecting.
        selected.scrollTop = main.scrollTop;
        schedule();
      });
    },
  };
}
