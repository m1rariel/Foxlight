import { hasTalent } from './talents.js';
import { buildingMaterials, wakeMaterial } from './materials.js';
import { decorSupported, decorAt, clearFinish, decorTarget, finishTarget, editDecor } from './decor.js';
import { doorAt, houseItem, houseParts } from './house.js';
import { filled } from './water.js';
import { addStock, removeStock, stockCount, stockRoom } from './inventory.js';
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

const passable = new Set(['openDoorBottom', 'openDoorTop', 'openGate', 'ladder', 'platform']);
const slope = material => material === 'slopeRight' || material === 'slopeLeft';
const front = (g,x,y) => g.spikes && origin(x)===g.spikes.x && y>=g.spikes.y && y<g.spikes.y+2*CELL
  ? 'earthSpike' : materialAt(g.grid,x,y,'front',g.map.baseAt);
const rampTop = (material, left, top, x) => top + (material === 'slopeRight' ? CELL - (x - left) : x - left);

export function solid(g, x, y) {
  if (y >= g.map.bottom || y < g.map.top) return true;
  const material = front(g, x, y);
  return !!material && !passable.has(material) &&
    (!slope(material) || y >= rampTop(material, origin(x), origin(y), x));
}

function touches(x, feet, left, top) {
  return x + halfWidth > left && x - halfWidth < left + CELL &&
    feet > top && feet - height < top + CELL;
}

export function blocked(g, x, feet, halfWidth = 6, height = 32) {
  if (feet > g.map.bottom || feet - height < g.map.top) return true;
  for (let left = origin(x - halfWidth); left < x + halfWidth; left += CELL)
    for (let top = origin(feet - height); top < feet; top += CELL) {
      const material = front(g, left, top);
      if (!material || passable.has(material)) continue;
      const edge = material === 'slopeRight' ? Math.min(x + halfWidth, left + CELL) : Math.max(x - halfWidth, left);
      if (!slope(material) || feet > rampTop(material, left, top, edge) + 1e-7) return true;
    }
  return false;
}

// Sweep in short slices and resolve the first obstruction, including triangular faces.
export function horizontal(g, h, next, halfWidth = 6, height = 32) {
  const steps = Math.ceil(Math.abs(next - h.x));
  let free = h.x;
  for (let i = 1; i <= steps; i++) {
    const x = h.x + (next - h.x) * i / steps;
    if (blocked(g, x, h.y, halfWidth, height)) {
      let hit = x;
      for (let n = 0; n < 24; n++) {
        const middle = (free + hit) / 2;
        if (blocked(g, middle, h.y, halfWidth, height)) hit = middle;
        else free = middle;
      }
      return Math.abs(free - Math.round(free)) < 1e-6 ? Math.round(free) : free;
    }
    free = x;
  }
  return next;
}

function support(g, x, from, to, width, ignorePlatforms = false) {
  let result = Infinity;
  for (let left = origin(x - width); left < x + width; left += CELL)
    for (let top = origin(from) - CELL; top <= to; top += CELL) {
      const material = front(g, left, top);
      if (!material || (passable.has(material) && material !== 'platform') ||
          (material === 'platform' && ignorePlatforms)) continue;
      const edge = material === 'slopeRight' ? Math.min(x + width, left + CELL) : Math.max(x - width, left);
      const y = slope(material) ? rampTop(material, left, top, edge) : top;
      if (y >= from - 1e-7 && y <= to + 1e-7) result = Math.min(result, y);
    }
  if (g.map.bottom >= from && g.map.bottom <= to) result = Math.min(result, g.map.bottom);
  return result;
}

export function vertical(g, h, next, halfWidth = 6, height = 32, ignorePlatforms = false) {
  if (next >= h.y) return support(g, h.x, h.y, next, halfWidth, ignorePlatforms);
  const start = origin(h.y - height);
  for (let edge = start; edge >= next - height; edge -= CELL) {
    for (let x = origin(h.x - halfWidth); x < h.x + halfWidth; x += CELL) {
      const material = front(g, x, edge - 1);
      if (edge <= g.map.top || (material && !passable.has(material))) return edge + height;
    }
  }
  return -Infinity;
}

// Follow a continuous floor by at most the horizontal distance travelled. A full
// block step cannot be climbed; a ramp can join the flat floor at either end.
export function walkGround(g, h, next) {
  if (!h.grounded || h.vy < 0) return horizontal(g, h, next);
  const start = h.x, steps = Math.ceil(Math.abs(next - start));
  let x = start;
  for (let i = 1; i <= steps; i++) {
    const target = start + (next - start) * i / steps;
    const distance = Math.abs(target - x);
    const floor = support(g, target, h.y - distance, h.y + distance, 6);
    const y = Number.isFinite(floor) ? floor : h.y;
    if (blocked(g, target, y)) return horizontal(g, { ...h, x }, next);
    x = target;
    h.y = y;
  }
  return next;
}

export function ladderAtHero(g, h, below = false) {
  const bottom = h.y + (below ? CELL + 1e-7 : 0);
  for (let y = origin(h.y - 31); y < bottom; y += CELL)
    if (front(g, h.x, y) === 'ladder') return true;
  return false;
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
  if (front(g,target.x,target.y) || d || fixtureAt(g,target.x,target.y+CELL)) return null;
  return {x:target.x,y:target.y};
}

function fixtureAt(g,x,y) {
  const here = c => c.x >= x && c.x < x+CELL && c.y === y;
  return g.chests?.some(here) || g.workbenches?.some(here) || g.stations?.some(here);
}

