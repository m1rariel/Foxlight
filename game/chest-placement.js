import { isFixture } from './placement.js';
import { isStationKit } from './workshop.js';
import { treasureSpace } from './treasure-space.js';
import { removeStock, stockCount } from './inventory.js';
import { CHEST_SIZE, nearbyChests } from './chests.js';
import { decorAt } from './decor.js';
import { houseItem } from './house.js';
import { CELL, materialAt } from './grid.js';
import { blocked, solid } from './terrain.js';
import { BEACON, ground, beds, fires } from './valley.js';

const origin = x => Math.floor(x / CELL) * CELL;
const overlaps = (x, y, otherX, otherY, halfWidth = CELL / 2, height = CELL) =>
  x + CELL / 2 > otherX - halfWidth && x - CELL / 2 < otherX + halfWidth &&
  y > otherY - height && y - CELL < otherY;

export const placeChest = g => placeFixture(g, 'chest');
export const placeWorkbench = g => placeFixture(g, 'workbench');
export const placeStation = (g, item) => isStationKit(item) && placeFixture(g, item);

export function spaceFree(g, x, y, plannedSupport = false) {
  if(treasureSpace(g,x-CELL/2,y-CELL))return false;
  const h = g.h, chests = g.chests ?? [];
  const objects = [...beds, ...fires, BEACON, 109].map(x => ({ x: origin(x) + CELL / 2, y: ground(x) }));
  for (const n of g.nodes ?? []) objects.push({x:origin(n.x) + CELL / 2,y:n.y});
  if(g.greenPortal)objects.push(g.greenPortal,...(g.gates??[]));
  objects.push(...(g.miniSites??[]),...(g.plots??[]));
  objects.push(...(g.residents??[]).map(r=>r.home),...g.workbenches, ...g.stations, ...g.workshopSites, g.recipeSites.carpenter);
  for (const site of [g.recipeSites.dyer,g.recipeSites.villager,g.recipeSites.abandoned])
    if (site) objects.push(site);
  if (g.recipeSites.cache && (!g.knownRecipes.has('R153') || g.knowsSpark && !g.grimoire)) objects.push(g.recipeSites.cache);
  return !(x - CELL / 2 < g.map.west || x + CELL / 2 > g.map.east || y - CELL < g.map.top || y >= g.map.bottom ||
        decorAt(g,x,y-1) || houseItem(materialAt(g.grid,x,y-1,'front',g.map.baseAt)) ||
        houseItem(materialAt(g.grid,x,y,'front',g.map.baseAt)) === 'door' ||
        blocked(g,x,y,CELL / 2,CELL) ||
        (!plannedSupport && (!solid(g,x-CELL / 2,y) || !solid(g,x+CELL / 2-1,y))) ||
        overlaps(x,y,h.x,h.y,6,32) || chests.some(c=>overlaps(x,y,c.x,c.y)) ||
        objects.some(o=>overlaps(x,y,o.x,o.y)));
}

export function chestTarget(g, id, px, py) {
  if (!Number.isFinite(px) || !Number.isFinite(py)) return null;
  const chest = nearbyChests(g).find(c => c.id === id);
  const x = origin(px) + CELL/2, y = origin(py) + CELL;
  const valid = !!chest && !chest.slots.some(Boolean) && g.h.grounded &&
    Math.hypot(x-g.h.x,y-g.h.y) <= 6*CELL && spaceFree(g,x,y);
  return {x,y,valid};
}

export function moveChest(g, id, px, py) {
  const target = chestTarget(g,id,px,py);
  if (!target?.valid) return false;
  const chest = g.chests.find(c => c.id === id);
  chest.x = target.x;
  chest.y = target.y;
  return true;
}

function placeFixture(g, item) {
  const h = g.h;
  if (stockCount(g,item) < 1 || !h?.grounded ||
      !Number.isFinite(h.x) || !Number.isFinite(h.y) || ![-1, 1].includes(h.face)) return false;
  const candidates = [];
  for (let left = origin(h.x - 2 * CELL); left <= h.x + 2 * CELL; left += CELL) {
    const x = left + CELL / 2, distance = (x - h.x) * h.face;
    if (distance > 0 && distance <= 2 * CELL) candidates.push(x);
  }
  candidates.sort((a,b) => Math.abs(a-h.x)-Math.abs(b-h.x));
  for (const x of candidates) {
    const y = h.y;
    if (installFixture(g,item,x,y)) return true;
  }
  return false;
}

export function installFixture(g,item,x,y,slot) {
  if (!isFixture(item) || !g.h.grounded || !spaceFree(g,x,y)) return false;
  const id = item==='chest' ? g.chests.reduce((last,c)=>Math.max(last,c.id),0)+1 : null;
  if (item==='chest' && !Number.isSafeInteger(id)) return false;
  if (!removeStock(g,item,1,slot)) return false;
  if (item==='workbench') g.workbenches.push({x,y});
  else if (item==='chest') g.chests.push({id,x,y,slots:Array(CHEST_SIZE).fill(null)});
  else g.stations.push({x,y,item});
  return true;
}
