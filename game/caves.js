import { CELL } from './grid.js';

// Chambers stay below the surface's maximum row (21). The caller retains
// the solid bottom row and the background layer, independently of this field.
const TOP = 26, WIDTH = 48, HEIGHT = 28;

function hash(seed, x, y) {
  let value = (seed ^ Math.imul(x, 0x45d9f3b) ^ Math.imul(y, 0x27d4eb2d)) >>> 0;
  value = Math.imul(value ^ value >>> 16, 0x7feb352d);
  value = Math.imul(value ^ value >>> 15, 0x846ca68b);
  return (value ^ value >>> 16) >>> 0;
}

function ellipse(x, y, rx, ry) {
  return x * x / (rx * rx) + y * y / (ry * ry);
}

// World pixels, aligned to CELL by the grid. A fixed number of integer hashes
// and ellipse samples makes lookup independent of map size and query order.
export function underground(seed, x, y) {
  if (!Number.isInteger(seed) || !Number.isFinite(x) || !Number.isFinite(y)) return 'stone';
  const column = Math.floor(x / CELL), row = Math.floor(y / CELL);
  if (row < TOP) return 'stone';
  const zoneX = Math.floor(column / WIDTH), zoneY = Math.floor((row - TOP) / HEIGHT);
  const shape = hash(seed, zoneX, zoneY);
  const dx = column - zoneX * WIDTH - (18 + shape % 11);
  const dy = row - TOP - zoneY * HEIGHT - (8 + (shape >>> 4) % 3);
  // Overlapping lobes create connected, uneven floors and ceilings. All lobes
  // and their ore shells fit inside the sector, including negative world x.
  const distance = Math.min(
    ellipse(dx, dy, 9 + (shape >>> 8) % 5, 5 + (shape >>> 12) % 3),
    ellipse(dx - 6, dy - 3, 8 + (shape >>> 16) % 4, 4 + (shape >>> 20) % 3),
    ellipse(dx + 6, dy - 4, 6 + (shape >>> 24) % 4, 4 + (shape >>> 28) % 2),
  );
  if (distance < 1) return null;
  // Coarse samples form short veins in the rock shell, rather than floating
  // ore in empty space or a continuous artificial lining around every cave.
  if (distance < 1.5 && hash(seed ^ 0x9e3779b9, Math.floor(column / 2), Math.floor(row / 2)) % 4 === 0)
    return 'ore';
  return 'stone';
}
