import { CELL } from './grid.js';

const chances={valley:.02,jungle:.05,mushroom:.08,desert:.12,frost:.15};
const names=['raging','armored','giant','agile','ferocious','leader'];
const has=(m,id)=>m?.modifiers?.includes(id);
const limit=m=>m.zone==='frost' && m.id!=='mimic'?2:1;

// Branch the existing encounter roll without changing the next site or species.
export function rollElite(m,seed,mimicRoll,escalation=false) {
  if(m.tutorial) return [];
  let state=seed>>>0;
  function draw() {
    state=(state+0x9e3779b9)>>>0;
    let x=Math.imul(state^(state>>>16),0x21f0aaad);
    x=Math.imul(x^(x>>>15),0x735a2d97);
    return ((x^(x>>>15))>>>0)/4294967296;
  }
  const chance=(chances[m.zone]??0)*(escalation?1.5:1);
  if(m.id==='mimic'?(mimicRoll??draw())>=.1:draw()>=chance)return [];
  const first=names[Math.floor(draw()*names.length)];
  if(limit(m)===1 || draw()>=.25)return [first];
  return [first,names.filter(id=>id!==first)[Math.floor(draw()*(names.length-1))]];
}

// Called on a fresh creature before restoring remaining HP.
export function applyElite(m,raw) {
  if(m.tutorial || !Array.isArray(raw))return;
  const mods=[...new Set(raw.slice(0,2).filter(id=>names.includes(id)))].slice(0,limit(m));
  if(!mods.length)return;
  m.modifiers=mods;m.elite=true;
  m.maxHp=m.hp=Math.round(m.maxHp*(has(m,'giant')?2:1)*(has(m,'leader')?1.25:1));
}

export const eliteSize=m=>has(m,'giant')?1.5:1;
export const eliteSpeed=m=>(has(m,'raging')?1.3:1)*(has(m,'agile')?1.25:1);
export const eliteTempo=m=>has(m,'raging')?1.2:1;
export const elitePoise=m=>has(m,'armored')?1.5:1;

export function eliteIncoming(m,power) {
  if(!has(m,'armored'))return power;
  const total=(m.eliteRemainder||0)+65*power;
  m.eliteRemainder=total%100;
  return Math.floor(total/100);
}

export function eliteDamage(g,m) {
  if(!m)return 1;
  const rage=has(m,'ferocious')?1+.6*(1-m.hp/m.maxHp):1;
  const aura=g.slimes?.some(ally=>ally!==m && has(ally,'leader') && ally.hp>0 && !(ally.respawn>0) &&
    (ally.id!=='mimic' || ally.awake) && Math.hypot(m.x-ally.x,m.y-ally.y)<=8*CELL);
  return rage*(has(m,'giant')?1.3:1)*(aura?1.15:1);
}

// One short retreat from a visible sword preparation, not invulnerability.
export function eliteDodge(m,h,now) {
  if(!has(m,'agile') || m.stun>0 || m.freeze>0 || m.hurt>0)return false;
  if(now<m.dodgeUntil)return true;
  if(now<m.dodgeReady || h.action?.tool!==0 || h.action.t>=.12 ||
      Math.abs(m.x-h.x)>4*CELL || Math.abs(m.y-h.y)>2*CELL ||
      (m.x-h.x)*h.action.face<0)return false;
  m.dodgeUntil=now+.16;
  m.dodgeReady=now+2.4;
  return true;
}
