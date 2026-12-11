import {
  originiumIdleLighting,
  originiumLightTransform,
  originiumOutline,
  originiumRimScale,
  originiumSize,
} from '../lib/originium-shape.js';

const wordmarkPeriod = 17000;
const lensPeriod = 9700;
const breathPeriod = 7200;
const reflectionPeak = 0.39;
const rimStretch = 0.45;
const letteringFamily = 'Oxanium';
const outlineVertices = originiumOutline.map(([x, y]) => [
  (2 * x) / originiumSize - 1,
  (2 * y) / originiumSize - 1,
]);

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function renderLettering(text, fallbackFamily, targetInkHeight, color, stageWidth, artScale) {
  const canvas = surface(1, 1);
  const context = canvas.getContext('2d');
  const setFont = (size) => {
    context.font = `700 ${size}px ${letteringFamily}, ${fallbackFamily}`;
    if ('letterSpacing' in context) context.letterSpacing = `${size * 0.025}px`;
  };
  const probeSize = 100;
  setFont(probeSize);
  const probe = context.measureText(text);
  const inkHeight = probe.actualBoundingBoxAscent + probe.actualBoundingBoxDescent;
  const letterSize = (probeSize * targetInkHeight) / Math.max(inkHeight, 1);
  setFont(letterSize);
  const {
    actualBoundingBoxAscent: ascent,
    actualBoundingBoxDescent: descent,
    actualBoundingBoxLeft: left,
    actualBoundingBoxRight: right,
  } = context.measureText(text);
  const horizontalScale = Math.min(1, (stageWidth * 0.88 * artScale) / (left + right));
  // A viewport spans less than one period, so two complete phrases cannot meet on screen.
  const period = stageWidth + 1;
  canvas.width = period * 2;
  canvas.height = Math.ceil(ascent + descent + letterSize * 0.34);

  setFont(letterSize);
  const ink = context.createLinearGradient(0, 0, 0, canvas.height);
  ink.addColorStop(0, color + 'd6');
  ink.addColorStop(0.44, color);
  ink.addColorStop(1, color + '83');
  context.fillStyle = ink;

  const baseline = (canvas.height + ascent - descent) / 2;
  const start = (period / horizontalScale - right + left) / 2;
  context.scale(horizontalScale, 1);
  context.fillText(text, start, baseline);
  context.fillText(text, start + period / horizontalScale, baseline);
  return { canvas, period, letterSize };
}

function makeLetteringLayers(atlas, period, letterSize, scale) {
  const blockSize = Math.min(9 * scale, letterSize * 0.17);
  const grid = surface(2 * Math.ceil(period / blockSize), Math.ceil(atlas.height / blockSize));
  const gridContext = grid.getContext('2d');
  gridContext.imageSmoothingQuality = 'high';
  gridContext.drawImage(atlas, 0, 0, grid.width, grid.height);

  const pixels = surface(atlas.width, atlas.height);
  const pixelContext = pixels.getContext('2d');
  pixelContext.imageSmoothingEnabled = false;
  pixelContext.drawImage(grid, 0, 0, pixels.width, pixels.height);

  const blurred = surface(atlas.width, atlas.height);
  const blurContext = blurred.getContext('2d');
  if ('filter' in blurContext) {
    blurContext.filter = `blur(${Math.max(1.9 * scale, letterSize * 0.043)}px)`;
    blurContext.drawImage(atlas, 0, 0);
  } else {
    blurContext.imageSmoothingQuality = 'high';
    blurContext.drawImage(grid, 0, 0, blurred.width, blurred.height);
  }
  return {
    layers: [atlas, blurred, pixels],
    coverage: gridContext.getImageData(0, 0, grid.width / 2, grid.height),
  };
}

function wrap(value, period) {
  return ((value % period) + period) % period;
}

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function falloff(distance, peak, edge) {
  return smoothstep((edge - distance) / (edge - peak));
}

