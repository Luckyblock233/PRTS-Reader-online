export const originiumSize = 120;
export const originiumIdleLighting = { rimOpacity: 0, arcOpacity: 0.33, arcSpread: 0.66 };
export const wordmarkArcSpread = 1.15;

export function originiumLightTransform(phase = 0, spread = originiumIdleLighting.arcSpread) {
  const center = originiumSize / 2;
  const rotation = `rotate(${phase * 360 - 52} ${center} ${center})`;
  // Stretch along the rim while keeping the falloff toward the center fixed.
  return `${rotation} translate(0 ${center}) scale(1 ${spread}) translate(0 ${-center})`;
}

export const originiumOutline = [
  [65, 1],
  [92, 13],
  [110, 36],
  [119, 64],
  [100, 95],
  [74, 117],
  [45, 119],
  [18, 102],
  [1, 68],
  [11, 38],
  [34, 14],
];

export const originiumFacetLines =
  'M34 14 42 32 30 70 44 92 18 102M42 32 72 25 87 39 96 66 85 90 68 103 44 92M87 39l23-3M85 90l15 5m-32 8 6 14';
export const originiumDiamond = 'M58 44 68 37 78 46 67 55Z';

// Shared by the crystal's unlit surface and its illuminated facets.
export const originiumEtchings = [
  { d: originiumFacetLines, width: 1.22, opacity: 0.75 },
  { d: 'M42 32 72 25 87 39m8 55 11-17 7-14', width: 1.4, opacity: 0.72 },
  { d: 'M39 30 48 26 73 18 90 28M108 62 97 86 79 102', width: 1.3, opacity: 0.44 },
  { d: originiumDiamond, width: 2.15, opacity: 1 },
  {
    d: 'M59 52 53 60 57 64m13-8 6 6-4 5m-25-14-5 12 4 6m21 0 4 4-5 5m10 7-5 4-11-1',
    width: 1.12,
    opacity: 0.62,
  },
];
