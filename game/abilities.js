import { CELL, gridRevision, materialAt } from './grid.js';
import { blockTarget, editBlock, solidOnRay } from './terrain.js';
import { insert } from './stock.js';
import { ORES } from './ore-veins.js';

export function remainingLives(value) {
  if (value === undefined) return 9; // Earlier saves predate the counter.
  return Number.isInteger(value) && value>=0 && value<=9 ? value : 0;
}

export function attackPower(h) {
  if (!h.ambush || !(h.shadow>0)) return 1;
  h.ambush = false;
  h.shadow = 0;
  return 3;
}

const front = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const origin = x => Math.floor(x/CELL)*CELL;

// Commit only complete slices. A blocked cell or full inventory must
// stop the tunnel before it can leave an impassable half-height gap.
function excavate(g, cells) {
  const targets = [], draft = {cells:g.pack.cells.slice()};
  for (const cell of cells) {
    if (!front(g,cell.x,cell.y)) continue;
    const target = blockTarget(g,cell);
    if (!target?.ok || target.part || target.decor) return false;
    const species=g.materials?.wood.get(target.x+','+target.y);
    if (!insert(draft,target.material,1,species)) return false;
    targets.push(target);
  }
  for (const target of targets) editBlock(g,target);
  return true;
}

export function burrow(g, down) {
  const h=g.h;
  if (!h.grounded || h.species!=='rabbit') return false;
  const y=origin(h.y);
  // Start beyond the 12-pixel body even when it straddles two columns.
  const first=h.face>0 ? Math.ceil((h.x+6)/CELL)*CELL : origin(h.x-6)-CELL;
  let changed=false;
  for (let i=0;i<2;i++) {
    const cells=[];
    if (down) {
      for (let u=origin(h.x-6);u<h.x+6;u+=CELL) cells.push({x:u,y:y+i*CELL});
    } else {
      const u=first+h.face*i*CELL;
      for (let v=origin(h.y-1);v>=origin(h.y-2*CELL);v-=CELL) cells.push({x:u,y:v});
    }
    const occupied=cells.some(p=>front(g,p.x,p.y));
    if (!excavate(g,cells)) break;
    changed ||= occupied;
  }
  return changed;
}

export function quake(g, hop) {
  const {h}=g;
  for (const m of g.slimes) {
    if (m.respawn<=0 && Math.hypot(m.x-h.x,m.y-hop(m)-h.y)<=4*CELL) m.freeze=1;
  }
  for (let i=-1;i<=1;i++) {
    const x=origin(h.x)+i*CELL, y=h.y;
    if (front(g,x,y)==='dirt') editBlock(g,{x,y});
  }
}

export function behindWall(g,x,y) {
  const dx=x-g.h.x, dy=y-(g.h.y-CELL);
  const distance=Math.hypot(dx,dy);
  if (distance>8*CELL) return false;
  return solidOnRay(g,g.h.x,g.h.y-CELL,dx,dy,distance);
}

// Both levels of Rabbit hearing use the same old and generated deposits.
const oreBlocks=new Set(['ore','rareOre',...ORES]);
export const sensesOre=id=>oreBlocks.has(id);
const nearestDeposits=new WeakMap();
function nearestCell(g,x,y,radius) {
  const revision=gridRevision(g.grid), base=g.map.baseAt;
  const last=nearestDeposits.get(g);
  let best=null, limit=radius*radius;
  if(last && last.revision===revision && last.base===base) {
    if(last.x===x && last.y===y)return last;
    // The old deposit still exists. Use only its distance as an upper
    // bound so an earlier equal-distance cell can still win the scan.
    if(last.best)limit=Math.min(limit,(last.best.x-x)**2+(last.best.y-y)**2);
  }
  // Row-major traversal resolves ties consistently, also west of the origin.
  for (let cy=origin(y-radius)+CELL/2;cy<=y+radius;cy+=CELL)
    for (let cx=origin(x-radius)+CELL/2;cx<=x+radius;cx+=CELL) {
      const d=(cx-x)**2+(cy-y)**2;
      if (d>limit || (best && d===limit)) continue;
      const id=front(g,cx,cy);
      if (sensesOre(id)) {
        best={x:cx,y:cy};
        limit=d;
      }
    }
  const result=last ?? {};
  result.revision=revision;
  result.base=base;
  result.x=x;
  result.y=y;
  result.best=best;
  result.limit=limit;
  if(!last)nearestDeposits.set(g,result);
  return result;
}

export function closestOre(g) {
  const x=g.h.x, y=g.h.y-CELL;
  let {best,limit}=nearestCell(g,x,y,8*CELL);
  // Surface ore can respawn without any changes to the terrain.
  for (const node of g.nodes) {
    if (node.kind!=='ore' || node.respawn>0) continue;
    const d=(node.x-x)**2+(node.y-8-y)**2;
    if (d<limit || (!best && d===limit)) {
      best={x:node.x,y:node.y-8};
      limit=d;
    }
  }
  return best && {x:best.x,y:best.y};
}
