// Hash the full source speaker label: identical labels keep their color across chapters.
export function speakerColor(name) {
  let hash = 2166136261;
  for (const c of name) {
    hash ^= c.codePointAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const h = hash >>> 0;
  const hue = ((h / 4294967296) * 360).toFixed(6),
    s = 50 + ((h >>> 20) % 20);
  return `light-dark(hsl(${hue} ${s}% ${24 + ((h >>> 16) % 4)}%), hsl(${hue} ${s}% ${74 + ((h >>> 16) % 7)}%))`;
}
