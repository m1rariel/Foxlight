import { activeAncient } from './ancient-items.js';
import { thirdSwingReach } from './common-talents.js';
import { activeWeapon } from './series.js';
import { bowTool, selectedBow } from './bow.js';
import { onDisplay } from './inventory.js';
import { attackPower } from './abilities.js';
import { spend } from './vitals.js';
import { combatRoll, gloveRate } from './mimic-loot.js';
import { CELL } from './grid.js';

export const chargeTime=.7;
export const canCancelSwing=a=>a?.tool===0 && !a.heavy && (a.t<.12 || a.t>=.26);
export const swordTime=.455;
export const reachBonus=weapon=>weapon?.kind==='spear' ? CELL : weapon?.kind==='dagger' ? -CELL/2 : 0;
// Only recovery changes. Contact, cancellation windows and charge use the base clock.
export const swingDuration=a=>(swordTime+(a.strong ? .18 : 0))*(a.interval??1);

// One roll per swing, independent of particles and world generation.
export function swing(g,heavy=false) {
  const h=g.h;
  h.bowSeries=0;
  const index=heavy?0:h.comboLeft>0?(h.combo||0)%3+1:1;
  h.combo=index;
  h.comboLeft=0;
  const critical=combatRoll(g)<.05;
  const scale=heavy?2.2:[1,1.1,1.5][index-1];
  const weapon=activeWeapon(h);
  const ancient=activeAncient(h);
  const dagger=weapon?.kind==='dagger';
  const strength=(1+(weapon?.tier??0)/10)*(dagger ? .8 : 1);
  return {tool:0,face:h.face,t:0,index,heavy,critical,
    damageType:!weapon || weapon.kind==='sword'?'slash':undefined,
    ...(ancient && {ancient}),
    reach:reachBonus(weapon)+thirdSwingReach(h,weapon,index),interval:dagger ? .8 : weapon?.kind==='spear' ? 1.25 : 1,
    ...(h.ambush && h.shadow>0 && {fromShadow:true}),
    power:attackPower(h)*scale*(critical?1.75:1)*strength,
    poise:(heavy?3:1)+(critical?1:0),strong:heavy || index===3};
}

export function startBite(g) {
  const h=g.h;
  if (h.fangTier!==5 || h.biteCooldown || h.guarding || h.action || h.dash || h.charge ||
      h.hurt>=.16 || h.stun || h.grab || h.hp<=0) return false;
  h.queue=0;
  h.biteCooldown=12;
  h.action={tool:0,face:h.face,t:0,index:1,fangMove:'bite',
    ...(h.ambush && h.shadow>0 && {fromShadow:true}),power:attackPower(h),poise:1};
  return true;
}

// HP and armour use integral units. Preserve the remainder per target.
export function swordDamage(m,power,h) {
  if(h?.fangBlade && m.hp<m.maxHp)power*=1.25;
  const total=Math.round(power*1000)+(m.swordRemainder||0);
  const damage=Math.round(total/1000);
  m.swordRemainder=total-damage*1000;
  return damage;
}

// A charged bow releases into the caller's world or arena projectile system.
export function chargeWeapon(g,held,dt) {
  const h=g.h;
  const bow=h.tool===bowTool ? selectedBow(g) : null;
  if(h.bowSeries && (bow!==h.seriesBow || h.bowSeries===3))h.bowSeries=0;
  if(h.charge && (h.chargeTool!==h.tool || h.chargeBow!==bow)){
    h.charge=0;
    h.chargeBlocked=!!held;
  }
  if ((held || h.charge) && (h.tool===bowTool ? !bow : onDisplay(g,'sword'))) {
    h.charge=0; h.chargeBlocked=false;
    return;
  }
  if(!held) {
    const ready=h.charge>=chargeTime;
    h.charge=0;h.chargeBlocked=false;
    if(ready && !h.action && !h.dash && !h.stun && !h.hurt && !h.guarding && h.stamina>=2) {
      h.queue=0;
      if(bow)return true;
      spend(h,'stamina',2);
      h.action=swing(g,true);
    }
    return;
  }
  if(h.action || h.dash || h.stun || h.hurt || h.stamina<2 || h.chargeBlocked) return;
  h.chargeTool=h.tool;
  h.chargeBow=bow;
  const next=(h.charge||0)+dt*gloveRate(h);
  h.charge=next>=chargeTime-1e-9?chargeTime:next;
  h.queue=0;
}
