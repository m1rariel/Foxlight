import { CELL, materialAt } from './grid.js';

// Finite pool in a natural basin. One unit per open cell, no changes to geology.
const origin = p => Math.floor(p / CELL) * CELL;
const key = (x,y) => x + ',' + y;
export const wet = (g,x,y) => !!g.water?.cells.has(key(origin(x),origin(y)));
const open = (g,x,y) => x >= g.map.west && x < g.map.east && y >= g.map.top && y < g.map.bottom &&
  !materialAt(g.grid,x,y,'front',g.map.baseAt);

function basin(map) {
  for (let x=1664; x<map.east; x+=CELL) {
    const y=map.ground(x);
    if (map.ground(x-CELL)>=y) continue;
    let end=x, bottom=y;
    while (end<map.east && map.ground(end)>=y && end-x<=40*CELL) {
      bottom=Math.max(bottom,map.ground(end));
      end+=CELL;
    }
    if (end>=map.east || end-x>40*CELL || bottom-y<3*CELL) continue;
    const pool=[];
    for (let u=x;u<end;u+=CELL)
      for (let v=Math.max(y,bottom-4*CELL);v<map.ground(u);v+=CELL) pool.push([u,v]);
    return pool;
  }
  return [];
}

export function loadWater(g,save) {
  if (!(g.mapSpec?.generatorVersion>=7)) return;
  const cells=new Map();
  g.water={cells,elapsed:0,settled:false};
  const source=Array.isArray(save?.water) ? save.water.slice(0,160) : basin(g.map);
  for (const point of source) {
    if (!Array.isArray(point)) continue;
    const [x,y]=point;
    if (Number.isInteger(x) && Number.isInteger(y) && !(x%CELL) && !(y%CELL) && open(g,x,y))
      cells.set(key(x,y),[x,y]);
  }
}

export function flow(g,dt) {
  const w=g.water;
  if (!w || w.settled) return;
  w.elapsed+=dt;
  if (w.elapsed+1e-9<.1) return;
  w.elapsed=Math.max(0,w.elapsed-.1);
  const free=(x,y)=>!wet(g,x,y) && open(g,x,y);
  w.settled=true;
  // Spread only into a drop or under pressure from above, so level surfaces rest.
  for (const [x,y] of [...w.cells.values()].sort((a,b)=>b[1]-a[1] || a[0]-b[0])) {
    let u=x,v=y+CELL;
    if (!free(u,v)) {
      const side=[x-CELL,x+CELL].find(s=>free(s,y) && (wet(g,x,y-CELL) || free(s,y+CELL)));
      if (side===undefined) continue;
      u=side;v=y;
    }
    w.cells.delete(key(x,y));
    w.cells.set(key(u,v),[u,v]);
    w.settled=false;
  }
}

export function drawWater(b,g,cam) {
  if (!g.water) return;
  for (const [x,y] of g.water.cells.values()) {
    if (x+CELL<cam || x>=cam+b.w || y+b.offsetY+CELL<0 || y+b.offsetY>=b.h) continue;
    const surface=!wet(g,x,y-CELL) && open(g,x,y-CELL);
    b.shade(x-cam,y,CELL,CELL,'248bbe',.48);
    if (surface) {
      b.r(x-cam,y,CELL,1,'8ce8ec');
      b.r(x-cam+4+Math.round(3*Math.sin(g.t*2+x)),y+3,5,1,'63c9db');
    }
  }
}
