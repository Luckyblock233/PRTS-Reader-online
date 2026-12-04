import { sceneBoundaries, timelineChangeAt } from './story-timeline.js';

const slots = new Map([
  ['l', 'left'],
  ['left', 'left'],
  ['m', 'middle'],
  ['middle', 'middle'],
  ['r', 'right'],
  ['right', 'right'],
]);
const emptyCast = { actors: [], focus: null };

function slotName(value) {
  return typeof value === 'string' ? slots.get(value.trim().toLowerCase()) : undefined;
}

function figureRef(value) {
  const ref = typeof value === 'string' ? value.trim() : '';
  return ref.toLowerCase() === 'char_empty' ? '' : ref;
}

export function figureFamily(ref) {
  return ref.toLowerCase().split(/[#$]/, 1)[0];
}

function number(value) {
  if (typeof value === 'string' && value.trim()) value = Number(value);
  return Number.isFinite(value) ? value : undefined;
}

function position(value) {
  if (typeof value !== 'string') return undefined;
  const parts = value.split(',').map(number);
  if (parts.length === 2 && parts.every(Number.isFinite)) return { x: parts[0], y: parts[1] };
}

function branchKey(value) {
  if (typeof value !== 'string') return null;
  return (
    value
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .sort()
      .join(';') || null
  );
}

function setActor(actors, slot, ref, changes = {}) {
  if (!ref) {
    actors.delete(slot);
    return;
  }
  const previous = actors.get(slot);
  const pose = previous && figureFamily(previous.ref) === figureFamily(ref) ? previous : null;
  actors.set(slot, { slot, x: 0, y: 0, scale: 1, opacity: 1, ...pose, ref, ...changes });
}

export function buildCastTimeline(lines) {
  const timeline = [];
  const actors = new Map();
  let continuation = null;
  let focus = null;

  for (const line of lines) {
    const raw = line.raw;
    const prop = typeof raw?.prop === 'string' ? raw.prop.toLowerCase() : '';
    const attrs = raw?.attributes ?? {};
    if (prop === 'decision') {
      continuation = branchKey(attrs.values);
      continue;
    }

    if (prop === 'predicate') {
      const shared = continuation !== null && branchKey(attrs.references) === continuation;
      continuation = null;
      if (shared) continue;
      actors.clear();
      focus = null;
    } else if (sceneBoundaries.has(prop)) {
      actors.clear();
      continuation = focus = null;
    } else if (prop === 'character' && !slotName(attrs.slot)) {
      const left = figureRef(attrs.name ?? attrs.name1);
      const right = figureRef(attrs.name2);
      const first = right ? 'left' : 'middle';
      for (const slot of actors.keys()) if (slot !== first && slot !== 'right') actors.delete(slot);
      setActor(actors, first, left, { opacity: 1 });
      setActor(actors, 'right', right, { opacity: 1 });
      const emphasis = number(attrs.focus);
      focus = emphasis === 1 ? first : emphasis === 2 && right ? 'right' : null;
    } else if (prop === 'charslot' || prop === 'character') {
      if (String(attrs.isCopy ?? attrs.iscopy).toLowerCase() === 'true') continue;
      const slot = slotName(attrs.slot);
      if (Object.hasOwn(attrs, 'focus')) focus = slotName(attrs.focus) ?? null;
      if (!slot) {
        if (
          (attrs.slot?.toLowerCase?.() === 'all' || (!attrs.slot && !figureRef(attrs.name))) &&
          !('focus' in attrs)
        ) {
          actors.clear();
          focus = null;
        }
      } else {
        const previous = actors.get(slot);
        const named = Object.hasOwn(attrs, 'name');
        const ref = named ? figureRef(attrs.name) : previous?.ref;
        const offset = position(attrs.posto ?? attrs.posTo) ?? position(attrs.posfrom);
        const opacity = number(attrs.ato) ?? (named ? 1 : undefined);
        const scale = number(attrs.scale);
        if (named || offset || opacity !== undefined || scale > 0) {
          setActor(actors, slot, ref, {
            ...offset,
            ...(opacity !== undefined && { opacity: Math.max(0, Math.min(1, opacity)) }),
            ...(scale > 0 && { scale }),
          });
        } else if (!attrs.action && !('focus' in attrs)) actors.delete(slot);
      }
    } else if (prop === 'characteraction') {
      const slot = slotName(attrs.name);
      const actor = actors.get(slot);
      if (!actor) continue;
      if (attrs.type === 'exit') actors.delete(slot);
      else if (attrs.type === 'move') {
        setActor(actors, slot, actor.ref, {
          x: number(attrs.xpos) ?? 0,
          y: number(attrs.ypos) ?? 0,
        });
      } else if (attrs.type === 'zoom' && number(attrs.scale) > 0) {
        setActor(actors, slot, actor.ref, { scale: number(attrs.scale) });
      } else continue;
    } else continue;

    timeline.push({
      index: line.index,
      actors: [...actors.values()].filter(({ opacity }) => opacity > 0),
      focus,
    });
  }
  return timeline;
}

export function storyCastAt(timeline, index) {
  return timelineChangeAt(timeline, index) ?? emptyCast;
}

function focusedSpeechSlot(cast, line, lines) {
  const cue = lines[cast.index];
  if (!Object.hasOwn(cue?.raw?.attributes ?? {}, 'focus')) return null;
  const focused = cast.actors.find(({ slot }) => slot === cast.focus);
  if (!focused) return null;

  // An explicit focus cue applies to the following turn of dialogue.
  for (let index = cast.index + 1; index < line.index; index++) {
    const previous = lines[index];
    if (previous?.kind !== 'dialogue' || !previous.speaker) continue;
    const ref = figureRef(previous.raw?.figure_art);
    if (
      previous.speaker !== line.speaker ||
      (ref && figureFamily(ref) !== figureFamily(focused.ref))
    )
      return null;
  }
  return focused.slot;
}

export function speakingSlot(cast, line, lines = []) {
  if (line?.kind !== 'dialogue' || !line.speaker) return null;
  const ref = figureRef(line.raw?.figure_art);
  if (!ref) return focusedSpeechSlot(cast, line, lines);
  const exact = cast.actors.filter((actor) => actor.ref.toLowerCase() === ref.toLowerCase());
  const matches = exact.length
    ? exact
    : cast.actors.filter((actor) => figureFamily(actor.ref) === figureFamily(ref));
  if (matches.length === 1) return matches[0].slot;
  return matches.find(({ slot }) => slot === cast.focus)?.slot ?? null;
}
