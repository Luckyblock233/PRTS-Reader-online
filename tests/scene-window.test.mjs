import assert from 'node:assert/strict';
import test from 'node:test';
import {
  sceneWindowLayout,
  sceneWindowPosition,
  sceneWindowWidth,
} from '../reader/scene-window.js';

test('floating scene windows default to a compact size and clamp custom sizes', () => {
  assert.deepEqual(sceneWindowWidth(940, undefined, 820), { min: 224, max: 820, width: 360 });
  assert.deepEqual(sceneWindowWidth(366, undefined, 364), { min: 224, max: 364, width: 300 });
  assert.deepEqual(sceneWindowWidth(940, 418, 820), { min: 224, max: 820, width: 418 });
  assert.deepEqual(sceneWindowWidth(366, 560, 364), { min: 224, max: 364, width: 364 });
  assert.deepEqual(sceneWindowWidth(280, 140), { min: 224, max: 280, width: 224 });
  assert.deepEqual(sceneWindowWidth(170), { min: 170, max: 170, width: 170 });
});

test('default placement reserves space below the text only if the right gutter is too narrow', () => {
  const bounds = { left: 12, top: 10, right: 1268, bottom: 712 };
  assert.deepEqual(sceneWindowLayout(bounds, 360, { top: 48, right: 900 }), {
    reserveBottom: false,
    maxHeight: 702,
  });
  const reading = { top: 48, right: 1165 };
  assert.deepEqual(sceneWindowLayout(bounds, 360, reading), {
    reserveBottom: true,
    maxHeight: 536,
  });
  assert.deepEqual(sceneWindowLayout(bounds, 360, reading, { x: 500, y: 550 }), {
    reserveBottom: false,
    maxHeight: 702,
  });
  assert.deepEqual(
    sceneWindowLayout({ left: 12, top: 10, right: 378, bottom: 190 }, 300, { top: 40, right: 377 }),
    { reserveBottom: true, maxHeight: 82 },
  );
});

test('dragging and restoring a scene window stay within the available reader area', () => {
  const bounds = { left: 12, top: 62, right: 378, bottom: 788 };
  const size = { width: 280, height: 230 };
  assert.deepEqual(sceneWindowPosition(bounds, size), { x: 98, y: 558 });
  assert.deepEqual(sceneWindowPosition(bounds, size, { x: 32, y: 150 }), { x: 32, y: 150 });
  assert.deepEqual(sceneWindowPosition(bounds, size, { x: -400, y: -300 }), { x: 12, y: 62 });
  assert.deepEqual(sceneWindowPosition(bounds, size, { x: 900, y: 1000 }), { x: 98, y: 558 });
  assert.deepEqual(sceneWindowPosition(bounds, { width: 500, height: 800 }), { x: 12, y: 62 });
});
