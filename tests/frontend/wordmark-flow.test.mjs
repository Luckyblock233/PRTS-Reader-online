import assert from 'node:assert/strict';
import test from 'node:test';
import { originiumSize } from '../../src/lib/originium-shape.js';
import {
  createDiskRay,
  createWordmarkFlow,
  diskAxis,
  diskHeight,
  diskRadius,
  facetReflection,
  inkHeightRatio,
  originiumLightLevels,
  outlineVertices,
  reflectedColumn,
  upperRim,
} from '../../src/lib/wordmark-flow.js';

test('each light ray starts on a real facet and leaves along that edge', () => {
  for (const side of [-1, 1]) {
    for (const lane of [-2, -1, 0, 1, 2]) {
      const ray = createDiskRay(side, lane);
      const start = ray(0);
      const next = ray(0.00001);
      const attached = outlineVertices.some(([x, y], i) => {
        const [endX, endY] = outlineVertices[(i + 1) % outlineVertices.length];
        const dx = endX - x;
        const dy = endY - y;
        const u = ((start.x - x) * dx + (start.y - y) * dy) / (dx * dx + dy * dy);
        const cross = (p) => (p.x - x) * dy - (p.y - y) * dx;
        return u >= 0 && u <= 1 && Math.abs(cross(start)) < 1e-10 && Math.abs(cross(next)) < 1e-9;
      });
      assert.ok(attached);
      assert.ok(start.y < diskAxis(start.x));
    }
  }
});

test('the reflected light follows the upper silhouette between the two wings', () => {
  const start = createDiskRay(-1)(0);
  const end = createDiskRay(1)(0);
  let previous = start.x;
  for (const vertex of upperRim) {
    const [x, y] = vertex;
    assert.ok(outlineVertices.includes(vertex));
    assert.ok(x > previous && x < end.x && y < diskAxis(x));
    previous = x;
  }
  assert.equal(
    Math.min(...upperRim.map(([, y]) => y)),
    Math.min(...outlineVertices.map(([, y]) => y)),
  );
});

test('the light paths stay at the sides and flatten into the tilted lettering plane', () => {
  for (const side of [-1, 1]) {
    const ray = createDiskRay(side);
    for (let i = 0; i <= 100; i++) {
      const { x, y } = ray(i / 100);
      assert.ok(side * x > 0.75 && Math.abs(y) < 0.55);
    }
    const tip = ray(1);
    const near = ray(0.999);
    assert.equal(tip.x, side * diskRadius);
    assert.ok(Math.abs((tip.y - near.y) / (tip.x - near.x) - diskAxis(1)) < 0.001);
  }
});

