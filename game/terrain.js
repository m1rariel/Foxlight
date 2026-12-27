import { addStock, removeStock, stockCount, stockRoom } from './inventory.js';
import { decorAt, decorTarget, editDecor } from './decor.js';
import { filled } from './water.js';
import { buildingMaterials, wakeMaterial } from './materials.js';
import { noteMining } from './professions.js';
import { CELL, hasFrontEdit, hasPlacedWall, materialAt, mine, place } from './grid.js';
import { ground, WEST, EAST } from './valley.js';
import { ORES } from './ore-veins.js';

// Bounds of the editable valley, before generated worlds become available.
export const WORLD_BOTTOM = CELL * 64;
const halfWidth = 6, height = 32;
const origin = p => Math.floor(p / CELL) * CELL;

export function baseAt(x, y, layer) {
  const depth = y - ground(x);
  if (depth < 0) return null;
  if (layer === 'back') return 'stone';
  return depth < CELL * 2 ? 'dirt' : 'stone';
}

export const valleyMap = { west: WEST, east: EAST, top: 0, bottom: WORLD_BOTTOM, ground, baseAt };

export function solid(g, x, y) {
  return y >= g.map.bottom || y < g.map.top || !!materialAt(g.grid, x, y, 'front', g.map.baseAt);
}

function touches(x, feet, left, top) {
  return x + halfWidth > left && x - halfWidth < left + CELL &&
    feet > top && feet - height < top + CELL;
}

export function blocked(g, x, feet, halfWidth = 6, height = 32) {
  for (let left = origin(x - halfWidth); left < x + halfWidth; left += CELL)
    for (let top = origin(feet - height); top < feet; top += CELL)
      if (solid(g, left, top)) return true;
  return false;
}

// Sweep the hero's leading edge so even a dash cannot skip a thin wall.
export function horizontal(g, h, next, halfWidth = 6, height = 32) {
  const dir = Math.sign(next - h.x);
  if (!dir) return next;
  const edge = h.x + dir * halfWidth;
  let boundary = dir > 0 ? Math.ceil(edge / CELL) * CELL : origin(edge);
  for (; dir * (next + dir * halfWidth - boundary) > 0; boundary += dir * CELL) {
    for (let y = origin(h.y - height); y < h.y; y += CELL)
      if (solid(g, boundary + (dir < 0 ? -1 : 0), y)) return boundary - dir * halfWidth;
  }
  return next;
}

export function vertical(g, h, next, halfWidth = 6, height = 32) {
  const down = next >= h.y;
  const dir = down ? 1 : -1;
  const start = down ? Math.ceil(h.y / CELL) * CELL : origin(h.y - height);
  for (let edge = start; down ? edge <= next : edge >= next - height; edge += dir * CELL) {
    for (let x = origin(h.x - halfWidth); x < h.x + halfWidth; x += CELL)
      if (solid(g, x, down ? edge : edge - 1)) return down ? edge : edge + height;
  }
  return down ? Infinity : -Infinity;
}

export function settleHero(g, y) {
  const h = g.h;
  h.y = Number.isFinite(y) && y >= g.map.top + height && y <= g.map.bottom ? y : g.map.ground(h.x);
  if (blocked(g, h.x, h.y)) {
    h.y = origin(h.y);
    while (h.y > g.map.top + height && blocked(g, h.x, h.y)) h.y -= CELL;
  }
  h.grounded = vertical(g, h, h.y) === h.y;
}

// Walk the segment from the hero's centre to the target centre.
// A corner is sealed only when both sides are solid.
function clearPath(g, x, y) {
  const sx = g.h.x, sy = g.h.y - height / 2;
  const dx = x + CELL / 2 - sx, dy = y + CELL / 2 - sy;
  const stepX = Math.sign(dx) * CELL, stepY = Math.sign(dy) * CELL;
  let left = origin(sx), top = origin(sy);
  while (left !== x || top !== y) {
    const tx = left === x ? Infinity : (left + Math.max(0, stepX) - sx) / dx;
    const ty = top === y ? Infinity : (top + Math.max(0, stepY) - sy) / dy;
    if (tx === ty && solid(g, left + stepX, top) && solid(g, left, top + stepY)) return false;
    if (tx <= ty) left += stepX;
    if (ty <= tx) top += stepY;
    if ((left !== x || top !== y) && solid(g, left, top)) return false;
  }
  return true;
}

