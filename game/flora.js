import { CELL, materialAt } from './grid.js';
import { wet } from './water.js';

const origin = p => Math.floor(p / CELL) * CELL;
const regionalRims = new Set(['mushroom','frost','desert']);
const age = g => Math.max(0, Number.isFinite(g.clock) ? g.clock : 0);
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const open = (g,x,y) => x >= g.map.west && x < g.map.east && y >= g.map.top && y < g.map.bottom && !at(g,x,y);
const soil = (g,x,y) => at(g,x,y) === 'dirt' && open(g,x,y-CELL) && !wet(g,x,y-CELL);
const seed = (g,x) => ((Math.floor(x/CELL) + (g.mapSpec?.seed ?? 0)) % 8 + 8) % 8 === 0;

// Derived vegetation never writes to geology or saved deltas. An exposed dirt
// seed spreads one neighbouring cell per twelve world seconds, never over rock.
export function floraAt(g,x,y) {
  x=origin(x); y=origin(y);
  const material=at(g,x,y);
  if (!material) return { grass:false, moss:false, vine:0 };
  let grass=false;
  if (soil(g,x,y)) {
    const reach=Math.min(7,Math.floor(age(g)/12));
    for (const dir of [-1,1]) {
      for (let step=0;step<=reach;step++) {
        const u=x+dir*step*CELL;
        if (!soil(g,u,y)) break;
        if (seed(g,u)) { grass=true; break; }
      }
      if (grass) break;
    }
  }
  const moss=[[x-CELL,y],[x+CELL,y],[x,y-CELL],[x,y+CELL]].some(([u,v])=>wet(g,u,v));
  let vine=0;
  if (material==='dirt' && seed(g,x)) {
    const length=Math.min(6,1+Math.floor(age(g)/12));
    while (vine<length && open(g,x,y+(vine+1)*CELL) && !wet(g,x,y+(vine+1)*CELL)) vine++;
  }
  return { grass,moss,vine };
}

// Clouds beside existing sky islands remain separate from solid terrain.
export function cloudPlatforms(g,west=g.map.west,east=g.map.east) {
  if (!(g.mapSpec?.generatorVersion>=3)) return [];
  const clouds=[], worldSeed=g.mapSpec.seed;
  const first=Math.floor((west/CELL+24)/80)-1, last=Math.floor((east/CELL+24)/80);
  for (let sector=first;sector<=last;sector++) {
    const hash=Math.imul(worldSeed^sector,0x9e3779b9)>>>0;
    const center=(sector*80+25+hash%15)*CELL;
    const islandTop=-(13+(hash>>>8)%12)*CELL;
    if (at(g,center,islandTop)!=='dirt') continue;
    const x=center+(11+(hash>>>16)%6)*CELL, y=islandTop+2*CELL;
    for (let dx=0;dx<4*CELL;dx+=CELL) {
      if (x+dx+CELL>west && x+dx<east && open(g,x+dx,y) && open(g,x+dx,y-CELL)) clouds.push({x:x+dx,y,w:CELL});
    }
  }
  return clouds;
}

export function cloudFloor(g,h,nextY) {
  if (nextY<h.y) return Infinity;
  let floor=Infinity;
  for (const c of cloudPlatforms(g,h.x-6,h.x+6))
    if (h.x+6>c.x && h.x-6<c.x+c.w && h.y<=c.y && nextY>=c.y) floor=Math.min(floor,c.y);
  return floor;
}

export function drawFlora(b,g,cam) {
  const top=Math.max(g.map.top,origin(-(b.offsetY??0))-6*CELL);
  const bottom=Math.min(g.map.bottom,origin(b.h-(b.offsetY??0))+CELL);
  for (let x=Math.max(origin(cam),g.map.west);x<Math.min(cam+b.w,g.map.east);x+=CELL) {
    for (let y=top;y<bottom;y+=CELL) {
      const material=at(g,x,y);
      if (!material || (material!=='dirt' && !g.water?.cells.size)) continue;
      const f=floraAt(g,x,y), sx=x-cam;
      // These biomes already have their own exposed rim in terrain painting.
      // Keep grass growth derived from soil, but do not cover sand, snow or
      // fungal turf with the ordinary green strip and repeated blades.
      if (f.grass && !regionalRims.has(g.map.biomeAt?.(x,y))) {
        b.r(sx,y,CELL,2,'548449');
        for (let dx=2;dx<CELL;dx+=5) b.r(sx+dx,y-3-(dx%3),1,5,'80aa58');
      }
      if (f.moss) {
        b.r(sx+1,y+1,7,3,'43896b');
        b.r(sx+6,y+3,8,2,'70a575');
      }
      if (f.vine) {
        b.r(sx+7,y+CELL,1,f.vine*CELL,'49794b');
        for (let n=0;n<f.vine;n++) b.r(sx+4+(n%2)*4,y+CELL+n*CELL+4,4,3,'78a258');
      }
    }
  }
  for (const c of cloudPlatforms(g,cam,cam+b.w)) {
    if (c.x+CELL<cam || c.x>=cam+b.w) continue;
    b.r(c.x-cam,c.y,CELL,5,'d6e9ed');
    b.r(c.x-cam+2,c.y-2,CELL-4,3,'eef6ed');
    b.r(c.x-cam+3,c.y+5,CELL-6,2,'acceda');
  }
}
