import { landscapeAt } from './biomes.js';
import { CELL, hasFrontEdit, hasPlacedWall, materialAt } from './grid.js';
import { landmarks } from './landmarks.js';
import { hash } from './strata.js';
import { BEACON } from './valley.js';
import { filled } from './water.js';
import { solid } from './terrain.js';
import { decorAt } from './decor.js';
import { overlapsTreasure } from './treasure-space.js';
import { yardSites } from './yard-discovery.js';

const regions=['valley','jungle','mushroom','desert','frost','crystal','depths','sky'];
const targetGap=6*CELL;

// Once opened, the site may be built over. Both its sprite and its E
// action yield to the new structure. The book still holds any leftovers.
export function siteReused(g,p) {
  if(!solid(g,p.x,p.y))return true;
  const fixture=o=>overlapsTreasure(p,o.x-CELL/2,o.y-CELL);
  if(g.chests.some(fixture) || g.workbenches.some(fixture) || g.stations.some(fixture) ||
     g.circuit.nodes.some(o=>overlapsTreasure(p,o.x,o.y)))return true;
  for(let x=Math.floor((p.x-13)/CELL)*CELL;x<p.x+13;x+=CELL)
    for(let y=p.y-CELL;y>=p.y-2*CELL;y-=CELL)
      if(materialAt(g.grid,x,y,'front',g.map.baseAt) || decorAt(g,x,y))return true;
  return false;
}

function reserved(g) {
  const plans=landmarks(g.map,g.mapSpec.seed);
  const surface=x=>({x,y:g.map.ground(x)});
  return [
    g.greenPortal,...(g.gates??g.inactiveGates??[]),...g.miniSites,...g.workshopSites,...Object.values(g.recipeSites),
    ...g.residents.flatMap(r=>[r.camp,r.home]),...yardSites(g),...g.fires.map(surface),
    g.scribe?.desk,...(g.scribe?.tiles??[]),...g.stations,...g.workbenches,...g.chests,
    ...[...g.decor,...g.circuit.nodes].map(p=>({x:p.x+CELL/2,y:p.y+CELL})),
    ...[...plans.temples,...plans.pyramids,...plans.ruins].map(p=>surface(p.x)),
  ].filter(Boolean);
}

// Require natural support and a dry opening for the chest and a standing hero.
// In older saves even a non-solid ladder or a player-built wall occupies space.
function clear(g,x,y) {
  const {grid,map}=g;
  for(const u of [x-14,x,x+14]) {
    if(hasFrontEdit(grid,u,y))return false;
    for(let v=y-CELL;v>=y-3*CELL;v-=CELL) {
      if(materialAt(grid,u,v,'front',map.baseAt) || hasPlacedWall(grid,u,v) || filled(g,u,v))return false;
    }
  }
  return true;
}

function findSite(g,id,taken) {
  const {map,mapSpec}=g;
  // Two adjacent tiles often form the entire level shelf in a forest.
  // Include their shared edge, as well as both tile centres.
  const step=id==='jungle' || id==='mushroom'?CELL/2:CELL;
  const columns=(map.east-map.west)/step;
  const start=hash(mapSpec.seed,columns,regions.indexOf(id));
  const cave=id==='crystal' || id==='depths';
  const surface=!cave && id!=='sky';
  let best,score=0;
  // The stride visits each column exactly once on all three map sizes.
  for(let i=0;i<columns;i++) {
    let x=map.west+((start+i*137)%columns)*step+(id==='valley'?0:CELL/2);
    const col=Math.floor(x/CELL);
    if(x<map.west+48 || x>map.east-48 || surface && map.biomeAt(x,0)!==id)continue;
    // Keep the settlement, garden, start and tutorial clear. The gap east
    // of the beacon leaves 62 pixels to its prompt and 40 to the next tree.
    if(id==='valley' && x<440)continue;
    if(id==='valley' && x<=BEACON+62 && x+CELL>BEACON+62)x=BEACON+62;
    if(id==='valley' && Math.abs(x-BEACON)<62)continue;
    const ground=surface && map.ground(x)/CELL;
    const [lo,hi]=surface?[ground,ground]:
      id==='sky'?[-24,-13]:id==='crystal'?[27,100]:[83,map.bottom/CELL-1];
    const rows=hi-lo+1,first=hash(start,col,lo)%rows;
    for(let j=0;j<rows;j++) {
      const row=lo+(first+j)%rows,y=row*CELL;
      if(cave && (!map.tunnels(col,row-1) || map.tunnels(col,row)))continue;
      if(landscapeAt(g,x,y-1)!==id || !map.baseAt(x,y,'front'))continue;
      let gap=targetGap;
      for(const p of taken)if(Math.abs(y-p.y)<56)gap=Math.min(gap,Math.abs(x-p.x));
      if(gap<56)continue;
      for(const p of g.nodes)if(Math.abs(y-p.y)<48)gap=Math.min(gap,Math.abs(x-p.x));
      if(gap<26 || gap+targetGap<=score || !clear(g,x,y))continue;
      // Favour both feet on a level shelf outside the harvesting radius.
      const flat=map.baseAt(x-10,y,'front') && map.baseAt(x+10,y,'front');
      const value=gap+(flat && gap>=40?targetGap:0);
      if(value<=score)continue;
      best={id,x,y};
      score=value;
      if(score>=2*targetGap)return best;
    }
  }
  return best;
}

export function treasureSites(g) {
  if(!(g.mapSpec?.generatorVersion>=8))return [];
  const taken=reserved(g),sites=[];
  for(const id of regions) {
    const site=findSite(g,id,taken);
    if(!site)continue; // A legacy save may have built over every valid shelf.
    taken.push(site);
    sites.push(site);
  }
  return sites;
}