function mapRefraction(width, height, radius, radiusY, letterHeight, scale) {
  const center = width / 2;
  const reach = 2.55;
  // Keep the affected band within the central 40% of the visible lettering stage.
  const lensRadius = Math.min(radius, (width * 0.2) / reach);
  const lensRadiusY = radiusY * (lensRadius / radius);
  const start = Math.floor(center - reach * lensRadius);
  const limit = Math.ceil(center + reach * lensRadius);
  const unwarped = new Path2D();
  unwarped.rect(0, 0, start, height);
  unwarped.rect(limit, 0, width - limit, height);

  const strips = [];
  const step = Math.max(1, Math.round(2 * scale));
  const sample = (offset) => {
    const distance = Math.abs(offset) / lensRadius;
    const pull = smoothstep(distance / 1.06) * falloff(distance, 1.06, 2.4);
    return center + offset - Math.sign(offset) * lensRadius * 0.24 * pull;
  };
  const bend = (offset) => {
    const distance = Math.abs(offset) / lensRadius;
    const peak = offset < 0 ? 1.36 : 1.13;
    const lift = offset < 0 ? -0.23 : 0.18;
    return lensRadiusY * lift * smoothstep(distance / peak) * falloff(distance, peak, 2.48);
  };

  let sampleX = sample(start - center);
  let shift = bend(start - center);
  for (let x = start; x < limit; x += step) {
    const end = Math.min(limit, x + step);
    const distance = Math.abs((x + end) / 2 - center) / lensRadius;
    const nextSample = sample(end - center);
    const nextShift = bend(end - center);
    const stretchWeight = smoothstep((distance - 0.29) / 0.77) * falloff(distance, 1.06, 2.48);
    const stretch = 1 + rimStretch * stretchWeight;
    const nearRim = smoothstep(distance / 0.88);
    const pixels = 0.75 * falloff(distance, 0.42, 1.55);
    const blur = (1 - pixels) * (0.42 + 0.24 * nearRim) * falloff(distance, 1.12, reach);

    strips.push({
      x,
      width: end - x,
      sampleX,
      sampleWidth: nextSample - sampleX,
      y: (height - letterHeight * stretch) / 2 + shift,
      slope: (nextShift - shift) / (end - x),
      stretch,
      mix: [1 - blur - pixels, blur, pixels],
    });
    sampleX = nextSample;
    shift = nextShift;
  }
  return { unwarped, strips };
}

function drawWordmark(context, width, height, { layers, period, inkOpacity, refraction }, origin) {
  const [atlas] = layers;
  const left = wrap(origin, period) - period;
  const y = (height - atlas.height) / 2;

  context.globalAlpha = inkOpacity;
  context.save();
  context.clip(refraction.unwarped);
  for (let x = left; x < width; x += atlas.width) context.drawImage(atlas, x, y);
  context.restore();

  // Shear each sample along the curve so adjacent strips trace the same flowing baseline.
  for (const strip of refraction.strips) {
    const sampleX = wrap(strip.sampleX - origin, period);
    context.setTransform(1, strip.slope, 0, strip.stretch, strip.x, strip.y);
    for (let layer = 0; layer < layers.length; layer++) {
      const opacity = strip.mix[layer];
      if (opacity < 0.01) continue;
      context.globalAlpha = inkOpacity * opacity;
      context.drawImage(
        layers[layer],
        sampleX,
        0,
        strip.sampleWidth,
        atlas.height,
        0,
        0,
        strip.width,
        atlas.height,
      );
    }
  }
  context.resetTransform();
  context.globalAlpha = 1;
}

function mapLightSamples(
  context,
  outline,
  width,
  height,
  { radius, radiusY, refraction, layers, coverage },
) {
  const center = originiumSize / 2;
  const step = originiumSize / 15;
  const samples = [];
  const atlasHeight = layers[0].height;
  const letterTop = (height - atlasHeight) / 2;

  // Match the inverse of the lettering shear once per layout, in the crystal's SVG coordinates.
  for (let x = step / 2; x < originiumSize; x += step) {
    const localX = (x - center) / center;
    const destinationX = width / 2 + localX * radius;
    const strip = refraction.strips.find(
      ({ x, width }) => destinationX >= x && destinationX < x + width,
    );
    let sourceX = destinationX;
    let top = letterTop;
    const stretch = strip?.stretch ?? 1;
    if (strip) {
      const offset = destinationX - strip.x;
      sourceX = strip.sampleX + (offset * strip.sampleWidth) / strip.width;
      top = strip.y + offset * strip.slope;
    }

    for (let y = step / 2; y < originiumSize; y += step) {
      const localY = (y - center) / center;
      if (!context.isPointInPath(outline, localX, localY)) continue;
      const destinationY = height / 2 + localY * radiusY;
      const sourceY = (destinationY - top) / stretch;
      const row = Math.floor((sourceY / atlasHeight) * coverage.height);
      samples.push({ x, y, sourceX, row });
    }
  }

  return samples;
}

