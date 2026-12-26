import { attackPower } from './abilities.js';
import { spend } from './vitals.js';

// Use the saved combat stream, independent of animation particles and terrain.
function combatRoll(g) {
  g.combatSeed=(Math.imul(g.combatSeed,1664525)+1013904223)>>>0;
  return g.combatSeed/4294967296;
}

export const chargeTime=.7;
export const canCancelSwing=a=>a?.tool===0 && !a.heavy && (a.t<.12 || a.t>=.26);

// One roll per swing, independent of particles and world generation.
export function swing(g,heavy=false) {
  const h=g.h;
  const index=heavy?0:h.comboLeft>0?(h.combo||0)%3+1:1;
  h.combo=index;
  h.comboLeft=0;
  const critical=combatRoll(g)<.05;
  const scale=heavy?2.2:[1,1.1,1.5][index-1];
  return {tool:0,face:h.face,t:0,index,heavy,critical,
    power:attackPower(h)*scale*(critical?1.75:1),
    poise:(heavy?3:1)+(critical?1:0),strong:heavy || index===3};
}

// HP use integral units. Preserve the remainder per target.
export function swordDamage(m,power) {
  const total=Math.round(power*1000)+(m.swordRemainder||0);
  const damage=Math.round(total/1000);
  m.swordRemainder=total-damage*1000;
  return damage;
}

export function chargeWeapon(g,held,dt) {
  const h=g.h;
  if(!held) {
    const ready=h.charge>=chargeTime;
    h.charge=0;
    h.chargeBlocked=false;
    if(ready && !h.action && !h.dash && !h.stun && !h.hurt && spend(h,'stamina',2))
      h.action=swing(g,true);
    return;
  }
  if(h.action || h.dash || h.stun || h.hurt || h.stamina<2 || h.chargeBlocked) return;
  const next=(h.charge||0)+dt;
  h.charge=next>=chargeTime-1e-9?chargeTime:next;
}
