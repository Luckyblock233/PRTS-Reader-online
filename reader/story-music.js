import { singleBranchOption, timelineChangeAt } from './story-timeline.js';

function musicRef(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function readVolume(value) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : null;
}

export function buildMusicTimeline(lines) {
  const changes = [];
  let current = null;
  let continuation = null;
  for (const line of lines) {
    const rawProp = line.raw?.prop;
    const prop = typeof rawProp === 'string' ? rawProp.toLowerCase() : '';
    const attributes = line.raw?.attributes;
    let next = current;
    if (prop === 'decision') {
      continuation = singleBranchOption(attributes?.values);
    } else if (prop === 'predicate') {
      // A text reader cannot assume that a different branch previously ran.
      if (continuation === null || singleBranchOption(attributes?.references) !== continuation)
        next = null;
      continuation = null;
    } else if (prop === 'endofopt' || prop === 'video') {
      continuation = null;
      next = null;
    } else if (prop === 'playmusic') {
      const key = musicRef(attributes?.key);
      const intro = musicRef(attributes?.intro);
      const volume = readVolume(attributes?.volume) ?? 1;
      next = key ? { track: { key, intro }, volume } : null;
    } else if (prop === 'stopmusic') {
      next = null;
    } else if (prop === 'musicvolume' && current) {
      const volume = readVolume(attributes?.volume);
      if (volume !== null && volume !== current.volume) next = { ...current, volume };
    }
    if (next !== current) {
      changes.push({ index: line.index, music: next });
      current = next;
    }
  }
  return changes;
}

export function storyMusicAt(changes, index) {
  return timelineChangeAt(changes, index)?.music ?? null;
}

export function createStoryMusicResolver({ repo, commit, files, variables }) {
  const paths = new Set(files);
  const aliases = new Map(Object.entries(variables));
  const root = `https://raw.githubusercontent.com/${repo}/${commit}/`;

  function resolve(ref) {
    if (!ref) return null;
    const asset = ref.startsWith('$') ? aliases.get(ref.slice(1)) : ref;
    const match = asset?.match(/^(?:audio\/)?sound_beta_2\/((?:music|dialog)\/[-a-z0-9_/]+)$/i);
    if (!match) return null;
    const path = match[1].toLowerCase() + '.mp3';
    return paths.has(path) ? root + path : null;
  }

  return ({ key, intro }) => {
    const loop = resolve(key);
    if (!loop) return null;
    const opening = resolve(intro);
    return { intro: opening === loop ? null : opening, loop };
  };
}
