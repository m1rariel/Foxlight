import { mobLineOfSight, mobProtected, perceptionSettings } from './mob-perception.js';
import { hop } from './slime-motion.js';
import { healthLimit } from './vitals.js';
import { chosen } from './talents.js';
import { restoreFoxTimers } from './fox-talents.js';

export const wispLimit=5;

export function saveFox(g) {
  if(g.h.species!=='fox')return {};
  const result=g.wisps ? {wisps:g.wisps} : {};
  if(g.foxTimers && Object.values(g.foxTimers).some(Boolean))result.foxTimers={...g.foxTimers};
  return result;
}
export function restoreFox(g,save) {
  const n=save?.wisps;
  g.wisps=g.h.species==='fox' && Number.isInteger(n) && n>=0 && n<=wispLimit ? n : 0;
  g.decoys=[];
  restoreFoxTimers(g,save?.foxTimers);
}
export function saveFromDefeat(g) {
  if (g.h.species!=='fox' || g.h.hp>0) return false;
  if (g.wisps!==wispLimit) {
    if(g.foxTimers)g.foxTimers.spirit=0;
    return false;
  }
  g.wisps=0;
  g.h.hp=Math.ceil(healthLimit(g.h)/2);
  return true;
}

export function leaveDecoy(g) {
  const {x,y,face,species}=g.h;
  if (species!=='fox')return;
  const d={x,y,face,remaining:2};
  if(chosen(g.h,20,'a'))d.atEnd=true;
  if(chosen(g.h,20,'b'))d.exchange=true;
  g.decoys.push(d);
}

export function tickDecoys(g,dt) {
  for (let i=g.decoys.length-1;i>=0;i--) {
    const d=g.decoys[i];
    if(d.atEnd && !g.h.dash) {
      const {x,y,face}=g.h;
      g.decoys.push({x,y,face,remaining:2});
      delete d.atEnd;
    }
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
