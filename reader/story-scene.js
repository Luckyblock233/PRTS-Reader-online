import { storyImageCue } from './story-art.js';

const sceneBoundaries = new Set(['endofopt', 'gridbg', 'largebg', 'verticalbg', 'video']);

function singleOption(value) {
  if (typeof value !== 'string') return null;
  const options = value
    .split(';')
    .map((option) => option.trim())
    .filter(Boolean);
  return options.length === 1 ? options[0] : null;
}

export function buildSceneTimeline(lines) {
  const changes = [];
  let image = null;
  let background = null;
  let current = null;
  let continuation = null;
  for (const line of lines) {
    const rawProp = line.raw?.prop;
    const prop = typeof rawProp === 'string' ? rawProp.toLowerCase() : '';
    const attributes = line.raw?.attributes;
    if (prop === 'decision') {
      continuation = singleOption(attributes?.values);
      continue;
    }
    if (prop === 'predicate') {
      // Carry the scene through a single confirmed continuation only. The reader
      // has no execution state to decide which alternative ran before a merge.
      const sameRoute =
        continuation !== null && singleOption(attributes?.references) === continuation;
      continuation = null;
      if (!sameRoute) image = background = null;
    } else if (sceneBoundaries.has(prop)) {
      continuation = null;
      image = background = null;
    } else {
      const cue = storyImageCue(line);
      if (!cue) continue;
      const artwork = cue.ref ? cue : null;
      if (cue.kind === 'image') image = artwork;
      else background = artwork;
    }
    const next = image ?? background;
    if (current !== next) {
      changes.push({ index: line.index, artwork: next });
      current = next;
    }
  }
  return changes;
}

export function sceneArtworkAt(changes, index) {
  if (!Number.isInteger(index)) return null;
  let low = 0;
  let high = changes.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (changes[middle].index <= index) low = middle + 1;
    else high = middle;
  }
  return changes[low - 1]?.artwork ?? null;
}
