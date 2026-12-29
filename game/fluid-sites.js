import { CELL, materialAt } from './grid.js';
import { SPAWN } from './valley.js';
import { landmarks, footing } from './landmarks.js';

// New-world placement only. Existing geology and saves remain authoritative.
// A shallow three-cell pool rests on a five-cell shelf. Its outside neighbors
// also have support, so the finite-volume flow cannot spill off an island edge.
export function fluidSites(g) {
  const {map,mapSpec}=g;
  if(!(mapSpec?.generatorVersion>=8) || !map?.biomeAt || !map.baseAt || !g.grid)return [];
  const at=(x,y)=>materialAt(g.grid,x,y,'front',map.baseAt);
  const occupied=new Set(g.water?.cells?.keys()??[]);
  const protectedSites=[{x:SPAWN,y:208},...(g.stations??[]),...(g.workbenches??[]),
    ...(g.chests??[]),...(g.decor??[]),...(g.entrances??[]),...(g.portals??[])];
  const plans=landmarks(map,mapSpec.seed);
  for(const site of [...plans.temples,...plans.pyramids,...plans.ruins])
    protectedSites.push({x:site.x,y:footing(map,site.x,120)});
  const safe=(x,y)=>protectedSites.every(site=>!Number.isFinite(site?.x) || !Number.isFinite(site?.y) ||
    Math.abs(site.x-x)>8*CELL || Math.abs(site.y-y)>5*CELL);
  const columns=[];
  for(let x=Math.ceil((map.west+3*CELL)/CELL)*CELL;x<map.east-3*CELL;x+=CELL)columns.push(x);
  columns.sort((a,b)=>Math.abs(a-SPAWN)-Math.abs(b-SPAWN)||a-b);
  function shelf(x,y,biome) {
    if(y-3*CELL<map.top || y+CELL>=map.bottom || !safe(x,y))return false;
    for(let dx=-2;dx<=2;dx++) {
      const u=x+dx*CELL;
      if(map.biomeAt(u,y)!==biome || !at(u,y+CELL))return false;
      for(let dy=0;dy>=-2;dy--)
        if(at(u,y+dy*CELL) || occupied.has(`${u},${y+dy*CELL}`))return false;
    }
    return true;
  }
  const result=[];
  function add(x,y,type) {
    for(let dx=-1;dx<=1;dx++) {
      const u=x+dx*CELL;
      result.push([u,y,type]);
      occupied.add(`${u},${y}`);
    }
  }
  for(const [biome,type] of [['jungle','honey'],['mushroom','poison']]) {
    for(const x of columns) {
      const y=map.ground(x)-CELL;
      if(map.biomeAt(x,y)===biome && shelf(x,y,biome)) {add(x,y,type);break;}
    }
  }
  sky:for(const x of columns)for(let y=Math.ceil((map.top+3*CELL)/CELL)*CELL;y<0;y+=CELL)
    if(shelf(x,y,'sky')) {add(x,y,'dew');break sky;}
  depths:for(const x of columns)for(let y=26*CELL;y<map.bottom-2*CELL;y+=CELL) {
    if(map.biomeAt(x,y)!=='depths' || !map.tunnels?.(Math.floor(x/CELL),Math.floor(y/CELL)))continue;
    if(shelf(x,y,'depths')) {add(x,y,'lava');break depths;}
  }
  return result;
}