function measureOverlapLight({ coverage, lightSamples, period }, origin) {
  const { data, width, height } = coverage;
  let totalInk = 0;
  let weightedX = 0;
  let weightedY = 0;
  let weightedDistance = 0;
  for (const { x, y, sourceX, row } of lightSamples) {
    if (row < 0 || row >= height) continue;
    const column = wrap(((sourceX - origin) * width) / period, width);
    const left = Math.floor(column);
    const right = (left + 1) % width;
    const rowStart = row * width;
    const leftAlpha = data[(rowStart + left) * 4 + 3];
    const rightAlpha = data[(rowStart + right) * 4 + 3];
    const ink = (leftAlpha + (rightAlpha - leftAlpha) * (column - left)) / 255;
    totalInk += ink;
    weightedX += x * ink;
    weightedY += y * ink;
    weightedDistance += (x * x + y * y) * ink;
  }

  if (!totalInk) return null;
  const opacity = reflectionPeak * smoothstep((totalInk / lightSamples.length - 0.025) / 0.3);
  if (!opacity) return null;

  const x = weightedX / totalInk;
  const y = weightedY / totalInk;
  const spread = Math.sqrt(Math.max(0, weightedDistance / totalInk - x * x - y * y));
  const center = originiumSize / 2;
  // Let a crossing through the center reach the rim, without forcing its bright spot to one side.
  const radius = Math.max(25 + 1.25 * spread, 73 - Math.hypot(x - center, y - center));
  return { x, y, radius, opacity };
}

function originiumLightLevels(previous, target, frameTime, elapsed) {
  const responseTime = target > previous ? 130 : 180;
  const next = target + (previous - target) * Math.exp(-frameTime / responseTime);
  const presence = target === 0 && next < 0.012 ? 0 : next;
  const breathPhase = (elapsed % breathPeriod) / breathPeriod;
  const pulse = 0.32 + 0.68 * ((1 - Math.cos(breathPhase * 2 * Math.PI)) / 2);
  const exposure = presence * pulse;
  const { rimOpacity, arcOpacity, arcSpread } = originiumIdleLighting;

  return {
    presence,
    pulse,
    exposure,
    rimOpacity: rimOpacity + (1 - rimOpacity) * exposure,
    arcOpacity: arcOpacity + (1 - arcOpacity) * exposure,
    arcSpread: arcSpread + (1.22 - arcSpread) * presence,
  };
}

function createOutline() {
  const path = new Path2D();
  path.moveTo(...outlineVertices[0]);
  for (const vertex of outlineVertices.slice(1)) path.lineTo(...vertex);
  path.closePath();
  return path;
}

function makeOverlapMask(outline, radius, radiusY, scale) {
  const mask = surface(Math.ceil(radius * 2), Math.ceil(radiusY * 2));
  const context = mask.getContext('2d');
  context.translate(mask.width / 2, mask.height / 2);
  context.scale(radius, radiusY);
  context.clip(outline);
  if ('filter' in context) {
    context.filter = `blur(${2 * scale}px)`;
    context.scale(0.96, 0.96);
  }
  context.globalAlpha = 0.35;
  context.fill(outline);
  return mask;
}

function unitTangent([x, y], [nextX, nextY]) {
  const dx = nextX - x;
  const dy = nextY - y;
  const length = Math.hypot(dx, dy);
  return [dx / length, dy / length];
}

