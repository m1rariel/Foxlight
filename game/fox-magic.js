import { mobLineOfSight, mobProtected, perceptionSettings } from './mob-perception.js';
import { hop } from './slime-motion.js';
import { healthLimit } from './vitals.js';

export const wispLimit=5;

export function saveFox(g) {
  return g.h.species==='fox' && g.wisps ? {wisps:g.wisps} : {};
}
export function restoreFox(g,save) {
  const n=save?.wisps;
  g.wisps=g.h.species==='fox' && Number.isInteger(n) && n>=0 && n<=wispLimit ? n : 0;
  g.decoys=[];
}
export function saveFromDefeat(g) {
  if (g.h.species!=='fox' || g.h.hp>0 || g.wisps!==wispLimit) return false;
  g.wisps=0;
  g.h.hp=Math.ceil(healthLimit(g.h)/2);
  return true;
}

export function leaveDecoy(g) {
  const {x,y,face,species}=g.h;
  if (species==='fox') g.decoys.push({x,y,face,remaining:2});
}

export function tickDecoys(g,dt) {
  for (let i=g.decoys.length-1;i>=0;i--) {
    const d=g.decoys[i];
    d.remaining-=dt;
    if (d.remaining>1e-8) continue;
    g.decoys.splice(i,1);
    g.effects.push({id:'falseTrail',x:d.x,y:d.y-15,t:0,dir:d.face});
  }
}

// Only targeting sees a stationary double. World writes (e.g. projectiles)
// go to the real simulation, and hit resolution still uses the actual hero.
export function lureView(g,m,night) {
  if (!g.decoys.length || g.noclip || g.h.hp<=0 || g.h.grab?.mob===m) return g;
  const feet=m.y-hop(m);
  const range=perceptionSettings(g,m,night,{feetY:feet}).detection;
  for (let i=g.decoys.length-1;i>=0;i--) {
    const d=g.decoys[i];
    if (mobProtected(g,d.x) || Math.hypot(d.x-m.x,d.y-16-(feet-8.5))>range ||
        !mobLineOfSight(g,m.x,feet-9,d.x,d.y-16)) continue;
    const target={...g.h,x:d.x,y:d.y,vx:0,vy:0,face:d.face,dash:0,action:null,grab:null};
    return new Proxy(g,{get:(world,key)=>key==='h'?target:world[key]});
  }
  return g;
}
