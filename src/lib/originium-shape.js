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
