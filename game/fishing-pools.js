import { CELL, materialAt } from './grid.js';
import { landmarks } from './landmarks.js';
import { hash } from './strata.js';
import { fluidLimit } from './water.js';
import { yardSites } from './yard-discovery.js';

// Only the new-world hook calls this. The ordinary finite water list is the
// entire save state, including any cells the player takes away with a bucket.
export function addFishingPools(g) {
  if(!(g.mapSpec?.generatorVersion>=9) || g.used)return;
  const {map,water}=g;
  const plans=landmarks(map,g.mapSpec.seed);
  const fixtures=[g.greenPortal,...(g.gates??[]),...g.treasureSites,...g.miniSites,
    ...g.workshopSites,...Object.values(g.recipeSites),...yardSites(g),
    ...g.residents.map(r=>r.camp),g.scribe?.desk,...(g.scribe?.tiles??[]),
    ...g.stations,...g.workbenches,...g.chests,...g.decor,...g.circuit.nodes].filter(Boolean);
  const taken=[...fixtures,...g.nodes,...g.residents.map(r=>r.home),
    ...Array.from(water.cells.values(),([x,y])=>({x:x+CELL/2,y:y+CELL})),
    ...[...plans.temples,...plans.ruins].map(p=>({x:p.x,y:map.ground(p.x),radius:56})),
    ...plans.pyramids.map(p=>({x:p.x,y:map.ground(p.x),radius:128})),
    ...g.miniSites.map(p=>({x:p.x+p.offset,y:p.y}))];
  const clear=(sites,x,y,gap)=>sites.every(p=>Math.abs(p.y-y)>=4*CELL || Math.abs(p.x-x)>=(p.radius??gap));
  const solid=(x,y)=>materialAt(g.grid,x,y,'front',map.baseAt);
  function fill(x,y,n) {
    if(water.cells.size+n>fluidLimit)return;
    for(let i=0;i<n;i++,x+=CELL)water.cells.set(x+','+y,[x,y]);
  }

  // Keep the walk from the village to the base of the sky island dry.
  // Two gates can occupy the first two hollows, leaving the western lip.
  const sky=g.miniSites.find(p=>p.biome==='sky');
  const east=[1328,1320],west=[-384,-392];
  const hollows=sky?.x>=east[0]?[west,east]:[east,west];
  for(const [x,bank] of [...hollows,[-464,-480]]) {
    const y=map.ground(x)-CELL;
    if(!clear(fixtures,x+CELL/2,y+CELL,32) || !clear(fixtures,bank,y+CELL,32))continue;
    if(solid(x,y) || water.cells.has(x+','+y))continue;
    const wide=x>0 && clear(fixtures,x+1.5*CELL,y+CELL,32) && !water.cells.has((x+CELL)+','+y);
    fill(x,y,wide?2:1);
    break;
  }

  // Leave a dry, standing-height bank on the left. A single layer of water
  // cannot spread sideways if both outside neighbours also have support.
  const best=new Map();
  // Keep the crossing from the village to the forest rune dry where possible.
  // If the forest ends at its gate, keep only a narrow spring on that route.
  const forestGate=g.gates?.find(p=>p.biome==='mushroom')?.x;
  function shelf(id,x,y) {
    const beyond=id==='mushroom' && x+3*CELL<forestGate;
    const previous=best.get(id);
    if(previous?.n===3 && (!beyond || previous.beyond))return;
    if(map.biomeAt(x-CELL,y)!==id || !clear(taken,x-CELL/2,y+CELL,40))return;
    if(!solid(x-CELL,y+CELL) || solid(x-CELL,y-CELL) ||
       (solid(x-CELL,y) && solid(x-CELL,y-2*CELL)))return;
    let n=0;
    for(let u=x;n<3;u+=CELL) {
      const floor=solid(u,y+CELL);
      if(!floor || floor==='titaniumOre' || map.biomeAt(u,y)!==id || !clear(taken,u+CELL/2,y+CELL,40) ||
          solid(u,y) || solid(u,y-CELL) || !solid(u+CELL,y+CELL))break;
      n++;
    }
    if(n && id==='mushroom' && !beyond)n=1;
    if(n && (!previous || (beyond!==previous.beyond ? beyond : n>previous.n)))best.set(id,{x,y,n,beyond});
  }
  const columns=(map.east-map.west)/CELL;
  const start=hash(g.mapSpec.seed,columns,576);
  // The stride is coprime to every map width. Probe tunnel outlines first,
  // so finding a cave floor does not generate ore for solid columns.
  for(let i=0;i<columns;i++) {
    const x=map.west+(start+i*137)%columns*CELL;
    if(x<map.west+3*CELL || x>=map.east-5*CELL)continue;
    const surface=map.biomeAt(x,0);
    if(surface!=='valley')shelf(surface,x,map.ground(x)-CELL);
    if(best.get('sky')?.n!==3)for(let y=-25*CELL;y<=-14*CELL;y+=CELL) {
      if(!map.baseAt(x,y+CELL,'front'))continue;
      shelf('sky',x,y);
      break;
    }
    if(best.get('crystal')?.n===3 && best.get('depths')?.n===3)continue;
    for(let row=26;row<map.bottom/CELL-1;row++) {
      if(row>=100 && best.get('depths')?.n===3)break;
      if(!map.tunnels(x/CELL,row) || map.tunnels(x/CELL,row+1))continue;
      const y=row*CELL,id=map.biomeAt(x,y);
      if(id==='crystal' || id==='depths')shelf(id,x,y);
    }
  }
  for(const {x,y,n} of best.values())fill(x,y,n);
}