export function blockTarget(g, request) {
  if (!request || !Number.isFinite(request.x) || !Number.isFinite(request.y)) return null;
  const x = origin(request.x), y = origin(request.y);
  const h = g.h;
  if (x + CELL <= g.map.west || x >= g.map.east || y < g.map.top + height || y >= g.map.bottom) return null;
  const distance = Math.hypot(x + CELL / 2 - h.x, y + CELL / 2 - (h.y - height / 2));
  if (distance > 3 * CELL) {
    const block = request.material==='stone' || request.material==='dirt' ||
      buildingMaterials.includes(request.material) || (request.layer==='back' && request.material==='wall');
    if (distance > 4 * CELL + 1e-9 || !request.place || !block || !hasTalent(h,'build') || !clearPath(g,x,y)) return null;
  }
  const layer = request.layer ?? 'front';
  if (layer !== 'front' && layer !== 'back') return null;
  const current = materialAt(g.grid, x, y, layer, g.map.baseAt);
  const material = request.place ? request.material : current;
  if (request.place && request.finish && request.material==='paint') {
    const target=finishTarget(g,x,y,layer,request);
    target.ok &&= clearPath(g,x,y);
    return target;
  }
  if (layer==='front') {
    const decor=decorTarget(g,x,y,request);
    if (decor) {
      decor.ok &&= !request.automatic && clearPath(g,x,y);
      return decor;
    }
    if (request.place && decorAt(g,x,y)) return null;
  }
  // Removing the last attachment point must not strand a furnishing. Older
  // saves can already contain unsupported shelves, which remain removable.
  if (!request.place && current && g.decor?.length) {
    const at=(u,v,side)=>materialAt(g.grid,u,v,side,g.map.baseAt);
    const after=(u,v,side)=>u===x && v===y && side===layer ? null : at(u,v,side);
    for (const d of g.decor) {
      if (Math.abs(d.x-x)+Math.abs(d.y-y)>CELL) continue;
      if (decorSupported(d.item,d.x,d.y,at) && !decorSupported(d.item,d.x,d.y,after)) return null;
    }
  }
  const known = buildingMaterials.includes(material) || material === 'stone' || material === 'dirt' || (!request.place && (material === 'ore' || material === 'rareOre' || ORES.includes(material)));
  if (layer === 'back') {
    const refund = !request.place && hasPlacedWall(g.grid, x, y);
    const ok = (material === 'stone' || material === 'dirt' || material === 'wall') && clearPath(g, x, y) &&
      (request.place ? !current && stockCount(g, material) > 0 : !refund || stockRoom(g, material) > 0);
    return { x, y, material, layer, place: !!request.place, refund, ok };
  }
  // Keep placed furniture and its supporting block intact.
  const occupied = fixtureAt(g,x,request.place ? y+CELL : y) || (!request.place && decorAt(g,x,y-CELL));
  const item = houseItem(material);
  if (item) {
    const door = item === 'door';
    const bottom = !request.place && door ? doorAt(g,x,y)?.y : y;
    const cells = door ? [bottom,bottom-CELL] : [bottom];
    const ok = bottom !== undefined && clearPath(g,x,y) && (request.place
      ? Object.hasOwn(houseParts,material) && stockCount(g,item)>0 && cells.every(top =>
          top >= g.map.top + height && !front(g,x,top) && !filled(g,x,top) && !decorAt(g,x,top) &&
          !touches(h.x,h.y,x,top) && !fixtureAt(g,x,top+CELL))
      : stockRoom(g,item)>0 && cells.every(top=>!fixtureAt(g,x,top) && !decorAt(g,x,top-CELL)));
    return {x,y:bottom,material:item,part:material,place:!!request.place,ok};
  }
  const ok = known && !occupied && (request.place
    ? !current && !filled(g,x,y) && !touches(h.x, h.y, x, y) && stockCount(g, material) > 0
    : stockRoom(g, material, g.materials?.wood.get(x+','+y)) > 0 && clearPath(g, x, y));
  return { x, y, material, place: !!request.place, ok };
}

export function editBlock(g, request) {
  const target = blockTarget(g, request);
  if (!target?.ok) return null;
  if (target.decor || target.finish) return editDecor(g,target);
  const { x, y, material, layer = 'front' } = target;
  const naturalRock = layer === 'front' && !target.place && material !== 'dirt' && !buildingMaterials.includes(material) && !hasFrontEdit(g.grid, x, y);
  const result = target.place
    ? place(g.grid, x, y, target.part ?? material, layer, g.map.baseAt)
    : mine(g.grid, x, y, layer, g.map.baseAt);
  if (!result.ok) return null;
  if (material === 'door') {
    if (target.place) place(g.grid,x,y-CELL,'doorTop',layer,g.map.baseAt);
    else mine(g.grid,x,y-CELL,layer,g.map.baseAt);
  }
  const key=x+','+y;
  if (target.place) {
    if (material==='wood') {
      const selected=g.pack.cells[g.pack.quick[g.quickSlot]?.slot];
      const stack=selected?.item==='wood' ? selected : g.pack.cells.find(c=>c?.item==='wood');
      if (stack?.species) g.materials.wood.set(key,stack.species);
    }
    removeStock(g, material, result.consumed);
  } else if (target.refund !== false) addStock(g, material, 1, g.materials?.wood.get(key));
  if (g.water && layer === 'front') g.water.settled = false;
  if (!target.place) clearFinish(g,x,y,layer);
  if (layer==='front') wakeMaterial(g,x,y);
  if (naturalRock) noteMining(g.professions);
  return target;
}
