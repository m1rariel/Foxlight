import { countdown } from './countdown.js';
import { heroNumber } from './combat-numbers.js';
import { combatTargets } from './mini-sites.js';
import { levelFor, noteMagic, PROFESSIONS } from './professions.js';
import { spend, healthLimit, manaLimit } from './vitals.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { observeSpell } from './spirit-trials.js';
import { hop } from './slime-motion.js';

const advanced=['knowsSummon','knowsBarrier','knowsHeal','knowsWind','knowsEarth'];
const spellFlags=['lit','knowsSpark','grimoire','knowsIce',...advanced];

// Missing fields predate the spell system. A malformed flag would otherwise
// clear every dependent spell when the next snapshot is written.
export function readableSpells(save) {
  const {sparkHits,magicCycle}=save;
  return spellFlags.every(key=>save[key]===undefined || typeof save[key]==='boolean') &&
    (sparkHits===undefined || (Number.isInteger(sparkHits) && sparkHits>=0 && sparkHits<=10)) &&
    (magicCycle===undefined || (Number.isInteger(magicCycle) && magicCycle>=0 &&
      magicCycle<PROFESSIONS.magic.unlocks[0].every));
}

export function payForSpell(g,cost) {
  const h=g.h;
  if(!spend(h,'mana',cost)) return false;
  const reward=PROFESSIONS.magic.unlocks[0];
  const eligible=levelFor(g.professions.magic.xp)>=reward.level;
  noteMagic(g.professions);
  if(eligible) {
    g.magicCycle=((g.magicCycle||0)+1)%reward.every;
    if(!g.magicCycle) {
      h.mana=Math.min(manaLimit(h),h.mana+reward.mana);
      g.texts.push({x:h.x,y:h.y-38,str:'+1 мана',col:'bbaaff',life:.9});
    }
  }
  g.used=true;
  return true;
}
export function payForIce(g) {
  if (!g.knowsIce) return '';
  if (!payForSpell(g,2)) return 'Не хватает маны';
  observeSpell(g,'ice');
  return 'cast';
}

export function castBarrier(g) {
  if (!g.knowsBarrier) return '';
  if (!payForSpell(g,2)) return 'Не хватает маны';
  if (!g.h.barrier) g.h.barrierRemainder=0;
  g.h.barrier=5;
  return 'cast';
}

export function restoreSpells(g,save) {
  g.magicCycle=levelFor(g.professions.magic.xp)>=5 && [1,2].includes(save?.magicCycle)?save.magicCycle:0;
  g.sparkHits=g.knowsSpark && Number.isInteger(save?.sparkHits) ? Math.min(10,Math.max(0,save.sparkHits)) : 0;
  g.grimoire=g.knowsSpark && save?.grimoire===true;
  g.knowsIce=g.grimoire && save.knowsIce===true;
  for(const name of advanced) g[name]=g.knowsIce && save[name]===true;
}
export function spellDelta(g) {
  return {...(g.magicCycle && {magicCycle:g.magicCycle}),...(g.sparkHits && {sparkHits:g.sparkHits}),...(g.grimoire && {grimoire:true}),
    ...(g.knowsIce && {knowsIce:true}),...Object.fromEntries(advanced.filter(key=>g[key]).map(key=>[key,true]))};
}
const valid=m=>m.hp>0 && !(m.respawn>0) && !m.ai?.buried;
const clear=(g,x,y,m)=>!mobProtected(g,g.h.x) && !mobProtected(g,m.x) &&
  mobLineOfSight(g,x,y,m.x,m.y-hop(m)-10);

export function useSpell(g,{kind,x,y},origin=g.h,onCast,repeating=false) {
  const h=g.h;
  if(kind==='target' && g.spirit) {
    const target=combatTargets(g).filter(valid).find(m=>Math.hypot(m.x-x,m.y-hop(m)-10-y)<=20);
    if(!target || !clear(g,h.x,h.y-16,target)) return 'Укажи видимую цель';
    g.spirit.target=target;
    return 'Дух · Атаковать';
  }
  if(kind==='summon' && g.knowsSummon && g.spirit && !repeating) {
    g.spirit.target=null;
    return 'Дух · Следовать';
  }
  if(kind==='barrier') {
    const result=castBarrier(g);
    if (result==='cast') {
      onCast?.();
      return 'Барьер · 5 с';
    }
    return result;
  }
  if(!(kind==='summon' && g.knowsSummon || kind==='heal' && g.knowsHeal)) return '';
  if(kind==='heal' && h.hp>=healthLimit(h) && !repeating) return 'Здоровье полное';
  if(!payForSpell(g,2)) return 'Не хватает маны';
  onCast?.();
  g.used=true;
  if(kind==='summon') {
    g.spirit={x:origin.x,y:origin.y-20,life:20,wait:0,target:null};
    return 'Дух · T атаковать, Y следовать';
  }
  const gain=Math.min(30,healthLimit(h)-h.hp);
  h.hp+=gain;
  if(gain)heroNumber(g,gain,'heal');
  g.effects.push({id:'heal',x:origin.x,y:origin.y,t:0,dir:1});
  return 'Лечение · +'+gain;
}

export function tickSpirit(g,dt,damageMob) {
  const s=g.spirit,h=g.h;
  if(!s) return;
  s.life-=dt;
  if(s.life<1e-8 || h.hp<=0) {g.spirit=null;return;}
  s.wait=countdown(s.wait,dt);
  if(s.target && (!valid(s.target) || !combatTargets(g).includes(s.target) ||
      !clear(g,h.x,h.y-16,s.target))) s.target=null;
  const m=s.target;
  const dx=(m?m.x:h.x-h.face*21)-s.x,dy=(m?m.y-hop(m)-10:h.y-31)-s.y;
  const f=Math.min(1,190*dt/(Math.hypot(dx,dy)||1));
  s.x+=dx*f;s.y+=dy*f;
  if(m && Math.hypot(dx,dy)<=14 && !s.wait && clear(g,s.x,s.y,m)) {
    damageMob(g,m,m.y-hop(m),Math.sign(dx)||h.face,1,null,s.x);
    s.wait=.9;
  }
}

export function drawSpirit(b,g,cam) {
  const s=g.spirit;
  if(!s) return;
  const x=Math.round(s.x-cam), y=Math.round(s.y+Math.sin(g.t*6)*2);
  const body=s.target?'ffb764':'65e8cb';
  b.glow(x,y,22,body,.48);
  for(let i=1;i<5;i++) b.r(x-i+Math.round(Math.sin(g.t*6+i)*2),y+10-2*i,2*i,2,body);
  b.oval(x,y,6,5,'38355d');
  b.oval(x,y-1,5,4,body);
  for(const d of [-1,1]) {
    b.r(x+4*d-1,y-7,2,4,body);
    b.r(x+2*d,y-2,1,3,'2d2448');
  }
  b.r(x-6,y+11,12,1,'34304b');
  b.r(x-6,y+11,Math.ceil(12*s.life/20),1,body);
}
