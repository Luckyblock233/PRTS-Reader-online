import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync('public/startup.js', 'utf8');

function launch({ session = new Map(), landing, reduced = false } = {}) {
  const document = new EventTarget();
  const window = new EventTarget();
  const dataset = {};
  const values = [];
  const motion = new EventTarget();
  motion.matches = !reduced;
  window.matchMedia = () => motion;
  document.documentElement = { dataset, clientWidth: 1280, clientHeight: 800 };
  const animation = { cancel: () => (animation.cancelled = true) };
  const bar = {
    style: { setProperty() {} },
    setAttribute: (_, value) => values.push(Number(value)),
  };
  const crystal = {
    getBoundingClientRect: () => ({ left: 560, top: 320, width: 160, height: 160 }),
    animate(keyframes) {
      animation.keyframes = keyframes;
      return animation;
    },
  };
  document.getElementById = (id) => ({ startupProgress: bar, startupCrystal: crystal })[id];
  document.querySelector = () => landing && { getBoundingClientRect: () => landing };
  const timers = new Map();
  const runTimer = (delay) => {
    const callback = timers.get(delay);
    assert.ok(callback, `No timer scheduled for ${delay}ms`);
    timers.delete(delay);
    callback();
  };
  vm.runInNewContext(script, {
    document,
    window,
    Event,
    performance: { now: () => 0 },
    sessionStorage: {
      getItem: (key) => session.get(key),
      setItem: (key, val) => session.set(key, val),
    },
    setTimeout: (callback, delay) => timers.set(delay, callback) && delay,
    clearTimeout: (id) => timers.delete(id),
  });
  return { document, window, dataset, timers, runTimer, values, session, animation };
}

test('startup tracks readiness and skips later pages in the same tab', () => {
  const { document, window, dataset, timers, runTimer, values, session } = launch();
  assert.equal(dataset.startup, 'loading');
  window.dispatchEvent(new Event('archive:catalog'));
  document.dispatchEvent(new Event('DOMContentLoaded'));
  window.dispatchEvent(new Event('archive:ready'));
  assert.deepEqual(values, [72, 100]);
  assert.equal(timers.has(4500), false);
  assert.equal(dataset.startup, 'loading');
  runTimer(420);
  assert.equal(dataset.startup, 'fading');
  runTimer(440);
  assert.equal(dataset.startup, undefined);
  assert.equal(launch({ session }).dataset.startup, undefined);
});

test('startup releases the page even when initialization never reports readiness', () => {
  const { dataset, runTimer } = launch();
  runTimer(4500);
  runTimer(420);
  assert.equal(dataset.startup, 'fading');
  runTimer(440);
  assert.equal(dataset.startup, undefined);
});

test('startup aligns the crystal to the measured homepage target before opening', () => {
  const landing = { left: 500, right: 700, top: 250, bottom: 450, width: 200, height: 200 };
  const { window, dataset, animation, runTimer } = launch({ landing });
  window.dispatchEvent(new Event('archive:ready'));
  runTimer(420);
  assert.equal(dataset.startup, 'aligning');
  assert.equal(
    animation.keyframes[1].transform,
    'translate(-50%, -50%) translate(-40px, -50px) scale(1.25)',
  );
  animation.onfinish();
  assert.equal(dataset.startup, 'opening');
  runTimer(1000);
  assert.equal(dataset.startup, undefined);
  assert.equal(animation.cancelled, true);
});

test('reduced motion shows progress and releases the page as soon as it is ready', () => {
  const { window, dataset, values, timers } = launch({ reduced: true });
  window.dispatchEvent(new Event('archive:ready'));
  assert.deepEqual(values, [100]);
  assert.equal(timers.size, 0);
  assert.equal(dataset.startup, undefined);
});

test('pagehide clears the loading layer and timers before a restored page can be shown', () => {
  const { window, dataset, timers, session } = launch();
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(dataset.startup, undefined);
  assert.equal(timers.size, 0);
  assert.equal(launch({ session }).dataset.startup, undefined);
});
