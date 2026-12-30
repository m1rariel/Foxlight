import { scaledDamage } from './difficulty.js';
import { vulnerableDamage } from './conditions.js';
import { counterWindow } from './professions.js';
import { spend } from './vitals.js';
import { strikePoise } from './poise.js';
import { hop } from './slime-motion.js';
import { armorLimit, armorPoints } from './armor.js';

export const guardCost=2;
const parryWindow=.18;
export function updateGuard(h,input,dt) {
  const held=!!input.guard;
  const pressed=held && !h.guardHeld;
  h.guardHeld=held;
  h.guardFlash=Math.max(0,(h.guardFlash||0)-dt);
  h.parryFlash=Math.max(0,(h.parryFlash||0)-dt);
  if(held && h.action?.tool===0 && !h.action.heavy && h.action.t>=.26) {
    h.action=null;
    h.combo=0;
  }
  h.guarding=held && !input.dash && !h.dash && !h.action && !h.grab && !h.stun && h.hp>0;
  if(pressed || !h.guarding) h.parrySpark=false;
  if(!h.guarding) {
    h.parryTime=-1;
    return;
  }
  h.parryTime=pressed ? parryWindow : (h.parryTime ?? -1)-dt;
  if(input.parrySpark && h.parryTime>=-1e-9) h.parrySpark=true;
  h.queue=0;
  if(h.charge) {h.charge=0;h.chargeBlocked=true;}
}

// Projectiles have no mob source. Area pulses, waves and grabs can arrive
// through the same contact callback as melee strikes.
function melee(m) {
  const a=m.ai;
  return m.id!=='puffball' && m.id!=='leech' &&
    !['splash','grab','pulse'].includes(a?.move) && a?.frostAirMove!=='wave' &&
    a?.heavyMove!=='slam' && a?.canopyMove!=='pulse' && a?.mimicMove!=='tongue';
}
export function defend(g,m,stats,attack,dx,damage) {
  const h=g.h;
  if(damage<=0) return 0;
  // Direct hits keep fractional damage until armor and the guard are applied.
  const scaled=vulnerableDamage(h,scaledDamage(g,damage));
  const reduced=scaled*(100-Math.min(armorLimit,armorPoints(g)));
  const guarding=h.guarding && dx*h.face<0;
  if(!guarding || h.stamina<guardCost) {
    if(guarding) {
      if(h.stamina>0) spend(h,'stamina',h.stamina);
      h.parryTime=-1;
    }
    return Math.max(1,Math.round(reduced/100));
  }
  spend(h,'stamina',guardCost);
  if(attack && m && h.parryTime>=-1e-9 && melee(m)) {
    h.parryTime=-1;
    h.parryFlash=.2;
    h.parryDir=h.face;
    const window=counterWindow(g.professions);
    if(window)h.counterUntil=g.t+window;
    m.didHit=true;
    m.hitAt=g.t;
    m.parriedUntil=g.t+.7;
    if(strikePoise(m,stats,3) && (!m.id || m.id==='slime')) {
      m.y-=hop(m);
      m.phase=0;
      m.jumpClip=null;
    }
    g.sounds.push('parry');
    return 0;
  }
  h.guardFlash=.14;
  return Math.max(1,Math.round(reduced*3/1000));
}

export function drawGuard(b,h,x,y) {
  if(!h.guarding && !h.parryFlash && !h.guardFlash) return;
  if(h.parryFlash>0)return drawParry(b,x,y,h.parryDir??h.face,h.parryFlash);
  drawArc(b,x,y,h.face,13,h.guardFlash?'ffffff':h.stamina<guardCost?'ce7767':'9be9fc',false);
}

export function drawParry(b,x,y,dir,remaining) {
  drawArc(b,x,y,dir,18+Math.round((.2-remaining)*40),'fff7ac',true);
}

function drawArc(b,x,y,dir,radius,edge,flash) {
  for(let i=-10;i<=10;i++) {
    const u=x+dir*(radius-Math.round(i*i/20)),v=y-17+i;
    b.r(u-1,v,3,1,'263757');
    b.r(u,v,flash?2:1,1,edge);
  }
  if(flash) for(const dy of [-12,0,12]) b.star(x+dir*(radius+3),y-17+dy,dy?2:4,edge);
}
