export const originiumSize = 120;
export const originiumRimScale = 1.15;
export const originiumIdleLighting = { rimOpacity: 0.1, arcOpacity: 0.53, arcSpread: 0.66 };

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