function facetRay(indices, side, separation) {
  const [first, next, previous, exit] = indices.map((index) =>
    outlineVertices[index].map((coordinate) => coordinate * originiumRimScale),
  );
  const entryTangent = unitTangent(first, next);
  const exitTangent = unitTangent(previous, exit);
  const entryFraction = side > 0 ? 0.14 : 0.44;
  const entry = first.map(
    (coordinate, axis) => coordinate + (next[axis] - coordinate) * entryFraction,
  );
  const entryHandle = side > 0 ? 0.42 : 0.28;
  const incomingY = -side * (0.028 + separation * 0.48);
  const outgoingY = side * (-0.055 - separation * 0.65);
  const path = new Path2D();

  // Meet the straight portions of the first facets so the incoming rays split without crossing.
  path.moveTo(-3.55, incomingY);
  path.bezierCurveTo(
    -2.15,
    incomingY,
    entry[0] - entryTangent[0] * entryHandle,
    entry[1] - entryTangent[1] * entryHandle,
    ...entry,
  );
  path.moveTo(...exit);
  path.bezierCurveTo(
    exit[0] + exitTangent[0] * 0.57,
    exit[1] + exitTangent[1] * 0.57,
    2.06,
    outgoingY,
    3.55,
    outgoingY,
  );
  return path;
}

function drawLensRays(context, width, height, { radius, radiusY, glow }, rays, exposure) {
  if (!exposure) return;
  context.save();
  context.translate(width / 2, height / 2);
  context.scale(radius, radiusY);
  context.lineCap = 'round';

  const taper = context.createLinearGradient(-3.55, 0, 3.55, 0);
  taper.addColorStop(0, glow + '00');
  taper.addColorStop(0.25, glow + '30');
  taper.addColorStop(0.39, glow + '16');
  taper.addColorStop(0.61, glow + '16');
  taper.addColorStop(0.74, glow + '30');
  taper.addColorStop(1, glow + '00');
  context.strokeStyle = taper;
  context.shadowColor = glow;
  context.shadowBlur = radius * 0.026;
  context.lineWidth = Math.max(0.0072, 0.65 / radius);
  for (const { path, weight } of rays) {
    context.globalAlpha = weight * exposure;
    context.stroke(path);
  }
  context.restore();
}