for (const [width, radius] of [
  [390, 41],
  [1440, 118],
  [1840, 80],
]) {
  test(`the upper reflection tracks the same ink through both seams at ${width}px`, () => {
    const flow = createWordmarkFlow(width, radius);
    for (const side of [-1, 1]) {
      const x = side * flow.throat;
      assert.equal(reflectedColumn(flow, x), side * flow.innerSpan);
      assert.ok(Math.abs(reflectedColumn(flow, x * 0.99999) - side * flow.innerSpan) < 0.003);
      const inside = x * 0.3;
      assert.equal(
        reflectedColumn(flow, inside),
        flow.inside(inside, flow.centerAt(inside)).sourceX,
      );
    }
  });

  test(`spacing and height recover monotonically from the centre at ${width}px`, () => {
    const { edge, throat, centerAt, inside, at } = createWordmarkFlow(width, radius);
    const step = throat / 100;
    const scaleAt = (d) => radius / inside(d, centerAt(d) + radius).sourceY;
    const minimum = scaleAt(0);
    assert.ok(minimum > 0.13 && minimum < 0.18);
    assert.ok(Math.abs(scaleAt(step) - minimum) < 1e-8);

    // Track equally spaced samples of the scrolling title along three
    // curved lanes. A larger source interval packs more ink on screen.
    for (const fraction of [-0.6, 0, 0.6]) {
      let previousX = inside(0, centerAt(0) + fraction * radius * minimum).sourceX;
      let previousHeight = minimum;
      let previousInterval = Infinity;
      for (let i = 1; i <= 100; i++) {
        const d = i * step;
        const height = scaleAt(d);
        const offset = fraction * radius * height;
        const { sourceX, sourceY } = inside(d, centerAt(d) + offset);
        const interval = sourceX - previousX;
        if (i === 1) assert.ok(interval > 3 * step);
        assert.ok(interval >= step - 1e-8 && interval <= previousInterval + 1e-8);
        assert.ok(height >= previousHeight - 1e-8 && height <= 1);
        assert.ok(Math.abs(sourceY - fraction * radius) < 1e-8);
        const opposite = inside(-d, centerAt(-d) - offset);
        assert.ok(Math.abs(opposite.sourceX + sourceX) < 1e-8);
        assert.ok(Math.abs(opposite.sourceY + sourceY) < 1e-8);
        previousInterval = interval;
        previousX = sourceX;
        previousHeight = height;
      }
    }

    let height = scaleAt(throat);
    for (let i = 1; i <= 100; i++) {
      const d = throat + ((edge - throat) * i) / 100;
      const outside = at(d);
      assert.ok(outside.height >= height && outside.height <= 1);
      height = outside.height;
    }
    assert.equal(at(edge).height, 1);
    assert.equal(at(edge).opacity, 1);
    assert.ok(centerAt(-edge) === 0 && centerAt(edge) === 0);
  });

  test(`the compressed ink lies between the ribbon edges at ${width}px`, () => {
    const { inside } = createWordmarkFlow(width, radius);
    const halfHeight = (radius * inkHeightRatio) / 2;
    for (const q of [-0.3, -0.15, 0, 0.15, 0.3]) {
      const rear = inside(q * radius, diskAxis(q) * radius);
      const front = inside(q * radius, diskHeight(q) * radius);
      assert.ok(rear.sourceY <= -halfHeight);
      assert.ok(front.sourceY >= halfHeight);
      assert.ok(Math.abs(rear.sourceY + front.sourceY) < 1e-8);
      assert.ok(front.sourceX > rear.sourceX);
    }
  });

  test(`the same strokes join both sides of the lens at ${width}px`, () => {
    const { throat, innerSpan, centerAt, inside, at } = createWordmarkFlow(width, radius);
    const lip = at(throat);
    const step = 0.001;
    assert.equal(lip.sample, innerSpan);
    assert.ok(lip.opacity > 0.5);
    for (const side of [-1, 1]) {
      for (const fraction of [-0.6, 0, 0.6]) {
        const y = centerAt(side * throat) + radius * fraction * lip.height;
        const boundary = inside(side * throat, y);
        const inner = inside(side * (throat - step), y);
        const outer = at(throat + step);
        const outerY = (y - centerAt(side * (throat + step))) / outer.height;
        assert.ok(Math.abs(boundary.sourceX - side * lip.sample) < 1e-8);
        assert.ok(Math.abs(boundary.sourceY - fraction * radius) < 1e-8);
        assert.ok(Math.abs(inner.sourceX + side * outer.sample - 2 * boundary.sourceX) < 1e-6);
        assert.ok(Math.abs(inner.sourceY + outerY - 2 * boundary.sourceY) < 1e-6);
      }
    }
  });

  test(`a full title clears the crystal between loops at ${width}px`, () => {
    const { edge, innerSpan, pull, periodFor, at } = createWordmarkFlow(width, radius);
    const textWidth = width * 0.88 * 0.9;
    const period = periodFor(textWidth);
    assert.equal(at(edge).sample, edge + pull);
    assert.ok(period > width + 2 * pull);
    assert.ok(period - textWidth - 2 * innerSpan >= 0.1 * width);
  });

  test(`the 2D refraction never folds or repeats the moving strokes at ${width}px`, () => {
    const { throat, innerSpan, inside } = createWordmarkFlow(width, radius);
    const step = 0.01;
    for (let i = -49; i <= 49; i++) {
      for (let j = -25; j <= 25; j++) {
        const x = (i / 50) * throat;
        const y = (j / 25) * radius;
        const p = inside(x, y);
        if (Math.abs(p.sourceY) > 0.62 * radius) continue;
        assert.ok(Math.abs(p.sourceX) <= innerSpan);
        const right = inside(x + step, y);
        const down = inside(x, y + step);
        // A flipped patch would make one part of a stroke run backwards.
        const area =
          (right.sourceX - p.sourceX) * (down.sourceY - p.sourceY) -
          (right.sourceY - p.sourceY) * (down.sourceX - p.sourceX);
        assert.ok(area > 0);
      }
    }
  });
}

