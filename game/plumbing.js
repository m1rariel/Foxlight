import { CELL } from './grid.js';

export const tankCapacity = 8;
const liquids = new Set(['water', 'lava', 'honey', 'poison', 'dew']);
const parts = new Set(['tank', 'pump', 'pipe']);
const key = (x, y) => `${x},${y}`;
const positioned = entry => Number.isSafeInteger(entry?.x) && Number.isSafeInteger(entry?.y) &&
  entry.x % CELL === 0 && entry.y % CELL === 0;
const validTank = tank => tank?.item === 'tank' && Number.isInteger(tank.amount) &&
  tank.amount >= 0 && tank.amount <= tankCapacity &&
  (tank.amount === 0 ? tank.liquid === null : liquids.has(tank.liquid));

// Empty tanks have no liquid type. Invalid save data never creates volume.
export function restorePlumbing(entry, raw) {
  if (entry?.item === 'tank') {
    const valid = Number.isInteger(raw?.amount) && raw.amount > 0 && raw.amount <= tankCapacity && liquids.has(raw.liquid);
    const amount = valid ? raw.amount : 0;
    const liquid = valid ? raw.liquid : null;
    Object.assign(entry, {liquid, amount});
  } else if (entry?.item === 'pump') {
    const enabled = raw?.enabled === true, reverse = raw?.reverse === true;
    const elapsed = enabled && Number.isFinite(raw?.elapsed) && raw.elapsed >= 0 && raw.elapsed < 1 ? raw.elapsed : 0;
    Object.assign(entry, {enabled, reverse, elapsed});
  }
}

export function drawWater(tank) {
  if (!validTank(tank) || tank.liquid !== 'water') return false;
  if (--tank.amount === 0) tank.liquid = null;
  return true;
}

export function transferBucket(g, tank) {
  if (!g?.decor?.includes(tank) || !validTank(tank)) return false;
  if (g.bucket === null || g.bucket === undefined) {
    if (!tank.amount) return false;
    g.bucket = tank.liquid;
    if (--tank.amount === 0) tank.liquid = null;
    return true;
  }
  if (!liquids.has(g.bucket) || tank.amount >= tankCapacity ||
      (tank.amount && tank.liquid !== g.bucket)) return false;
  tank.liquid = g.bucket;
  tank.amount++;
  g.bucket = null;
  return true;
}

function network(decor) {
  const cells = new Map();
  for (const entry of decor) {
    if (!parts.has(entry?.item) || !positioned(entry)) continue;
    const at = key(entry.x, entry.y);
    // Overlapping components are ambiguous and cannot conduct liquid.
    cells.set(at, cells.has(at) ? null : entry);
  }
  return cells;
}

function side(cells, x, y) {
  const tanks = new Set(), pipes = new Set(), queue = [[x, y]], seen = new Set();
  for (let i = 0; i < queue.length; i++) {
    const [u, v] = queue[i], at = key(u, v);
    if (seen.has(at)) continue;
    seen.add(at);
    const entry = cells.get(at);
    if (entry?.item === 'tank') { tanks.add(entry); continue; }
    if (entry?.item !== 'pipe') continue;
    pipes.add(at);
    queue.push([u-CELL,v], [u+CELL,v], [u,v-CELL], [u,v+CELL]);
  }
  return {tanks, pipes};
}

function connection(cells, pump) {
  const left = side(cells, pump.x-CELL, pump.y), right = side(cells, pump.x+CELL, pump.y);
  if (left.tanks.size !== 1 || right.tanks.size !== 1 || !left.pipes.size && !right.pipes.size ||
      [...left.pipes].some(at => right.pipes.has(at))) return null;
  const a = [...left.tanks][0], b = [...right.tanks][0];
  if (a === b || !validTank(a) || !validTank(b)) return null;
  return pump.reverse ? [b, a] : [a, b];
}

// One whole unit per second. Only an active, connected route accrues time;
// an empty source, a full receiver or a broken pipe cannot bank a future burst.
export function tickPumps(g, dt) {
  if (!Number.isFinite(dt) || dt <= 0 || !Array.isArray(g?.decor)) return;
  if (!g.decor.some(d=>d.item==='pump' && (d.enabled || d.elapsed))) return;
  const cells = network(g.decor);
  for (const pump of g.decor) {
    if (pump?.item !== 'pump') continue;
    const route = pump.enabled === true && positioned(pump) && cells.get(key(pump.x,pump.y)) === pump && connection(cells,pump);
    const [source, target] = route || [];
    if (!route || !source.amount || target.amount >= tankCapacity ||
        (target.amount && target.liquid !== source.liquid)) {
      pump.elapsed = 0;
      continue;
    }
    const elapsed = Number.isFinite(pump.elapsed) && pump.elapsed >= 0 && pump.elapsed < 1 ? pump.elapsed : 0;
    const time = elapsed + dt;
    const amount = Math.min(Math.floor(time + 1e-9), source.amount, tankCapacity-target.amount);
    if (amount) {
      target.liquid = source.liquid;
      target.amount += amount;
      source.amount -= amount;
      if (!source.amount) source.liquid = null;
    }
    pump.elapsed = !source.amount || target.amount === tankCapacity ? 0 : Math.max(0, time-amount);
    if (pump.elapsed >= 1) pump.elapsed = 0;
  }
}
