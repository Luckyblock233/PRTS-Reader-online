import assert from 'node:assert/strict';
import test from 'node:test';
import { createPageZoomDetector } from '../../src/lib/page-zoom.js';

const desktop = {
  screen: { width: 1920 },
  outerWidth: 1440,
  outerHeight: 900,
  innerWidth: 1424,
  innerHeight: 805,
  devicePixelRatio: 1.25,
};

test('a saved zoom is detected before the first reset on a scaled display', () => {
  for (const zoom of [0.8, 0.9, 1.1, 1.25]) {
    const isZoomed = createPageZoomDetector();
    const scaled = {
      ...desktop,
      innerWidth: Math.round(desktop.innerWidth / zoom),
      innerHeight: Math.round(desktop.innerHeight / zoom),
      devicePixelRatio: desktop.devicePixelRatio * zoom,
    };
    assert.equal(isZoomed(scaled), true);
    assert.equal(isZoomed(desktop), false);
    assert.equal(isZoomed(scaled), true);
    assert.equal(isZoomed(desktop), false);
  }
});

test('sidebars and a move to a different display preserve the default layout', () => {
  const isZoomed = createPageZoomDetector();
  const sidebar = { ...desktop, innerWidth: 1184, innerHeight: 842 };
  assert.equal(isZoomed(sidebar), false);
  assert.equal(isZoomed(desktop), false);
  assert.equal(isZoomed({ ...desktop, innerWidth: 1024 }), false);
  assert.equal(isZoomed({ ...desktop, screen: { width: 2560 }, devicePixelRatio: 2 }), false);
});
