import { CELL } from './grid.js';
import { hollow } from './hollows.js';

export function hash(seed, x, y) {
  let n = seed ^ Math.imul(x, 0x7feb352d) ^ Math.imul(y, 0x846ca68b);
  n = Math.imul(n ^ n >>> 16, 0x21f0aaad);
  n = Math.imul(n ^ n >>> 15, 0x735a2d97);
  return (n ^ n >>> 15) >>> 0;
}

// A bent, four-connected path. Jitter both axes jointly so consecutive
// deposits don't line up in rows. Shift the sector origin for each map.
function vein(seed, x, y, deep) {
  x += seed % 10;
  y += (seed >>> 4) % 10;
  const zx = Math.floor(x/10), zy = Math.floor(y/10);
  const h = hash(seed ^ 0x2b57bc91, zx, zy);
  const lx = x - zx * 10, ly = y - zy * 10;
  let px = 2 + h % 6, py = 2 + (h >>> 5) % 6;
  let dx = px < 5 ? 1 : -1, dy = py < 5 ? 1 : -1;
  const length = 3 + (h >>> 10) % 7;
  for (let i = 0; i < length; i++) {
    if (px === lx && py === ly)
      return deep && (h >>> 24) % 5 === 0 ? 'rareOre' : 'ore';
    if ((h >>> (14 + i)) & 1) px += dx;
    else py += dy;
    if (px === 9 || py === 9 || px === 0 || py === 0) break;
  }
  return 'stone';
}

// Cache only the immutable base. Grid edits are always resolved first.
export function strata(seed, biomeAt, lastRow, tunnels) {
  const keys = new Int32Array(128 * 128).fill(-1);
  const values = new Array(keys.length);
  return (x,y) => {
    const index = (x & 127) + (y & 127) * 128;
    const key = y * 8192 + x;
    if (keys[index] !== key) {
      values[index] = (tunnels ? tunnels(x,y) : hollow(seed,x,y-26,lastRow-26)) ? null :
        vein(seed,x,y,biomeAt(x*CELL,y*CELL) === 'depths');
      keys[index] = key;
    }
    return values[index];
  };
}
