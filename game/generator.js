import { excavations } from './mines.js';
import { regions, SKY_TOP } from './biomes.js';
import { underground } from './caves.js';
import { strata } from './strata.js';
import { CELL, createGrid } from './grid.js';
import { fluidSites } from './fluid-sites.js';
import { ground as valleyGround, SPAWN } from './valley.js';
import { oreVeins } from './ore-veins.js';

export const GENERATOR_VERSION = 9;
export const SIZES = { small: [1200, 500], medium: [2400, 900], large: [4800, 1800] };
// Keep the first valley's story objects on their original foundations.
const VALLEY_WEST = -656, VALLEY_EAST = 1664;
const SEGMENT = 16, MIN_ROW = 6, MAX_ROW = 21;

export function supportedMap(parameters) {
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) return false;
  const { seed, size, generatorVersion } = parameters;
  if (!Number.isInteger(seed) || seed < 0 || seed > 999999 ||
      typeof size !== 'string' || !Object.hasOwn(SIZES, size) ||
      !(generatorVersion === 1 && size === 'small' || [2, 3, 4, 5, 6, 7, 8, GENERATOR_VERSION].includes(generatorVersion))) return false;
  return true;
}

// Directory previews need the same limits without building terrain.
export function mapBounds(size, generatorVersion) {
  const half = SIZES[size][0] * CELL / 2;
  const top = generatorVersion >= 3 ? SKY_TOP : 0;
  return {west:SPAWN-half,east:SPAWN+half,top,bottom:top + SIZES[size][1] * CELL};
}

// The library can verify the biome of a saved entrance without generating terrain.
export function mapRegions(seed) {
  return regions(seed, VALLEY_WEST, VALLEY_EAST);
}

