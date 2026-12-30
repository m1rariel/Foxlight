import { strikeHP } from './combat-scale.js';
import { chosen } from './talents.js';
import { CELL } from './grid.js';
import { blocked, vertical } from './terrain.js';
import { fluidAt } from './water.js';
import { combatTargets } from './mini-sites.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { hop } from './slime-motion.js';
import { eliteSize } from './elite.js';

const has=(g,rank,side)=>g.h.species==='fox' && chosen(g.h,rank,side);
const remaining=(n,max)=>Number.isFinite(n) && n>0 && n<=max ? n : 0;

function timersFrom(data) {
  return {attack:remaining(data?.attack,2),guard:remaining(data?.guard,3),
    spirit:remaining(data?.spirit,8)};
}

export function restoreFoxTimers(g,data) {
  if(g.h.species==='fox')g.foxTimers=timersFrom(data);
}

// The hero can change species without a world reload.
const timersFor=g=>g.foxTimers ??= timersFrom();

export function ultimate(g) {
  const h=g.h;
  if(!(has(g,30,'a') || has(g,30,'b')) || h.hp<=0 || h.stun || h.grab ||
      g.noclip || g.respawn>0 || g.foxTimers?.spirit>0)return false;
  timersFor(g).spirit=8;
  g.used=true;
  return true;
}

export function foxSpeed(g) {
  return has(g,30,'a') && g.foxTimers?.spirit>0 ? 1.25 : 1;
}

export function foxStrike(g,m,hit,swordDamage) {
  const h=g.h;
  if(h.species!=='fox' || hit.heavy || hit.fangMove || hit.finish || hit.counter)
    return swordDamage(m,hit.power,h);
  const timers=timersFor(g);
  const power=hit.power*(has(g,30,'a') && timers.spirit>0 ? 1.3 : 1);
  const damage=swordDamage(m,power,h);
  if(!has(g,10,'a') || !g.wisps || timers.attack>0)return damage;
  timers.attack=2;
  return damage+strikeHP;
}

export function foxGuard(g,loss) {
  if(loss<=0 || !has(g,10,'b') || !g.wisps || g.foxTimers?.guard>0)return loss;
  timersFor(g).guard=3;
  return Math.max(0,loss-10);
}

// A failed exchange consumes the repeat input, never a second dash charge.
export function swapDecoy(g) {
  if(!has(g,20,'b'))return false;
  const d=g.decoys.at(-1);
  if(!d?.exchange || !(d.remaining>0))return false;
  const {x,y}=d,h=g.h;
  if(!Number.isFinite(x) || !Number.isFinite(y) || x<g.map.west+12 || x>g.map.east-12 ||
     blocked(g,x,y) || ['lava','poison','honey'].includes(fluidAt(g,x,y-6)))return true;
  for(const m of combatTargets(g)) {
    if(m.hp<=0 || m.respawn>0)continue;
    const feet=m.y-hop(m),size=eliteSize(m);
    if(Math.abs(m.x-x)<6+12*size && y>feet-17*size && y-32<feet)return true;
  }
  Object.assign(d,{x:h.x,y:h.y,face:h.face,exchange:false});
  Object.assign(h,{x,y,vx:0,vy:0,knock:0,wall:0,climbing:false,leap:null,highJump:false});
  h.grounded=vertical(g,h,y)===y;
  return true;
}

function pulse(g,damageMob) {
  const h=g.h;
  if(mobProtected(g,h.x))return;
  for(const m of combatTargets(g)) {
    if(m.hp<=0 || m.respawn>0 || m.ai?.buried || mobProtected(g,m.x))continue;
    const y=m.y-hop(m);
    if(Math.hypot(m.x-h.x,y-h.y)>5*CELL || !mobLineOfSight(g,h.x,h.y-16,m.x,y-10))continue;
    damageMob(g,m,y,Math.sign(m.x-h.x)||h.face,2,null,h.x);
  }
}

export function tickFoxTalents(g,dt,damageMob) {
  if(g.h.species!=='fox')return;
  const timers=timersFor(g);
  const before=timers.spirit;
  for(const key of ['attack','guard','spirit'])
    timers[key]=timers[key]<=dt+1e-9 ? 0 : timers[key]-dt;
  if(!before || !has(g,30,'b') || g.h.hp<=0)return;
  // Use remaining time so a save on a pulse cannot replay it.
  for(const threshold of [7,4,1])
    if(before>threshold+1e-9 && timers.spirit<=threshold+1e-9)pulse(g,damageMob);
}
