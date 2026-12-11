import {
  originiumDiamond,
  originiumFacetLines,
  originiumOutline,
  originiumSize,
} from '../lib/originium-shape.js';

export function GET() {
  const points = originiumOutline.map(([x, y]) => `${x},${y}`).join(' ');
  const size = originiumSize + 12;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 ${size} ${size}"
    fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round">
  <style>
    :root { color: #2e3d31; }
    @media (prefers-color-scheme: dark) { :root { color: #e4e9df; } }
  </style>
  <polygon points="${points}" stroke-width="9"/>
  <path d="${originiumFacetLines}" stroke-width="6"/>
  <path d="${originiumDiamond}" stroke-width="6"/>
</svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
