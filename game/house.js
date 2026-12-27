import { CELL, materialAt, mine, place } from './grid.js';

export const houseParts = Object.freeze({
  window:'window', doorBottom:'door', ladder:'ladder', platform:'platform',
  roof:'roof', slopeLeft:'slope', slopeRight:'slope',
});
export const houseItem = part => Object.hasOwn(houseParts, part) ? houseParts[part]
  : ['doorTop','openDoorTop','openDoorBottom'].includes(part) ? 'door' : null;
const front = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);

export function doorAt(g,x,y) {
  const part = front(g,x,y);
  if (houseItem(part) !== 'door') return null;
  if (part.endsWith('Top')) y += CELL;
  const open = part.startsWith('open');
  const name = open ? 'openDoor' : 'door';
  if (front(g,x,y)!==name+'Bottom' || front(g,x,y-CELL)!==name+'Top') return null;
  return {x,y,open};
}

export function nearbyDoor(g) {
  const {x,y} = g.h;
  let best = null, distance = 25;
  for (let left = Math.floor((x-24)/CELL)*CELL; left <= x+24; left += CELL) {
    const d = Math.abs(left+CELL/2-x);
    if (d >= distance) continue;
    const door = doorAt(g,left,Math.floor((y-CELL)/CELL)*CELL);
    if (!door || Math.abs(door.y+CELL-y)>CELL) continue;
    best = door;
    distance = d;
  }
  return best;
}

export function toggleDoor(g, target) {
  const door = nearbyDoor(g);
  if (!door || door.x!==target.x || door.y!==target.y || door.open!==target.open) return false;
  return setDoorOpen(g, door, !door.open);
}

export function setDoorOpen(g, target, wanted) {
  const door = doorAt(g,target.x,target.y);
  if (!door) return false;
  if (door.open===wanted) return true;
  const {x,y,open} = door;
  if (open && g.h.x+6>x && g.h.x-6<x+CELL && g.h.y>y-CELL && g.h.y-32<y+CELL) return false;
  for (const [top,half] of [[y,'Bottom'],[y-CELL,'Top']]) {
    mine(g.grid,x,top,'front',g.map.baseAt);
    place(g.grid,x,top,(open?'door':'openDoor')+half,'front',g.map.baseAt);
  }
  return true;
}
