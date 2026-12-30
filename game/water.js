import { heroNumber } from './combat-numbers.js';
import { calendar } from './calendar.js';
import { mixFluids } from './mixtures.js';
import { fluidSites } from './fluid-sites.js';
import { applyCondition } from './conditions.js';
import { healthLimit, manaLimit } from './vitals.js';
import { CELL, materialAt } from './grid.js';

// Finite pool in a natural basin. One unit per open cell, no changes to geology.
const origin = p => Math.floor(p / CELL) * CELL;
const key = (x,y) => x + ',' + y;
import { fluidTypes } from './placement.js';
export { fluidTypes };
export const fluidLimit = 4096;
export function fluidAt(g,x,y) {
  const point=g.water?.cells.get(key(origin(x),origin(y)));
  return point ? point[2] ?? 'water' : null;
}
export const wet = (g,x,y) => fluidAt(g,x,y)==='water';
export const filled = (g,x,y) => !!g.water?.cells.has(key(origin(x),origin(y)));
export const fluidPoint = (x,y,type) => type==='water' ? [x,y] : [x,y,type];

export function contactFluid(g,dt) {
  const h=g.h;
  const type=fluidAt(g,h.x,h.y-6);
  if (type==='poison') applyCondition(h,'poison');
  if (type==='dew') {
    h.mana=manaLimit(h);
    h.manaRecovery=0;
  }
  if (type!=='honey' && type!=='lava') {
    h.contactType=null;
    return 0;
  }
  if (type!==h.contactType) {
    h.contactType=type;
    h.contactDelay=type==='honey' ? .5 : 0;
  }
  h.contactDelay-=dt;
  if (h.contactDelay>1e-8) return 0;
  h.contactDelay+=.5;
  if (type==='lava') return 5;
  if(h.hp<healthLimit(h))heroNumber(g,1,'heal');
  h.hp=Math.min(healthLimit(h),h.hp+1);
  return 0;
}
const open = (g,x,y) => x >= g.map.west && x < g.map.east && y >= g.map.top && y < g.map.bottom &&
  !materialAt(g.grid,x,y,'front',g.map.baseAt);

export function basin(map) {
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

// A missing field predates fluids. An empty array records a drained world.
// Validate before loading so autosave cannot silently replace a damaged list.
export function readableWater(map, source, grid, baseAt = map.baseAt, cells) {
  if (source===undefined) return true;
  if (!Array.isArray(source) || source.length>fluidLimit) return false;
  // The loader collects independent points as it checks them. The catalog only needs keys.
  const seen=cells ?? new Set();
  for (const point of source) {
    if (!Array.isArray(point) || (point.length!==2 && point.length!==3)) return false;
    const [x,y,type='water']=point;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x%CELL || y%CELL ||
        x<map.west || x>=map.east || y<map.top || y>=map.bottom || !fluidTypes.includes(type)) return false;
    // The catalog already has the edits. The loader also checks the base terrain.
    if (grid && materialAt(grid,x,y,'front',baseAt)) return false;
    const id=key(x,y);
    if (seen.has(id)) return false;
    if (cells) cells.set(id,fluidPoint(x,y,type));
    else seen.add(id);
  }
  return true;
}

export function loadWater(g,save,checkedCells) {
  if (!(g.mapSpec?.generatorVersion>=7) && !Array.isArray(save?.water)) return;
  const cells=checkedCells ?? new Map();
  g.water={cells,elapsed:0,settled:false};
  const lake=g.mapSpec?.generatorVersion>=7 ? basin(g.map) : [];
  // A temporary walking surface, never a new block or a replacement for water.
  g.water.lake=new Set(lake.map(([x,y])=>key(x,y)));
  if (checkedCells) return;
  const source=Array.isArray(save?.water) ? save.water.slice(0,fluidLimit) : lake;
  for (const point of source) {
    if (!Array.isArray(point)) continue;
    const [x,y,type='water']=point;
    if (fluidTypes.includes(type) && Number.isInteger(x) && Number.isInteger(y) && !(x%CELL) && !(y%CELL) && open(g,x,y))
      cells.set(key(x,y),fluidPoint(x,y,type));
  }
  if (!save && g.mapSpec?.generatorVersion>=8)
    for (const point of fluidSites(g)) cells.set(key(point[0],point[1]),point);
}

