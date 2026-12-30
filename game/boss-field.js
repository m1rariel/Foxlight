import * as wild from './boss-wild-field.js';
import * as myth from './boss-myth-field.js';

export const fieldRules=id=>['valley','mushroom','frost','jungle'].includes(id)?wild:myth;

// Only scalar state goes in a save. Coordinates of ongoing tells stay locked
// even while the actor crosses the room or leaves a platform.
const bounds={
  valley:{tree:[0,4],lift:[0,4.3],dir:[-1,1]},
  mushroom:{capA:[-190,190],capB:[-190,190],swap:[0,3.2],nextCap:[0,1],bloom:[0,4.8],spot:[-218,218],spent:[0,1]},
  frost:{skate:[0,4.1],vx:[-315,315],crash:[0,1.15],dir:[-1,1],spent:[0,1]},
  jungle:{arc:[0,Math.PI*2],cut:[0,3],coil:[0,2.85],anchor:[-190,190],start:[-190,190]},
  sky:{crack:[0,7],collapse:[0,3]}, depths:{armor:[0,2]},
  desert:{pit:[-180,180],burrow:[0,1]}, crystal:{prism:[-1,1],refract:[0,4]},
};
export function restoreField(id,raw){
  const fresh={x:130,y:0,age:0};
  if(!raw || ![raw.x,raw.y,raw.age].every(Number.isFinite))return fresh;
  const fields={...bounds[id],x:[id==='depths'?78:-190,195],y:[-160,0],age:[0,1e7],
    origin:[-195,195],walk:[0,Math.PI*2],speed:[-400,400]};
  const field={};
  for(const [key,[min,max]] of Object.entries(fields)){
    if(!Object.hasOwn(raw,key))continue;
    const value=raw[key];
    if(!Number.isFinite(value) || value<min || value>max)return fresh;
    field[key]=value;
  }
  if(!myth.validMythField(id,field) ||
    field.dir!=null && Math.abs(field.dir)!==1 ||
    field.skate>=1.85 && !field.dir ||
    field.coil>=1.2 && (field.start==null || field.anchor==null) ||
    field.lift>0 && (!field.dir || !Number.isInteger(field.tree)))return fresh;
  return field;
}

export function foothold(m,x,y){
  if(!m?.field || m.intro)return Infinity;
  return fieldRules(m.arena).fieldFloor?.(m,x,y)??Infinity;
}
export function copyPositions(m){
  return m.field?wild.copySpots(m):undefined;
}