export function generateMap(parameters) {
  if (!supportedMap(parameters)) return null;
  const { seed, size, generatorVersion } = parameters;
  const [WIDTH] = SIZES[size];

  const {west,east,top,bottom} = mapBounds(size, generatorVersion);
  const zones = generatorVersion >= 3 ? mapRegions(seed) : null;
  const tunnels = generatorVersion >= 5 ? excavations(seed, west/CELL, WIDTH, bottom/CELL, generatorVersion >= 6) : null;
  const bedrock = generatorVersion >= 4 && generatorVersion < 7 ? strata(seed, zones.biomeAt, bottom / CELL - 2, tunnels) : null;
  const rows = new Uint8Array(WIDTH);
  const first = (VALLEY_WEST - west) / CELL;
  const last = (VALLEY_EAST - west) / CELL - 1;
  for (let column = first; column <= last; column++)
    rows[column] = valleyGround(west + column * CELL) / CELL;

  // Generate each side from its valley bank, so the join is gradual too.
  // Integer arithmetic in the PRNG makes v1 independent of global randomness.
  function extend(start, direction, salt) {
    let state = (seed ^ salt) >>> 0;
    for (let column = start; column + direction >= 0 && column + direction < WIDTH;) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const target = MIN_ROW + Math.floor(state / 4294967296 * (MAX_ROW - MIN_ROW + 1));
      const initial = rows[column];
      for (let step = 1; step <= SEGMENT; step++) {
        const next = column + direction * step;
        if (next < 0 || next >= WIDTH) break;
        const t = step / SEGMENT, smooth = t * t * (3 - 2 * t);
        rows[next] = Math.round(initial + (target - initial) * smooth);
      }
      column += direction * SEGMENT;
    }
  }
  extend(first, -1, 0x7f4a7c15);
  extend(last, 1, 0x9e3779b9);

  if (zones) {
    for (let i = 0; i < WIDTH; i++) {
      const x = west + i * CELL;
      const biome = zones.biomeAt(x, 0);
      if (biome === 'desert') rows[i] = Math.round(14 + (rows[i] - 14) * 0.45);
      if (biome === 'frost') rows[i] = Math.max(4, rows[i] - 5);
    }
    // Preserve walkable slopes on both sides of each biome boundary.
    for (const [start, step] of [[first, -1], [last, 1]]) {
      for (let i = start + step; i >= 0 && i < WIDTH; i += step) {
        const previous = rows[i - step];
        rows[i] = Math.min(previous + 1, Math.max(previous - 1, rows[i]));
      }
    }
  }

  function ground(x) {
    if (!Number.isFinite(x)) return NaN;
    const column = Math.max(0, Math.min(WIDTH - 1, Math.floor((x - west) / CELL)));
    return rows[column] * CELL;
  }

  function terrainAt(x, y, layer, resources) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < west || x >= east ||
        y < top || y >= bottom || (layer !== 'front' && layer !== 'back')) return null;
    if (y < 0) return zones.island(x, y, layer);
    const depth = y - ground(x);
    if (depth < 0) return null;
    if (layer === 'back') return 'stone';
    if (depth < CELL * 2) {
      if (generatorVersion>=8) {
        const biome=zones.biomeAt(x,y);
        if (biome==='desert') return 'sand';
        if (biome==='frost') return depth>=CELL || (Math.floor(x/(6*CELL))+seed)%3===0 ? 'ice' : 'snow';
      }
      return 'dirt';
    }
    if (generatorVersion >= 7) {
      if (y >= bottom - CELL) return 'stone';
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
      if (!rockAt(cx, cy)) return null;
      const ore=resources && ores(cx,cy);
      if (ore) return ore;
      // Start gravel only on stable rock, never in a protected opening or ore vein.
      if (generatorVersion>=8 && cy>=26 && rockAt(cx,cy+1) &&
          ((Math.imul(Math.floor(cx/3),73856093)^Math.imul(cy,19349663)^seed) & 15)===0) return 'gravel';
      return 'stone';
    }
    // Version 1 saves contain only deltas against uninterrupted rock.
    if (generatorVersion === 1 || y < 26 * CELL || y >= bottom - CELL) return 'stone';
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    if (bedrock) return bedrock(cx, cy);
    const rock = underground(seed, cx * CELL, cy * CELL);
    if (rock === 'ore' && zones?.biomeAt(x, y) === 'depths' &&
        ((Math.floor(cx / 2) + Math.floor(cy / 2) + seed) & 3) === 0) return 'rareOre';
    return rock;
  }

  // From v7 onward, only the holes in the v6 layout matter here.
  // The old vein type is discarded in favour of the current resources.
  function rockAt(cx, cy) {
    const x = cx * CELL, y = cy * CELL;
    return x >= west && x < east && y >= ground(x) + 2 * CELL && y < bottom - CELL &&
      (cy < 26 || !tunnels(cx, cy));
  }
  function baseAt(x,y,layer) { return terrainAt(x,y,layer,true); }
  // Resources replace rock without changing its outline. Find fluid sources on
  // that same outline before assigning ores, avoiding ore/fluid recursion.
  let fluidCells;
  function dryAt(cx,cy) {
    if (!fluidCells) {
      const outline={west,east,top,bottom,ground,tunnels,biomeAt:zones.biomeAt,
        baseAt:(x,y,layer)=>terrainAt(x,y,layer,false)};
      const sources=fluidSites({map:outline,mapSpec:{seed,size,generatorVersion},grid:createGrid()});
      fluidCells=new Set(sources.map(([x,y])=>`${x},${y}`));
    }
    return !fluidCells.has(`${cx*CELL},${cy*CELL}`);
  }
  const ores = generatorVersion >= 7 ? oreVeins(seed, zones.biomeAt, ground, rockAt,
    {generatorVersion,dryAt}) : null;

  return { west, east, top, bottom, ground, baseAt, ...(tunnels && { tunnels }), ...(zones && { biomeAt: zones.biomeAt, secretAt: zones.secretAt }) };
}