test('refraction bends stroke ends and tilts the letter face across the ribbon', () => {
  const { inside, centerAt } = createWordmarkFlow(1440, 118);
  const y = centerAt(24);
  const middle = inside(24, y);
  const top = inside(24, y - 10);
  const bottom = inside(24, y + 10);
  assert.equal(middle.sourceY, 0);
  assert.ok(centerAt(-24) > y);
  assert.ok((top.sourceX + bottom.sourceX) / 2 > middle.sourceX + 1);
  assert.ok(bottom.sourceX > top.sourceX);
  assert.ok(Math.abs(top.sourceY + bottom.sourceY) < 1e-8);
});

test('ink softens and fades towards the focus and recovers at either seam', () => {
  const { throat, inside, centerAt } = createWordmarkFlow(1440, 118);
  const focus = inside(0, centerAt(0));
  assert.ok(focus.defocus > 0.5 && focus.defocus < 1);
  assert.ok(focus.transmission > 0.3 && focus.transmission < 0.4);
  for (const side of [-1, 1]) {
    let previous = focus;
    for (let i = 1; i <= 20; i++) {
      const x = side * throat * (i / 20);
      const sample = inside(x, centerAt(x));
      assert.ok(sample.defocus <= previous.defocus);
      assert.ok(sample.transmission >= previous.transmission);
      previous = sample;
    }
    assert.equal(previous.defocus, 0);
    assert.equal(previous.transmission, 1);
  }
});

test('pixelation and gain build on the visible stroke before it is swallowed', () => {
  const { edge, throat, at } = createWordmarkFlow(1440, 118);
  assert.equal(at(edge).pixels, 0);
  assert.equal(at(edge).gain, 0);
  const stroke = at(throat + (edge - throat) * 0.4);
  assert.equal(stroke.opacity, 1);
  assert.equal(stroke.pixels, 0.75);
  assert.equal(stroke.gain, 1);
  assert.ok(stroke.pixels + stroke.blur <= 1);
});

test('stationary ink keeps the same brightness across successive frames', () => {
  for (const coverage of [0, 0.35, 1]) {
    const steady = originiumLightLevels(coverage, coverage, 0);
    let current = steady;
    for (let i = 0; i < 500; i++) {
      current = originiumLightLevels(current.presence, coverage, i % 2 ? 16 : 32);
      assert.deepEqual(current, steady);
    }
  }
});

test('a wider reflection skims more of the ribbon without illuminating more surface', () => {
  const spot = facetReflection(0);
  assert.ok(spot.ry < originiumSize / 2);
  for (const spread of [5, 20, 40, 60]) {
    const { rx, ry } = facetReflection(spread);
    assert.ok(rx > spot.rx && ry < spot.ry);
    assert.ok(Math.abs(rx * ry - spot.rx * spot.ry) < 1e-8);
  }
  assert.deepEqual(facetReflection(originiumSize), facetReflection(originiumSize / 2));
});

test('passing strokes lift the local reflection while keeping the grey lines faint', () => {
  for (const coverage of [0.1, 0.5, 0.9, 1]) {
    const lit = originiumLightLevels(coverage, coverage, 16);
    assert.equal(lit.presence, coverage);
    assert.ok(lit.glow <= 1);
    if (coverage < 1) assert.ok(lit.glow > lit.presence);
    assert.ok(lit.facetGlow > 0 && lit.facetGlow < lit.glow);
    assert.ok(lit.facetGlow >= 0.8 * lit.glow);
    assert.ok(lit.engravingOpacity > 0 && lit.engravingOpacity <= 0.06);
  }
});

test('the interior reflection fades when the lettering clears the crystal', () => {
  const crossing = originiumLightLevels(0, 1, 130);
  assert.ok(crossing.presence > 0 && crossing.presence < 1);
  const tail = originiumLightLevels(crossing.presence, 0, 180);
  assert.ok(tail.presence > 0 && tail.presence < crossing.presence);
  const idle = originiumLightLevels(tail.presence, 0, 1000);
  assert.equal(idle.presence, 0);
  assert.equal(idle.glow, 0);
  assert.equal(idle.facetGlow, 0);
  assert.equal(idle.engravingOpacity, 0);
});
