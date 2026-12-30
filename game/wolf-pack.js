import { countdown } from './countdown.js';
import { chosen } from './talents.js';
import { seriesWindow, callDuration, ordinaryRate, onWolfHit, tickWolfTalents, bitePower,
  saveWolfTalents, restoreWolfTalents, drawWolfTalents } from './wolf-talents.js';
import { attackSpeedFactor, noteCompanionPractice, noteDamage, noteHit, restore, serialize } from './rage.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { combatTargets } from './mini-sites.js';
import { hop } from './slime-motion.js';
import { blocked } from './terrain.js';

const friend=h=>({x:h.x,y:h.y,face:h.face,wait:0,bite:0});
const bounded=(v,limit)=>Number.isFinite(v)?Math.max(0,Math.min(limit,v)):0;
export function restoreWolves(g,save) {
  if(g.h.species!=='wolf')return;
  const data=save?.wolves;
  const {rage,companion}=restore(data,seriesWindow(g.h));
  rage.lastHit=g.t;
  const cooldown=bounded(data?.cooldown,20);
  const remaining=Math.min(bounded(data?.remaining,callDuration(g.h)),cooldown);
  g.wolves={rage,companion,alpha:friend(g.h),cooldown,remaining,
    ghosts:[]};
  restoreWolfTalents(g,data);
  if(remaining)g.wolves.ghosts=Array.from({length:g.wolves.large?4:2},(_,i)=>({
    ...friend(g.h),wait:bounded(data.waits?.[i],.9),
  }));
}
export function wolfDelta(g) {
  if(!g.wolves)return {};
  const {cooldown,remaining,ghosts}=g.wolves;
  return {wolves:{
    ...serialize(g.wolves,seriesWindow(g.h)),...saveWolfTalents(g),cooldown,remaining,
    ...(remaining?{waits:ghosts.map(w=>w.wait)}:{}),
  }};
}
export const rageRate=g=>g.wolves?attackSpeedFactor(g.wolves.rage)*ordinaryRate(g):1;
export function wolfHit(g,target) {
  if(!g.wolves)return;
  noteHit(g.wolves.rage,g.t,seriesWindow(g.h));
  onWolfHit(g,target);
}
export function wolfHurt(g,amount) {
  if(!g.wolves || !(amount>0) || !Number.isFinite(amount))return;
  noteDamage(g.wolves.rage,amount);
  if(g.h.hp>0 && chosen(g.h,10,'b'))g.wolves.reply=2;
}
export function wolfVictory(g,m) {
  const pack=g.wolves;
  if(!pack || Math.hypot(pack.alpha.x-m.x,pack.alpha.y-m.y)>160)return;
  noteCompanionPractice(pack.companion);
  if(!pack.arena)g.texts.push({x:pack.alpha.x,y:pack.alpha.y-23,str:'Альфа +1',col:'a4e1ff',life:.85});
}
function follow(g,w,x,y,dt,ghost,arena) {
  const dx=x-w.x,dy=y-w.y;
  const step=Math.min(1,dt*(ghost?210:175)/(Math.hypot(dx,dy)||1));
  if(Math.abs(dx)>2)w.face=Math.sign(dx);
  if(Math.hypot(dx,dy)>280 || !arena && !ghost && blocked(g,w.x+dx*step,w.y+dy*step,6,12)){
    w.x=arena?arena.x:g.h.x;w.y=arena?arena.y:g.h.y;
  } else {
    w.x+=dx*step;w.y+=dy*step;
  }
}
export function tickWolfTimers(g,dt) {
  const pack=g.wolves,h=g.h;
  if(!pack)return;
  tickWolfTalents(g,dt);
  pack.cooldown=pack.cooldown<=dt+1e-8?0:pack.cooldown-dt;
  pack.remaining=pack.remaining<=dt+1e-8?0:pack.remaining-dt;
  if(!pack.remaining || h.hp<=0){pack.ghosts=[];pack.remaining=0;pack.large=false;pack.carry=0;}
  for(const w of pack.ghosts){
    w.wait=countdown(w.wait,dt);
    w.bite=Math.max(0,w.bite-dt);
  }
}
export function tickWolves(g,dt,ability,damageMob,arena) {
  const pack=g.wolves,h=g.h;
  if(!pack)return;
  // Companions keep their distance from the hero when crossing the portal.
  // This frame marker is transient: saves already restore them beside the hero.
  if(!!pack.arena!==!!arena) {
    const dx=arena?arena.x-h.x:h.x-pack.arena.x;
    const dy=arena?arena.y-h.y:h.y-pack.arena.y;
    for(const w of [pack.alpha,...pack.ghosts]){w.x+=dx;w.y+=dy;}
  }
  pack.arena=arena?{x:arena.x,y:arena.y}:null;
  const hero=arena?{...h,x:arena.x,y:arena.y}:h;
  tickWolfTimers(g,dt);
  if(h.hp<=0 || g.noclip || g.respawn>0)return;
  if(ability && !pack.cooldown && !h.stun && !h.grab && !h.hurt) {
    pack.cooldown=20;pack.remaining=callDuration(h);
    pack.large=pack.nextCall>0;
    pack.nextCall=0;
    pack.ghosts=Array.from({length:pack.large?4:2},()=>friend(hero));
    g.used=true;
  }
  follow(g,pack.alpha,hero.x-h.face*23,hero.y,dt,false,arena);
  for(const [index,w] of pack.ghosts.entries()){
    let target=null,range=160;
    if(arena) {
      const m=arena.target;
      if(m?.id==='arenaBoss' && m.hp>0 && Math.hypot(hero.x-m.x,hero.y-m.y)<range)target=m;
    } else if(!mobProtected(g,h.x))for(const m of combatTargets(g)){
      if(m.hp<=0 || m.respawn>0 || m.ai?.buried || mobProtected(g,m.x))continue;
      const y=m.y-hop(m),d=Math.hypot(h.x-m.x,h.y-y);
      if(d<160 && (d<range || m===pack.focusTarget) && mobLineOfSight(g,h.x,h.y-16,m.x,y-10)){
        range=d;target=m;
        if(m===pack.focusTarget)break;
      }
    }
    const side=index%2?1:-1;
    const x=target?target.x+side*12:hero.x+side*(index<2?42:66);
    const y=target?target.y-(arena?0:hop(target)):hero.y;
    follow(g,w,x,y,dt,true,arena);
    if(!target || Math.hypot(w.x-x,w.y-y)>4)continue;
    w.face=-side;
    if(!w.wait && target.hp>0 && (arena || mobLineOfSight(g,w.x,w.y-8,target.x,y-10))){
      const power=bitePower(pack);
      if(power)damageMob(g,target,y,w.face,power,null,w.x);
      w.wait=.9;w.bite=.18;
    }
  }
}
export function drawWolves(b,g,cam,offsetY=0) {
  if(!g.wolves || g.h.hp<=0 || g.noclip)return;
  drawWolfTalents(b,g,cam,offsetY);
  const {alpha,ghosts}=g.wolves;
  for(const [index,w] of [alpha,...ghosts].entries()){
    const ghost=w!==alpha,d=w.face;
    const x=Math.round(w.x-cam);
    const lift=ghost?(index>2?21:6)-Math.sin(g.t*5+x*.05)*2:0;
    const y=Math.round(w.y+offsetY-lift);
    const coat=ghost?'79dbff':'697c9d',light=ghost?'ddffff':'c8d9e4',dark=ghost?'376595':'263453';
    if(ghost)b.glow(x,y-7,18,coat,.35);
    b.line(x-d*5,y-6,x-d*14,y-11,coat,3);
    for(const foot of [-5,5]){
      const step=Math.abs(g.h.vx)>4?Math.round(Math.sin(g.t*18)*Math.sign(foot)*2):0;
      b.line(x+foot,y-6,x+foot+step,y-1,dark,3);
    }
    b.oval(x,y-7,9,5,dark);
    b.oval(x,y-8,8,4,coat);
    b.r(x-4,y-6,9,2,light);
    const head=x+d*(w.bite?10:7);
    for(const side of [-1,1])b.poly(coat,head+side*4,y-18,head+side*5,y-10,head,y-10);
    b.oval(head,y-10,5,5,coat);
    b.r(head+d*5-3,y-10,6,3,light);
    b.p(head+d*7,y-10,dark);
    b.r(head+d*2-1,y-13,2,2,'17213a');
  }
}
