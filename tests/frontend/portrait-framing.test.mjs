import assert from 'node:assert/strict';
import test from 'node:test';
import {
  frameFromAlpha,
  frameUpperBodyFromAlpha,
} from '../../src/features/figures/portrait-framing.js';

function sprite(width, height, rectangles) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (const [left, top, right, bottom, alpha = 255] of rectangles) {
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) pixels[(y * width + x) * 4 + 3] = alpha;
    }
  }
  return pixels;
}

test('half framing follows the visible portrait across different vertical padding', () => {
  const original = frameFromAlpha(sprite(60, 80, [[25, 4, 35, 74]]), 60, 80);
  const padded = frameFromAlpha(sprite(60, 110, [[25, 24, 35, 94]]), 60, 110);

  assert.equal(original.top, 4 / 80);
  assert.equal(padded.top, 24 / 110);
  assert.equal(padded.center, original.center);
  assert.ok(Math.abs(original.scale / 80 - padded.scale / 110) < 1e-10);
});

test('framing leaves more of a wide portrait visible and centers the main body', () => {
  const narrow = frameFromAlpha(sprite(100, 100, [[35, 10, 45, 90]]), 100, 100);
  const wide = frameFromAlpha(sprite(100, 100, [[9, 10, 71, 90]]), 100, 100);
  const withSideDetail = frameFromAlpha(
    sprite(100, 100, [
      [35, 10, 45, 90],
      [95, 35, 97, 48],
      [0, 0, 5, 3, 8],
    ]),
    100,
    100,
  );

  assert.ok(wide.scale < narrow.scale);
  assert.equal(withSideDetail.top, narrow.top);
  assert.ok(Math.abs(withSideDetail.center - narrow.center) < 0.01);
});

test('blank and fully opaque images leave framing to the default display', () => {
  assert.equal(frameFromAlpha(sprite(32, 32, []), 32, 32), null);
  assert.equal(frameFromAlpha(sprite(32, 32, [[0, 0, 32, 32]]), 32, 32), null);
});

test('home portrait framing keeps the upper silhouette and ignores wider details below the waist', () => {
  const frame = frameUpperBodyFromAlpha(
    sprite(100, 100, [
      [45, 10, 55, 90],
      [18, 30, 82, 42],
      [0, 72, 100, 88],
    ]),
    100,
    100,
  );
  assert.equal(frame.center, 0.5);
  assert.equal(frame.width, 0.64);
  assert.equal(frame.height, 0.44);
  assert.equal(frame.middle, 0.32);
  assert.equal(frame.fadeEnd, 0.54);
  assert.ok(frame.fadeStart > 0.42);
});
