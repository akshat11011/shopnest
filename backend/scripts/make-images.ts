/**
 * Draws the demo catalog's product images (SVG) into public/products.
 * Run once after changing seedData.ts:  npx tsx scripts/make-images.ts
 */
import fs from 'fs';
import path from 'path';
import { SEED_PRODUCTS } from '../src/seedData';
import { slugify } from '../src/models/Product';

const out = path.resolve(__dirname, '../public/products');
fs.mkdirSync(out, { recursive: true });

for (const p of SEED_PRODUCTS) {
  const h = p.hue;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="hsl(${h} 70% 92%)"/>
      <stop offset="1" stop-color="hsl(${(h + 40) % 360} 65% 80%)"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.45" r="0.5">
      <stop offset="0" stop-color="#fff" stop-opacity="0.85"/>
      <stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="800" fill="url(#bg)"/>
  <circle cx="400" cy="370" r="260" fill="url(#glow)"/>
  <ellipse cx="400" cy="610" rx="170" ry="22" fill="hsl(${h} 40% 30%)" opacity="0.18"/>
  <text x="400" y="470" font-size="300" text-anchor="middle" font-family="Segoe UI Emoji, Apple Color Emoji, Noto Color Emoji, sans-serif">${p.emoji}</text>
</svg>
`;
  fs.writeFileSync(path.join(out, `${slugify(p.name)}.svg`), svg);
}
console.log(`wrote ${SEED_PRODUCTS.length} images to ${out}`);
