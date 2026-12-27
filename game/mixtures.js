import { CELL, place } from './grid.js';
import { decorAt } from './decor.js';

const pairs=new Map([
  ['lava:water','obsidian'], ['honey:water','amberBlock'],
  ['dew:lava','astralGlass'], ['honey:poison','healingResin'],
]);
export const reactionProducts=[...pairs.values()];

function available(g,[x,y]) {
  const h=g.h;
  if(h && h.x+6>x && h.x-6<x+CELL && h.y>y && h.y-32<y+CELL) return false;
  if(y<g.map.top+32 || decorAt(g,x,y)) return false;
  const here=d=>d.x>=x && d.x<x+CELL && d.y===y+CELL;
  return !g.chests?.some(here) && !g.workbenches?.some(here) && !g.stations?.some(here);
}

// Each shared edge is visited once. A unit can react only once at a junction.
export function mixFluids(g,points) {
  const w=g.water;
  for(const a of points) {
    const [x,y,type='water']=a;
    const key=x+','+y;
    if(!w.cells.has(key)) continue;
    for(const other of [(x+CELL)+','+y,x+','+(y+CELL)]) {
      const b=w.cells.get(other);
      if(!b) continue;
      const second=b[2]??'water';
      if(type===second) continue;
      const product=pairs.get(type<second?type+':'+second:second+':'+type);
      if(!product) continue;
      const target=[b,a].find(point=>available(g,point));
      w.settled=false;
      if(!target || !place(g.grid,target[0],target[1],product,'front',g.map.baseAt).ok) continue;
      w.cells.delete(key);
      w.cells.delete(other);
      break;
    }
  }
}