export function flow(g,dt) {
  const w=g.water;
  if (!w || w.settled) return;
  w.elapsed+=dt;
  if (w.elapsed+1e-9<.1) return;
  w.elapsed=Math.max(0,w.elapsed-.1);
  const free=(x,y)=>!filled(g,x,y) && open(g,x,y);
  w.settled=true;
  // Spread only into a drop or under pressure from above, so level surfaces rest.
  const ordered=()=>[...w.cells.values()].sort((a,b)=>b[1]-a[1] || a[0]-b[0]);
  const points=ordered();
  // Movement cannot introduce a second type during this step. Check again
  // next step because a bucket can add a different liquid between updates.
  const firstType=points[0]?.[2]??'water';
  const mixed=points.some(p=>(p[2]??'water')!==firstType);
  if (mixed) mixFluids(g,points);
  for (const point of points) {
    const [x,y,type='water']=point;
    if(w.cells.get(key(x,y))!==point) continue;
    let u=x,v=y+CELL;
    if (!free(u,v)) {
      const side=[x-CELL,x+CELL].find(s=>free(s,y) && (filled(g,x,y-CELL) || free(s,y+CELL)));
      if (side===undefined) continue;
      u=side;v=y;
    }
    w.cells.delete(key(x,y));
    w.cells.set(key(u,v),fluidPoint(u,v,type));
    w.settled=false;
  }
  if(mixed && !w.settled) mixFluids(g,ordered());
}

export function frozenLake(g,x,y) {
  return g.water?.lake?.has(key(origin(x),y)) && calendar(g.clock).season==='Зима' &&
    wet(g,x,y) && !filled(g,x,y-CELL) && open(g,x,y-CELL);
}

// Resolve from above only so swimmers can still surface at the winter boundary.
export function lakeFloor(g,h,nextY) {
  const y=Math.ceil(h.y/CELL)*CELL;
  if(y>nextY || !g.water?.lake?.size)return Infinity;
  return frozenLake(g,h.x-5.99,y) || frozenLake(g,h.x+5.99,y) ? y : Infinity;
}

export function drawWater(b,g,cam,drawFluid) {
  if (!g.water) return;
  let winter;
  for (const [x,y,type='water'] of g.water.cells.values()) {
    if (x+CELL<cam || x>=cam+b.w || y+b.offsetY+CELL<0 || y+b.offsetY>=b.h) continue;
    const surface=!filled(g,x,y-CELL) && open(g,x,y-CELL);
    if (type!=='water') {
      drawFluid(b,x-cam,y,type,surface,g.t);
      continue;
    }
    b.shade(x-cam,y,CELL,CELL,'248bbe',.48);
    // This cell is already known to be exposed water.
    if(surface && g.water.lake?.has(key(x,y)) && (winter ??= calendar(g.clock).season==='Зима')){
      b.r(x-cam,y,CELL,5,'85c8e4');
      b.r(x-cam,y,CELL,2,'e3fcff');
      b.r(x-cam+3,y+2,6,1,'b9edf7');
      b.r(x-cam+10,y+4,4,1,'5fa7d1');
    } else if (surface) {
      // Keep the shoreline fixed. Only the short reflections drift with the waves.
      const phase = (g.t ?? 0) * 2 + x / CELL * 1.3;
      const crest = Math.round(2 * Math.sin(phase));
      const ripple = Math.round(2 * Math.cos(phase * .75));
      b.r(x-cam,y,CELL,1,'73cfd5');
      b.r(x-cam+3+crest,y,5,1,'aeede2');
      b.r(x-cam+4+crest,y,2,1,'e0fff1');
      b.r(x-cam+9+ripple,y+1,4,1,'65bfd0');
      b.shade(x-cam+4-ripple,y+3,6,1,'58c6dd',.58);
      b.shade(x-cam+6-ripple,y+4,3,1,'86dfdf',.38);
    }
  }
}
