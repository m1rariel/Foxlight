import { attackPower } from './abilities.js';
import { castBarrier, payForIce } from './combat-spells.js';
import { applyCondition } from './conditions.js';
import { dashProtected } from './vitals.js';

const windup=.65;
const speed=300;
const iceLife=.8, reflectedLife=1.25;
const arenaEdge=224, minLanceY=-208-speed*iceLife;
const maxSavedLances=32;
export const mirrorMuzzle={x:-29,y:-29};
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const mirrorLedge={left:22,right:62,y:-24};
export const mirrorSpellName=kind=>kind==='ice'?'Ледяное копьё':'Барьер';

export function restoreMirror(raw) {
  const state={barrier:0,barrierRemainder:0};
  if (Number.isFinite(raw?.barrier)) state.barrier=clamp(raw.barrier,0,5);
  if (raw?.barrierRemainder===.5 && state.barrier) state.barrierRemainder=.5;
  const copy=raw?.copy;
  if (['ice','barrier'].includes(copy?.kind) && Number.isFinite(copy.age) &&
      copy.age>=0 && copy.age<windup+(copy.kind==='ice'?reflectedLife:0) &&
      Number.isFinite(copy.x) && Number.isFinite(copy.y)) {
    state.copy={kind:copy.kind,age:copy.age,x:clamp(copy.x,-218,218),y:clamp(copy.y,-208,0)};
  }
  return state;
}

export function restoreIceLances(raw,canAmbush) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0,maxSavedLances).flatMap(shot=>{
    if (shot?.kind!=='ice') return [];
    const {x,y,dx,dy,age,power,fromShadow}=shot;
    if (![x,y,dx,dy,age].every(Number.isFinite) || Math.abs(x)>arenaEdge ||
        y<minLanceY || y>=0 || age<0 || age>=iceLife ||
        Math.abs(Math.hypot(dx,dy)-1)>1e-8 || typeof fromShadow!=='boolean' ||
        (fromShadow && !canAmbush) || power!==(fromShadow?6:2)) return [];
    return [{kind:'ice',x,y,dx,dy,age,power,fromShadow}];
  });
}

function direction(x,y,toX,toY,face) {
  const dx=toX-x,dy=toY-y,len=Math.hypot(dx,dy);
  return {dx:len?dx/len:face,dy:len?dy/len:0};
}
function advance(shot,dt,x,y,floor) {
  const steps=Math.max(1,Math.ceil(dt*speed/4));
  for (let i=0;i<=steps;i++) {
    const distance=dt*speed*i/steps;
    const u=shot.x+shot.dx*distance,v=shot.y+shot.dy*distance;
    if (v>=floor(u) || Math.abs(u)>arenaEdge) return 'wall';
    if (Math.abs(u-x)<=13 && v>=y-36 && v<=y+1) return 'hit';
  }
}
export function reflectedIce(copy,x,after=0,feet=0) {
  const age=Math.max(0,copy.age-windup+after);
  const origin=x+mirrorMuzzle.x;
  const ray=direction(origin,feet+mirrorMuzzle.y,copy.x,copy.y,-1);
  return {x:origin+ray.dx*age*speed,y:feet+mirrorMuzzle.y+ray.dy*age*speed,...ray,kind:'ice',age};
}
export const mirrorPreparing=copy=>copy && copy.age<windup;

export function castAtMirror(g,s,m,cast,notify) {
  if (!cast || !['ice','barrier'].includes(cast.kind) || g.h.hp<=0) return;
  const h=g.h,state=m.mirror;
  if (cast.kind==='barrier') {
    const result=castBarrier(g);
    if (!result) return;
    if (result!=='cast') return notify(result);
  } else {
    if (!Number.isFinite(cast.x) || !Number.isFinite(cast.y)) return;
    const result=payForIce(g);
    if (!result) return;
    if (result!=='cast') return notify(result);
    const x=s.x,y=s.y-16;
    const ray=direction(x,y,cast.x-Math.floor((g.viewWidth??512)/2),
      cast.y-Math.floor((g.viewHeight??288)/2)-64,h.face);
    const fromShadow=h.ambush && h.shadow>0;
    const shot={x,y,...ray,kind:'ice',age:0,power:2*attackPower(h),fromShadow};
    m.iceLances=[...(m.iceLances??[]),shot];
  }
  // Finish the visible wind-up and the launched lance before copying again.
  if (!state.copy) {
    state.copy={kind:cast.kind,x:s.x,y:s.y-16,age:0};
    notify('Змей копирует · '+mirrorSpellName(cast.kind));
  }
}

export function tickMirror(g,s,m,dt,bossX,floor,hitBoss,hitHero,notify,feet=floor(bossX)) {
  const state=m.mirror;
  state.barrier=Math.max(0,state.barrier-dt);
  if (state.barrier<1e-8) state.barrier=0;
  const copy=state.copy;
  if (copy) {
    const before=copy.age;
    copy.age+=dt;
    if (before<windup && copy.age>=windup) {
      if (copy.kind==='barrier') {
        state.barrier=5;
        state.barrierRemainder=0;
        notify('Зеркальный барьер · 5 с');
        state.copy=null;
      } else g.sounds.push('rattle');
    }
    if (copy.kind==='ice' && copy.age>=windup) {
      const shot=reflectedIce({...copy,age:before},bossX,0,feet);
      const elapsed=Math.min(copy.age-windup,reflectedLife)-Math.max(0,before-windup);
      const impact=advance(shot,elapsed,s.x,s.y,floor);
      if (impact==='hit' && !g.h.inv && !dashProtected(g.h)) {
        if (hitHero(16,bossX+mirrorMuzzle.x)>0) applyCondition(g.h,'slow');
      }
      if (impact || copy.age-windup>=reflectedLife) state.copy=null;
    }
  }
  if (g.h.hp<=0 || !m.iceLances?.length) return;
  // The save takes a shallow copy of the boss, so replace the flight records.
  const flying=[];
  for (const shot of m.iceLances) {
    if (!s.boss) break;
    const elapsed=Math.min(dt,iceLife-shot.age);
    const impact=advance(shot,elapsed,bossX,feet,floor);
    if (impact==='hit') hitBoss({...shot});
    const age=shot.age+elapsed;
    if (!impact && age<iceLife-1e-8) flying.push({...shot,age,
      x:shot.x+shot.dx*elapsed*speed,y:shot.y+shot.dy*elapsed*speed});
  }
  m.iceLances=flying;
}
