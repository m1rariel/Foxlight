// Offline geometry survey only. Run from Foxlight with node work/tickets/spawn-check.mjs
import {generateMap,SIZES} from '../../game/generator.js';
import {landmarks} from '../../game/landmarks.js';
import {landscapeAt} from '../../game/biomes.js';
import {CELL} from '../../game/grid.js';

function survey(size,seed) {
  const mapSpec={generatorVersion:7,size,seed};
  const m=generateMap(mapSpec), world={map:m,mapSpec};
  const {ruins,temples}=landmarks(m,seed);
  const counts={size,seed,ruins:ruins.length};
  const add=k=>counts[k]=(counts[k]??0)+1;
  const solid=(x,y)=>!!m.baseAt(x*CELL,y*CELL,'front');
  function fits(x,y,w,h,floor=true) {
    for(let i=x-1;i<x-1+w;i++){
      if(floor&&!solid(i,y))return false;
      for(let j=1;j<=h;j++)if(solid(i,y-j))return false;
    }
    return true;
  }
  const jungle=[];
  for(let x=m.west/CELL+1;x<m.east/CELL-2;x++){
    const biome=m.biomeAt(x*CELL,0), y=m.ground(x*CELL)/CELL;
    const flat=fits(x,y,3,3);
    if(flat)add(biome);
    if(x*CELL===576&&flat&&biome==='valley')add('tutorial');
    if(biome==='jungle')jungle.push({x,flat});
    if(biome==='desert'&&flat&&ruins.some(p=>Math.abs(p.x/CELL-x)>=6&&Math.abs(p.x/CELL-x)<=14))add('mimic');
    for(let r=-32;r<0;r++){
      if(solid(x,r)&&fits(x,r,3,3)&&fits(x,r-3,4,3,false))add('sky');
    }
    for(let r=27;r<m.bottom/CELL;r++){
      if(!m.tunnels(x,r-1)||m.tunnels(x,r))continue;
      const zone=landscapeAt(world,x*CELL,(r-1)*CELL);
      const key=zone==='frost'?'ice':zone;
      if(fits(x,r,2,2))add(key+'Small');
      if(fits(x,r,4,3,false))add(key+'Air');
      if(!fits(x,r,3,3))continue;
      add(key);
      if(m.tunnels(x,r-5)>=2)add('beam');
    }
  }
  counts.swamp=0;
  for(let i=0;i+24<=jungle.length;i++){
    const strip=jungle.slice(i,i+24);
    if(strip.some(c=>temples.some(p=>Math.abs(c.x-p.x/CELL)<6)))continue;
    counts.swamp=Math.max(counts.swamp,strip.slice(1,-1).filter(c=>c.flat).length);
  }
  return counts;
}
const rows=Object.keys(SIZES).flatMap(size=>[0,1,42,147,302082,999999].map(seed=>survey(size,seed)));
console.table(rows.filter(r=>r.seed===302082));
for(const key of new Set(rows.flatMap(r=>Object.keys(r)))){
  if(key==='size'||key==='seed')continue;
  const values=rows.map(r=>r[key]??0);
  console.log(key,Math.min(...values),Math.max(...values),'zero',rows.filter(r=>!r[key]).map(r=>r.size+'/'+r.seed).join(' '));
}