export function initWordmarkMotion(masthead) {
  const canvas = masthead.querySelector('.wordmarkScene');
  const context = canvas.getContext('2d');
  const lettering = surface(1, 1);
  const letteringContext = lettering.getContext('2d');
  if (!context || !letteringContext) return;

  const title = masthead.querySelector('.wordmarkTitle');
  const crystal = masthead.querySelector('.heroOriginium');
  const light = crystal.querySelector('[data-originium-light]');
  const rimBase = crystal.querySelector('.originiumRimBase');
  const rimArc = crystal.querySelector('.originiumRimArc');
  const engravings = crystal.querySelector('[data-originium-engravings]');
  const reflection = crystal.querySelector('[data-originium-reflection]');
  const reflectionStrength = crystal.querySelector('[data-originium-reflection-strength]');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const wordmark = (canvas.dataset.wordmark ?? title.textContent.trim()).toUpperCase();
  const outline = createOutline();
  const crown = [9, 10, 1, 2];
  const base = [8, 7, 5, 4];
  const rays = [
    { path: facetRay(crown, 1, 0.05), weight: 0.67 },
    { path: facetRay(crown, 1, 0.18), weight: 0.32 },
    { path: facetRay(base, -1, 0.05), weight: 0.54 },
    { path: facetRay(base, -1, 0.16), weight: 0.27 },
  ];
  let scene;
  let visible = false;
  let elapsed = 0;
  let frameId = 0;
  let lastTime = 0;
  let presence = 0;

  function paintOriginiumLight(lighting, phase, reflectedOpacity) {
    light.setAttribute('gradientTransform', originiumLightTransform(phase, lighting.arcSpread));
    rimBase.setAttribute('opacity', String(lighting.rimOpacity));
    rimArc.setAttribute('opacity', String(lighting.arcOpacity));
    engravings.setAttribute('opacity', String(lighting.exposure));
    reflectionStrength.setAttribute('opacity', String(reflectedOpacity));
  }

  function draw(frameTime = 0) {
    const { width, height } = canvas;
    const { overlapMask, period } = scene;
    const wordmarkPhase = (elapsed % wordmarkPeriod) / wordmarkPeriod;
    const origin = width / 2 - period * (0.5 + wordmarkPhase);
    const overlap = measureOverlapLight(scene, origin);
    const overlapOpacity = overlap?.opacity ?? 0;
    const lighting = originiumLightLevels(
      presence,
      overlapOpacity / reflectionPeak,
      frameTime,
      elapsed,
    );
    presence = lighting.presence;

    // Attenuate the letters in their own layer so the light can show through the overlap.
    letteringContext.clearRect(0, 0, width, height);
    drawWordmark(letteringContext, width, height, scene, origin);
    letteringContext.globalCompositeOperation = 'destination-out';
    letteringContext.drawImage(
      overlapMask,
      (width - overlapMask.width) / 2,
      (height - overlapMask.height) / 2,
    );
    letteringContext.globalCompositeOperation = 'source-over';

    context.clearRect(0, 0, width, height);
    drawLensRays(context, width, height, scene, rays, lighting.exposure);
    context.drawImage(lettering, 0, 0);
    if (overlap) {
      reflection.setAttribute(
        'gradientTransform',
        `translate(${overlap.x} ${overlap.y}) scale(${overlap.radius})`,
      );
    }
    const reflectedOpacity = Math.min(overlapOpacity, presence * reflectionPeak) * lighting.pulse;
    paintOriginiumLight(lighting, (elapsed % lensPeriod) / lensPeriod, reflectedOpacity);
  }

  function tick(time) {
    const frameTime = lastTime ? Math.min(time - lastTime, 64) : 0;
    elapsed += frameTime;
    lastTime = time;
    draw(frameTime);
    frameId = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    const stage = document.documentElement.dataset.startup;
    const loading = stage === 'loading' || stage === 'aligning';
    const running = scene && motion.matches && visible && !document.hidden && !loading;
    if (!running) {
      cancelAnimationFrame(frameId);
      frameId = 0;
      lastTime = 0;
    } else if (!frameId) {
      frameId = requestAnimationFrame(tick);
    }
  }

  function rebuild() {
    if (!motion.matches) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;

    const scale = Math.min(devicePixelRatio || 1, 1.7, 2100 / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    lettering.width = canvas.width;
    lettering.height = canvas.height;
    const type = getComputedStyle(title.parentElement);
    const palette = getComputedStyle(canvas);
    const glow = palette.getPropertyValue('--lens-glow').trim();
    const diameter = Number.parseFloat(getComputedStyle(crystal).width);
    const radius = (diameter * canvas.width) / (2 * width);
    const radiusY = (diameter * canvas.height) / (2 * height);
    const crystalScale = Number.parseFloat(type.getPropertyValue('--originium-scale'));
    const artScale = Number.parseFloat(type.getPropertyValue('--masthead-art-scale'));
    // Match the ratio to the visible letter height at maximum refraction.
    const inkHeight = (radiusY * 2) / (crystalScale * (1 + rimStretch));
    const ink = palette.getPropertyValue('--wordmark-ink').trim();
    const {
      canvas: atlas,
      period,
      letterSize,
    } = renderLettering(wordmark, type.fontFamily, inkHeight, ink, canvas.width, artScale);
    scene = {
      ...makeLetteringLayers(atlas, period, letterSize, scale),
      period,
      inkOpacity: Number.parseFloat(palette.getPropertyValue('--wordmark-opacity')),
      radius,
      radiusY,
      refraction: mapRefraction(canvas.width, canvas.height, radius, radiusY, atlas.height, scale),
      overlapMask: makeOverlapMask(outline, radius, radiusY, scale),
      glow,
    };
    scene.lightSamples = mapLightSamples(
      letteringContext,
      outline,
      canvas.width,
      canvas.height,
      scene,
    );

    draw();
    masthead.setAttribute('data-motion-ready', '');
    syncPlayback();
  }

  function prepareLettering() {
    if (!motion.matches) return;
    rebuild();
    return document.fonts.load(`700 16px ${letteringFamily}`, wordmark).then(rebuild, () => {});
  }

  const layout = new ResizeObserver(rebuild);
  layout.observe(canvas);
  layout.observe(crystal);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(canvas);

  motion.addEventListener('change', () => {
    if (!motion.matches) {
      presence = 0;
      paintOriginiumLight(originiumLightLevels(0, 0, 0, 0), 0, 0);
    }
    prepareLettering();
    syncPlayback();
  });
  document.addEventListener('visibilitychange', syncPlayback);
  window.addEventListener('archive:opening', syncPlayback, { once: true });
  window.addEventListener('pageshow', syncPlayback);
  window.addEventListener('reader:appearance', rebuild);
  return prepareLettering();
}