export function bucketTarget(g,x,y) {
  const target=blockTarget(g,{x,y});
  if (!target || !clearPath(g,target.x,target.y)) return null;
  const d=decorAt(g,target.x,target.y);
  if (d?.item==='tank') return {x:target.x,y:target.y,tank:d};
  const here = c => c.x >= target.x && c.x < target.x+CELL && c.y === target.y+CELL;
  if (solid(g,target.x,target.y) || d || g.chests?.some(here) || g.workbenches?.some(here) || g.stations?.some(here)) return null;
  return {x:target.x,y:target.y};
}

export function blockTarget(g, request) {
  if (!request || !Number.isFinite(request.x) || !Number.isFinite(request.y)) return null;
  const x = origin(request.x), y = origin(request.y);
  const h = g.h;
  if (x + CELL <= g.map.west || x >= g.map.east || y < g.map.top + height || y >= g.map.bottom ||
      Math.hypot(x + CELL / 2 - h.x, y + CELL / 2 - (h.y - height / 2)) > 3 * CELL) return null;
  const layer = request.layer ?? 'front';
  if (layer !== 'front' && layer !== 'back') return null;
  const current = materialAt(g.grid, x, y, layer, g.map.baseAt);
  const material = request.place ? request.material : current;
  const known = material === 'stone' || material === 'dirt' || (!request.place && (material === 'ore' || material === 'rareOre' || ORES.includes(material)));
  if (layer === 'back') {
    const refund = !request.place && hasPlacedWall(g.grid, x, y);
    const ok = (material === 'stone' || material === 'dirt') && clearPath(g, x, y) &&
      (request.place ? !current && stockCount(g, material) > 0 : !refund || stockRoom(g, material) > 0);
    return { x, y, material, layer, place: !!request.place, refund, ok };
  }
  const decor = decorTarget(g,x,y,request);
  if (decor) {
    decor.ok &&= !request.automatic && clearPath(g,x,y);
    return decor;
  }
  // Keep placed furniture and its supporting block intact.
  const occupies = c => c.x >= x && c.x < x + CELL && c.y === (request.place ? y + CELL : y);
  const furnished = decorAt(g,x,request.place ? y : y-CELL);
  const occupied = furnished || g.chests?.some(occupies) || g.workbenches?.some(occupies) || g.stations?.some(occupies);
  const ok = (known || buildingMaterials.includes(material)) && !occupied && (request.place
    ? !current && !filled(g,x,y) && !touches(h.x, h.y, x, y) && stockCount(g, material) > 0
    : stockRoom(g, material) > 0 && clearPath(g, x, y));
  return { x, y, material, place: !!request.place, ok };
}

export function editBlock(g, request) {
  const target = blockTarget(g, request);
  if (!target?.ok) return null;
  if (target.decor) return editDecor(g,target);
  const { x, y, material, layer = 'front' } = target;
  const naturalRock = layer === 'front' && !target.place && material !== 'dirt' && !buildingMaterials.includes(material) && !hasFrontEdit(g.grid, x, y);
  const result = target.place
    ? place(g.grid, x, y, material, layer, g.map.baseAt)
    : mine(g.grid, x, y, layer, g.map.baseAt);
  if (!result.ok) return null;
  if (target.place) removeStock(g, material, result.consumed);
  else if (target.refund !== false) addStock(g, material, 1);
  if (g.water && layer === 'front') g.water.settled = false;
  if (layer==='front') wakeMaterial(g,x,y);
  if (naturalRock) noteMining(g.professions);
  return target;
}
