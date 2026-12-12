import { originiumOutline, originiumSize } from './originium-shape.js';

export const inkHeightRatio = 1.22;

export function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

export function originiumLightLevels(previous, target, frameTime) {
  const responseTime = target > previous ? 130 : 180;
  const next = target + (previous - target) * Math.exp(-frameTime / responseTime);
  const presence = target === 0 && next < 0.012 ? 0 : next;
  // A thin stroke should already catch the light. Steady coverage holds
  // the same brightness until the lettering moves on.
  const glow = presence * (2 - presence);
  return {
    presence,
    glow,
    facetGlow: 0.84 * glow,
    engravingOpacity: 0.06 * glow,
  };
}

// Spread the reflection along the tilted ribbon, keeping its area fixed.
// A wide word can skim more facets without washing over the whole stone.
export function facetReflection(spread) {
  const stretch = 1 + Math.min(0.5, spread / (originiumSize * 0.72));
  const radius = originiumSize * 0.4;
  return { rx: radius * stretch, ry: radius / stretch };
}

// The straight flare is the far edge of the ribbon. The near edge bows
// towards the viewer between the two flares.
export function diskAxis(x) {
  return (-0.18 * x) / Math.max(1, Math.abs(x));
}

export function diskHeight(x) {
  const arc = Math.max(0, 1 - x * x);
  return diskAxis(x) + 0.21 * arc;
}

export const outlineVertices = originiumOutline.map(([x, y]) => [
  (2 * x) / originiumSize - 1,
  (2 * y) / originiumSize - 1,
]);
export const diskRadius = 2.32;
const diskTilt = diskAxis(1);
const rayHeight = -0.29;

// The upper light runs along the actual silhouette between the two
// points where the centre rays leave the stone.
export const upperRim = outlineVertices
  .filter(([x, y]) => y < diskTilt * x + rayHeight)
  .sort(([a], [b]) => a - b);

// Intersect the tilted light sheet with the real facets. In this coordinate
// system h is height above/below the sheet, not distance from the centre.
function rimAt(side, h) {
  for (let i = 0; i < outlineVertices.length; i++) {
    const [ax, ay] = outlineVertices[i];
    const [bx, by] = outlineVertices[(i + 1) % outlineVertices.length];
    const a = ay - diskTilt * ax;
    const b = by - diskTilt * bx;
    if (a === b || h < Math.min(a, b) || h > Math.max(a, b)) continue;
    const slope = (bx - ax) / (b - a);
    const x = ax + slope * (h - a);
    if (side * x > 0) return { x, slope };
  }
  throw new RangeError('Light ray misses the crystal');
}

// Each ray starts tangent to its facet and bends into the plane of the
// compressed letters. Both the glow and the moving glints use this curve.
export function createDiskRay(side, lane = 0) {
  const h = rayHeight - 0.072 * lane;
  const { x: root, slope } = rimAt(side, h);
  const tangent = root - slope * h * 0.75;
  const shoulder = side * (1.37 + 0.06 * lane);
  const end = -0.024 - 0.022 * lane;
  return (t) => {
    const s = 1 - t;
    const x =
      s ** 3 * root +
      3 * s * s * t * tangent +
      3 * s * t * t * shoulder +
      t ** 3 * side * diskRadius;
    const y = diskTilt * x + s * s * (s + 0.75 * t) * h + t * t * (3 * s + t) * end;
    return { x, y };
  };
}

// Sample the source column beneath the reflection, including the extra
// distance that the text travels as it is compressed through the lens.
export function reflectedColumn(flow, x) {
  if (Math.abs(x) >= flow.throat) return x + Math.sign(x) * flow.pull;
  return flow.inside(x, flow.centerAt(x)).sourceX;
}

export function createWordmarkFlow(width, radius) {
  const edge = Math.min(width * 0.2, radius * 1.95);
  const throat = radius * 0.94;
  const span = edge - throat;
  const pull = 1.08 * throat;
  const core = 0.26 * throat;
  const compressedHeight = (0.86 * (diskHeight(0) - diskAxis(0))) / inkHeightRatio;
  const innerSpan = throat + pull;

  // Allow the extra ink in the lens and a clear interval between titles.
  function periodFor(textWidth) {
    const visible = width + 2 * pull;
    const withGap = textWidth + 2 * innerSpan + 0.11 * width;
    return Math.ceil(Math.max(visible, withGap)) + 1;
  }

  // Project the type between the two rails, then release it back to the
  // horizontal title. Let the strokes unfold before the rails meet.
  function centerAt(x) {
    const distance = Math.abs(x);
    const q = Math.min(1, distance / radius);
    // Ease into the tips so their sharp corners don't kink a passing stroke.
    const t = Math.max(0, (q - 0.7) / 0.3);
    const projected = Math.sign(x) * (q + 0.3 * t * t * (1 - t));
    const tilt = smoothstep((edge - distance) / (edge - 0.7 * radius)) ** 1.6;
    return radius * 0.5 * (diskAxis(projected) + diskHeight(projected)) * tilt;
  }

  function heightAt(distance) {
    const approach = 1 - smoothstep((distance - core) / (edge - core));
    return 1 - (1 - compressedHeight) * approach ** 1.6;
  }

  // The inverse map consumes more source pixels near the centre, so the
  // letter widths and gaps contract together. Each half keeps its offset
  // outside the lens to avoid a compensating bulge at the rim.
  function inside(x, y) {
    const distance = Math.abs(x);
    const u = distance / throat;
    const sourceY = (y - centerAt(x)) / heightAt(distance);
    const curve = 1.2 * u * (sourceY / radius) ** 2;
    const shift = pull * (1 - (1 - u) ** 4 * (1 + 1.5 * u - curve));
    // Recede the tops of the letters along the sloping surface. Both the
    // shear and its derivative vanish at the two ends of the lens.
    const shear = 0.23 * sourceY * (1 - u) ** 4 * (1 + 4 * u);
    const depth = 1 - smoothstep((u - 0.09) / 0.91);
    return {
      sourceX: x + Math.sign(x) * shift + shear,
      sourceY,
      defocus: 0.66 * depth,
      transmission: 0.38 + 0.62 * smoothstep((distance - core) / (throat - core)),
    };
  }

  function at(distance) {
    const t = Math.max(0, Math.min(1, (edge - distance) / span));
    const pinch = smoothstep((t - 0.32) / 0.68);
    // Crossfade the outer blocks into the softer refracted texture.
    const pixels = 0.75 * smoothstep((t - 0.04) / 0.4);
    const gain = smoothstep(t / 0.53);
    const lip = smoothstep((t - 0.76) / 0.24);
    return {
      sample: distance + pull,
      height: heightAt(distance),
      opacity: 1 - 0.25 * smoothstep((t - 0.72) / 0.28),
      gain,
      pixels: pixels + (0.38 - pixels) * lip,
      blur: (1 - pixels) * 0.55 * gain * (1 - lip) + 0.16 * lip,
      streak: 0.35 * pinch * (1 - lip),
    };
  }

  return { edge, throat, pull, innerSpan, periodFor, centerAt, inside, at };
}
