import { CELL, materialAt, mine, place } from './grid.js';

export const houseParts = Object.freeze({
  window:'window', doorBottom:'door', ladder:'ladder', platform:'platform',
  floor:'floor', fence:'fence', gate:'gate', paving:'paving',
  roof:'roof', slopeLeft:'slope', slopeRight:'slope',
});
export const houseItem = part => Object.hasOwn(houseParts, part) ? houseParts[part]
  : part==='openGate' ? 'gate'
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

export function gateAt(g,x,y) {
  const part = front(g,x,y);
  return houseItem(part)==='gate' ? {x,y,open:part==='openGate',gate:true} : null;
}

export function nearbyDoor(g) {
  const {x,y} = g.h;
  const top = Math.floor((y-CELL)/CELL)*CELL;
  let best = null, distance = 25;
  for (let left = Math.floor((x-24)/CELL)*CELL; left <= x+24; left += CELL) {
    const d = Math.abs(left+CELL/2-x);
    if (d >= distance) continue;
    const door = doorAt(g,left,top) ?? gateAt(g,left,top);
    if (!door || Math.abs(door.y+CELL-y)>CELL) continue;
    best = door;
    distance = d;
  }
  return best;
}

function toggleGate(g, door, target) {
  if (!door?.gate || !target.gate || door.x!==target.x || door.y!==target.y || door.open!==target.open) return false;
  const {x,y,open} = door;
  if (open && g.h.x+6>x && g.h.x-6<x+CELL && g.h.y>y && g.h.y-32<y+CELL) return false;
  const onTop = f => f.x>=x && f.x<x+CELL && f.y===y;
  if (!open && (g.chests.some(onTop) || g.workbenches.some(onTop) || g.stations.some(onTop))) return false;
  mine(g.grid,x,y,'front',g.map.baseAt);
  return place(g.grid,x,y,open?'gate':'openGate','front',g.map.baseAt).ok;
}

export function toggleDoor(g, target) {
  const door = nearbyDoor(g);
  if (door?.gate || target?.gate) return toggleGate(g, door, target);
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
