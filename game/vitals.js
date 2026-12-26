import { gearItems, mimicItems } from './gear.js';
import { max, min } from './art.js';

export const heartHP = 20;
export const maxVitals = Object.freeze({ hp: 5 * heartHP, mana: 5, stamina: 5 });

export const healthLimit=h=>maxVitals.hp+(h.mimicHeart?20:0);
const bonusItems=Object.keys(mimicItems);
// Equipment changes capacity only. Re-equipping cannot refill a spent pool.
export function syncMimicGear(g) {
  if(!g.h || !g.gear || !g.pack)return;
  const h=g.h;
  for(const item of bonusItems){
    const slot=gearItems[item].slots.find(id=>g.gear[id]===item);
    if(slot && !g.pack.cells.some(c=>c?.item===item && c.count>0))delete g.gear[slot];
    if(slot && g.gear[slot])h[item]=true;
    else delete h[item];
  }
  h.hp=min(h.hp,healthLimit(h));
}

// Both valley and generated worlds used to store HP in hearts.
export function savedHealth(save) {
  if (!Number.isFinite(save?.hp) || save.hp < 1) return null;
  const hp = save.hpUnit === undefined ? save.hp * heartHP : save.hpUnit === 'hp' ? save.hp : NaN;
  const mimicHeart=save.hpUnit==='hp' && gearItems.mimicHeart.slots.some(slot=>save.gear?.[slot]==='mimicHeart');
  return hp <= healthLimit({mimicHeart}) ? hp : null;
}
export const dashCost = 1;
export const dashTime=.18;
export const dashProtected=h=>h.dash>dashTime-.12+1e-9;
const manaInterval = 5;

export function restoreVitals(hero) {
  Object.assign(hero, maxVitals, { hp:healthLimit(hero), manaRecovery: 0, staminaRecovery: 0 });
}

export function recoverMana(hero, dt) {
  if (hero.mana === maxVitals.mana) return;
  hero.manaRecovery += dt;
  const restored = Math.floor((hero.manaRecovery + 1e-8) / manaInterval);
  hero.mana = min(maxVitals.mana, hero.mana + restored);
  hero.manaRecovery = hero.mana === maxVitals.mana ? 0 : max(0, hero.manaRecovery - restored * manaInterval);
}

export function loadAbilityReserves(hero, save) {
  for (const pool of ['mana', 'stamina']) {
    const stored = save[pool];
    if (Number.isInteger(stored)) hero[pool] = max(0, min(maxVitals[pool], stored));
  }
  const timer=save.staminaRecovery;
  hero.staminaRecovery=hero.stamina===maxVitals.stamina?0:
    Number.isFinite(timer) && timer>=-.8 && timer<.7 ? timer : -.8;
  const elapsed = save.manaRecovery;
  hero.manaRecovery = hero.mana < maxVitals.mana && Number.isFinite(elapsed) &&
    elapsed >= 0 && elapsed < manaInterval ? elapsed : 0;
}

export function spend(hero, pool, cost) {
  if (hero[pool] < cost) return false;
  hero[pool] -= cost;
  if(pool==='stamina') hero.staminaRecovery=-.8;
  return true;
}

// Negative time is the post-spend delay. The first point takes another 0.7 s.
export function recoverStamina(h,dt) {
  if(h.stamina===maxVitals.stamina || h.guarding) return;
  h.staminaRecovery+=dt;
  while(h.staminaRecovery>=.7-1e-9 && h.stamina<maxVitals.stamina) {
    h.stamina++;
    h.staminaRecovery=max(0,h.staminaRecovery-.7);
  }
  if(h.stamina===maxVitals.stamina) h.staminaRecovery=0;
}
