import assert from 'node:assert/strict';
import test from 'node:test';
import { sceneWindowPosition, sceneWindowWidth } from '../reader/scene-window.js';

test('scene window width fits narrow screens and clamps saved sizes', () => {
  assert.deepEqual(sceneWindowWidth(1100), { min: 224, max: 640, width: 360 });
  assert.deepEqual(sceneWindowWidth(366, 560), { min: 224, max: 366, width: 366 });
  assert.deepEqual(sceneWindowWidth(280, 140), { min: 224, max: 280, width: 224 });
  assert.deepEqual(sceneWindowWidth(170), { min: 170, max: 170, width: 170 });
  assert.deepEqual(sceneWindowWidth(800, 550, 310.6), { min: 224, max: 310, width: 310 });
  assert.deepEqual(sceneWindowWidth(180, 550, 100), { min: 180, max: 180, width: 180 });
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
