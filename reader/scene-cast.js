import { resolveFigure } from './static-figures.js';
import { figureFamily } from './story-cast.js';

const anchors = { left: 27, middle: 50, right: 73 };

export function initSceneCast(layer) {
  const portraits = new Map();

  async function load(portrait, ref, slot) {
    const { element } = portrait;
    if (!portrait.ref || figureFamily(portrait.ref) !== figureFamily(ref)) {
      element.removeAttribute('data-ready');
      element.replaceChildren();
    }
    portrait.ref = ref;
    element.dataset.ref = ref;
    const current = () => portraits.get(slot) === portrait && portrait.ref === ref;
    const unavailable = () => {
      if (!current()) return;
      element.removeAttribute('data-ready');
      element.replaceChildren();
    };
    try {
      const result = await resolveFigure(ref);
      if (!current()) return;
      if (result.status !== 'ready') return unavailable();
      const image = new Image();
      image.alt = '';
      image.decoding = 'async';
      image.onload = () => {
        if (!current()) return;
        element.replaceChildren(image);
        element.setAttribute('data-ready', '');
      };
      image.onerror = unavailable;
      image.src = result.url;
    } catch {
      unavailable();
    }
  }

  return {
    show(actors, speaking) {
      for (const [slot, portrait] of portraits) {
        if (actors.some((actor) => actor.slot === slot)) continue;
        portrait.element.remove();
        portraits.delete(slot);
      }
      for (const actor of actors) {
        const { slot, ref, x, y, opacity, scale } = actor;
        let portrait = portraits.get(slot);
        if (!portrait) {
          const element = document.createElement('div');
          element.className = 'storySceneActor';
          element.dataset.slot = slot;
          portrait = { element };
          portraits.set(slot, portrait);
          layer.append(element);
        }
        const { element } = portrait;
        // Fit script offsets on a 1280 × 720 reference stage.
        element.style.setProperty('--actor-x', `${anchors[slot] + x / 12.8}%`);
        element.style.setProperty('--actor-y', `${y / 7.2}%`);
        element.style.setProperty('--actor-scale', scale);
        element.style.setProperty('--actor-opacity', opacity);
        element.toggleAttribute('data-speaking', slot === speaking);
        if (portrait.ref !== ref) void load(portrait, ref, slot);
      }
    },
    clear() {
      portraits.clear();
      layer.replaceChildren();
    },
  };
}
