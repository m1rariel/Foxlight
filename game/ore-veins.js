import { CELL } from './grid.js';
import { hash } from './strata.js';

export const ORES = Object.freeze(['copperOre', 'tinOre', 'ironOre', 'silverOre', 'goldOre', 'cobaltOre', 'titaniumOre']);

// Surface regions continue underground: biomeAt intentionally calls all upper
// caves crystal, so use both the surface region and the actual depth here.
export function oreZone(biomeAt, ground, x, y) {
  if (y < ground(x) + 2 * CELL) return null;
  const biome = biomeAt(x, y), surface = biomeAt(x, 0), row = y / CELL;
  if (biome === 'depths') return 'titaniumOre';
  if (surface === 'valley' && row < 40) return 'copperOre';
  if (surface === 'valley' && row >= 40 && row < 60) return 'ironOre';
  if (row >= 26 && row < 54 && surface === 'mushroom') return 'tinOre';
  if (row >= 26 && row < 54 && surface === 'frost') return 'silverOre';
  if (row >= 26 && row < 74 && surface === 'desert') return 'goldOre';
  return biome === 'crystal' && row >= 54 ? 'cobaltOre' : null;
}

// A separated, bent four-connected seam in each ten-cell sector. Cavities
// split seams into runs; discard singletons and pairs rather than filling air.
// Bounded caching keeps looking around large worlds independent of save size.
export function oreVeins(seed, biomeAt, ground, rockAt, {generatorVersion=7,dryAt=()=>true}={}) {
  function eligible(id,cx,cy) {
    if (generatorVersion<9) return true;
    if (id==='copperOre') {
      // A slope column has a surface step at either immediate neighbour.
      const x=cx*CELL;
      return ground(x-CELL)!==ground(x) || ground(x+CELL)!==ground(x);
    }
    if (id==='titaniumOre') {
      // The ore itself is a natural ledge: 16px support under a 12x32px
      // hero, with two untouched air cells overhead, both free of sources.
      return !rockAt(cx,cy-1) && !rockAt(cx,cy-2) &&
        dryAt(cx,cy-1) && dryAt(cx,cy-2);
    }
    return true;
  }
  const cache = new Map();
  return (x, y) => {
    const sx = Math.floor(x / 10), sy = Math.floor(y / 10), key = `${sx},${sy}`;
    if (!cache.has(key)) {
      const h = hash(seed ^ 0x6a09e667, sx, sy);
      const cells = new Map(), run = [];
      let px = sx * 10 + 1 + h % 3, py = sy * 10 + 1 + (h >>> 4) % 3;
      let previous;
      const flush = () => {
        if (run.length >= 3) for (const [cx, cy] of run) cells.set(`${cx},${cy}`, previous);
        run.length = 0;
      };
      for (let i = 0; i < 13 && px < sx * 10 + 9 && py < sy * 10 + 9; i++) {
        const zone = oreZone(biomeAt, ground, px * CELL, py * CELL);
        const id = eligible(zone,px,py) ? zone : null;
        if (!id || id !== previous || !rockAt(px, py)) flush();
        if (id && rockAt(px, py)) run.push([px, py]);
        previous = id;
        if ((h >>> (i + 9)) & 1) px++;
        else py++;
      }
      flush();
      if (cache.size >= 512) cache.delete(cache.keys().next().value);
      cache.set(key, cells);
    }
    return cache.get(key).get(`${x},${y}`) ?? null;
  };
}
