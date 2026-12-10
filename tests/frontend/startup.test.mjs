import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync('public/startup.js', 'utf8');

function launch(session = new Map()) {
  const document = new EventTarget();
  const window = new EventTarget();
  const dataset = {};
  const values = [];
  document.documentElement = { dataset };
  document.getElementById = (id) =>
    id === 'startupProgress'
      ? { style: { setProperty() {} }, setAttribute: (_, value) => values.push(Number(value)) }
      : null;
  const timers = new Map();
  vm.runInNewContext(script, {
    document,
    window,
    sessionStorage: {
      getItem: (key) => session.get(key),
      setItem: (key, val) => session.set(key, val),
    },
    setTimeout: (callback, delay) => timers.set(delay, callback) && delay,
    clearTimeout: (id) => timers.delete(id),
  });
  return { document, window, dataset, timers, values, session };
}

test('startup tracks readiness and skips later pages in the same tab', () => {
  const { document, window, dataset, timers, values, session } = launch();
  assert.equal(dataset.startup, 'loading');
  window.dispatchEvent(new Event('archive:catalog'));
  document.dispatchEvent(new Event('DOMContentLoaded'));
  window.dispatchEvent(new Event('archive:ready'));
  assert.deepEqual(values, [72, 100]);
  assert.equal(dataset.startup, 'ready');
  assert.equal(timers.has(4500), false);
  timers.get(280)();
  assert.equal(dataset.startup, undefined);
  assert.equal(launch(session).dataset.startup, undefined);
});

test('startup releases the page even when initialization never reports readiness', () => {
  const { dataset, timers } = launch();
  timers.get(4500)();
  assert.equal(dataset.startup, 'ready');
  timers.get(280)();
  assert.equal(dataset.startup, undefined);
});
