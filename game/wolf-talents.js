import { chosen } from './talents.js';
import { RAGE_MAX, SERIES_WINDOW, tickRage } from './rage.js';
import { effect } from './effects.js';

const bounded=(v,max)=>Number.isFinite(v)?Math.max(0,Math.min(max,v)):0;
const countdown=(v,dt)=>v<=dt+1e-8?0:v-dt;
export const seriesWindow=h=>SERIES_WINDOW+(chosen(h,10,'a') ? .5 : 0);
export const callDuration=h=>chosen(h,20,'a')?10:8;

export function ultimate(g) {
  const {h,wolves:p}=g;
  if(!p || h.species!=='wolf' || h.hp<=0 || g.noclip || g.respawn>0 || h.stun || h.grab || p.ancient || p.nextCall)return false;
  if(chosen(h,30,'a'))p.ancient=8;
  else if(chosen(h,30,'b'))p.nextCall=10;
  else return false;
  g.used=true;
  return true;
}

export function ordinaryRate(g) {
  const a=g.h.action;
  return g.wolves.ancient && a?.tool===0 && !a.heavy && !a.fangMove && !a.counter && !a.finish?1.2:1;
}

export function onWolfHit(g,target) {
  const p=g.wolves;
  if(p.reply>0){
    p.rage.value=Math.min(RAGE_MAX,p.rage.value+1);
    p.reply=0;
  }
  if(target && chosen(g.h,20,'b') && target!==p.focusTarget){
    p.focusTarget=target;
    p.focus=3;
  }
}

export function tickWolfTalents(g,dt) {
  const p=g.wolves;
  // The series clock still expires in ancient form. Only loss of rage stops.
  const frozen=p.ancient>0 && p.ancient+1e-8>=dt?dt:p.ancient;
  if(frozen)tickRage(p.rage,frozen,true);
  tickRage(p.rage,dt-frozen);
  for(const key of ['ancient','nextCall','reply','focus'])
    p[key]=g.h.hp<=0?0:countdown(p[key],dt);
  if(!p.focus || p.focusTarget?.hp<=0 || p.arena){
    p.focusTarget=null;
    p.focus=0;
  }
}

// Integer HP in encounters and boss saves. Round the running pack total,
// retaining signed hundredths so 20 bites always deliver 13 base damage.
export function bitePower(p) {
  if(!p.large)return 1;
  const total=p.carry+65;
  const damage=Math.round(total/100);
  p.carry=total-100*damage;
  return damage;
}

export function saveWolfTalents(g) {
  const {ancient,nextCall,reply,focus,focusTarget:m,large,carry}=g.wolves;
  const data={ancient,nextCall,reply,large,carry};
  if(focus && m?.hp>0){
    if(m===g.miniBoss)data.mark={biome:m.biome,focus};
    else if(g.slimes.includes(m))data.mark={id:m.id,home:m.home,homeY:m.homeY,x:m.x,focus};
  }
  return data;
}

export function restoreWolfTalents(g,data) {
  const {h,wolves:p}=g;
  p.ancient=chosen(h,30,'a')?bounded(data?.ancient,8):0;
  p.nextCall=chosen(h,30,'b')?bounded(data?.nextCall,10):0;
  p.reply=chosen(h,10,'b')?bounded(data?.reply,2):0;
  p.large=!!p.remaining && chosen(h,30,'b') && data?.large===true;
  p.carry=p.large && Number.isInteger(data.carry) && data.carry>=-50 && data.carry<50?data.carry:0;
  const mark=chosen(h,20,'b') && data?.mark;
  p.focusTarget=null;
  if(mark && bounded(mark.focus,3)){
    p.focusTarget=mark.biome
      ? (g.miniBoss?.biome===mark.biome?g.miniBoss:null)
      : g.slimes.find(m=>m.id===mark.id && m.home===mark.home && m.homeY===mark.homeY && m.x===mark.x)??null;
  }
  p.focus=p.focusTarget?bounded(mark.focus,3):0;
}

export function drawWolfTalents(b,g,cam,offsetY) {
  const p=g.wolves,hero=p.arena??g.h;
  const x=Math.round(hero.x-cam),y=Math.round(hero.y+offsetY);
  const time=p.ancient || p.nextCall;
  if(time){
    const color=p.ancient?'ffbd62':'8deaff';
    const age=(p.ancient?8:10)-time;
    if(age<1)effect(b,p.ancient?'falseTrail':'awakening',x,y,age);
    b.glow(x,y-19,27,color,.38);
    for(const side of [-1,1]){
      const ear=x+side*10;
      b.poly(color,ear,y-36,ear+side*4,y-48,ear-side*5,y-40);
      b.line(ear,y-39,ear+side*2,y-44,'fff6d9');
    }
    b.r(x-10,y-52,20,2,'213653');
    b.r(x-10,y-52,Math.ceil(time*(p.ancient?2.5:2)),2,color);
  }
  if(p.reply)b.r(x-5,y-42,Math.ceil(5*p.reply),2,'ff9257');
  const m=p.focusTarget;
  if(p.focus && m?.hp>0 && p.remaining && !p.arena){
    const mx=Math.round(m.x-cam),my=Math.round(m.y)-48;
    b.poly('9cfaff',mx-4,my,mx+4,my,mx,my+4);
  }
}
