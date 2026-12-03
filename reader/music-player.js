import { readData } from './static-data.js';
import { createStoryMusicResolver } from './story-music.js';

const $ = (id) => document.getElementById(id);

export function initStoryMusic() {
  const toggle = $('storyMusicToggle');
  const details = $('storyMusicDetails');
  const status = $('storyMusicStatus');
  const volume = $('storyMusicVolume');
  const audio = $('storyMusicAudio');
  let enabled = false;
  let cue;
  let playing;
  let loading = false;
  let resolve;
  let playback = 0;

  function show(message) {
    if (status.textContent !== message) status.textContent = message;
  }

  function stop() {
    playback++;
    playing = null;
    if (!audio.hasAttribute('src')) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function turnOff(message = '') {
    enabled = false;
    toggle.setAttribute('aria-pressed', 'false');
    details.hidden = !message;
    volume.disabled = true;
    stop();
    show(message);
  }

  function applyVolume() {
    audio.volume = (volume.valueAsNumber / 100) * (cue?.volume ?? 1);
  }

  function failed(error) {
    if (error?.name === 'NotAllowedError') {
      turnOff('点「配乐」继续播放');
    } else if (playing && !audio.loop) {
      play(playing.loop, true);
    } else {
      stop();
      show('配乐加载失败，关闭后可重试');
    }
  }

  function play(url, loop) {
    const attempt = ++playback;
    audio.loop = loop;
    audio.src = url;
    show('正在加载配乐…');
    audio.play().then(
      () => {
        if (attempt === playback)
          show(`播放中 · ${playing.track.key.split('/').at(-1).replace(/^\$/, '')}`);
      },
      (error) => {
        if (attempt === playback && error.name !== 'AbortError') failed(error);
      },
    );
  }

  function sync() {
    if (!enabled || !resolve) return;
    applyVolume();
    const track = cue?.track;
    if (playing && playing.track === track) return;
    stop();
    if (!track) {
      show('当前段落无配乐');
      return;
    }
    const media = resolve(track);
    if (!media) {
      show('固定资源版本未收录此曲');
      return;
    }
    playing = { ...media, track };
    play(media.intro ?? media.loop, !media.intro);
  }

  async function prepare() {
    if (resolve || loading) return;
    loading = true;
    toggle.disabled = true;
    try {
      resolve = createStoryMusicResolver(await readData('data/story-music.json'));
      sync();
    } catch {
      if (enabled) show('配乐目录加载失败，关闭后可重试');
    } finally {
      loading = false;
      toggle.disabled = false;
    }
  }

  toggle.onclick = () => {
    if (enabled) {
      turnOff();
      return;
    }
    enabled = true;
    toggle.setAttribute('aria-pressed', 'true');
    details.hidden = volume.disabled = false;
    if (resolve) sync();
    else {
      show('正在加载配乐目录…');
      void prepare();
    }
  };
  volume.oninput = applyVolume;
  audio.addEventListener('ended', () => {
    if (playing && audio.ended && !audio.loop) play(playing.loop, true);
  });
  audio.addEventListener('error', () => {
    if (playing && audio.error) failed();
  });
  window.addEventListener('pagehide', () => turnOff());

  return {
    prepare,
    setCue(next) {
      if (next === cue) return;
      cue = next;
      sync();
    },
    disable() {
      cue = null;
      turnOff();
    },
  };
}
