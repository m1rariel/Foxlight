import { hasTalent } from './talents.js';
import { fangBonus, savedFang, syncFang } from './fang.js';
import { mealBonus, potionBonus, saveEffects, tickEffects, soupDuration } from './consumables.js';
import { max, min } from './art.js';
import { gearItems, mimicItems } from './gear.js';
import { series, syncSeries } from './series.js';

export const heartHP = 20;
export const maxVitals = Object.freeze({ hp: 5 * heartHP, mana: 5, stamina: 5 });

export { soupDuration };
const jewels = Object.values(series).filter(j => j.stat && j.stat !== 'defense');
function jewelBonuses(gear) {
  const totals = {hp:0, mana:0, stamina:0, walk:0};
  // Count each recipe once, even if a save repeats it in several slots.
  for (const {item,slots,stat,value} of jewels) {
    if (slots.some(slot => gear?.[slot] === item)) totals[stat] += value;
  }
  return totals;
}

export const healthLimit = h => maxVitals.hp + mealBonus(h,'hp') + (h.heartRing ? 5 : 0) + (h.mimicHeart ? 20 : 0) + (fangBonus(h,'hp')?5:0) + (h.jewels?.hp ?? 0);
export const walkingRate=(h,grounded)=>grounded?(1+((h?.ribbon?5:0)+(h?.jewels?.walk??0)+mealBonus(h,'walk')+potionBonus(h,'walk'))/100)*(fangBonus(h,'walk')?1.05:1):1;
export const manaLimit = h => maxVitals.mana + mealBonus(h,'mana') + (h.beaconLens ? 5 : 0) + (h.jewels?.mana ?? 0);
export const staminaLimit = h => maxVitals.stamina + mealBonus(h,'stamina') + (h.trailRing ? 5 : 0) + (fangBonus(h,'stamina')?5:0) + (h.jewels?.stamina ?? 0);
export const vitalLimit = (h,key) => key==='hp'?healthLimit(h):key==='stamina'?staminaLimit(h):key==='mana'?manaLimit(h):maxVitals[key];

const bonusItems=['heartRing','trailRing','ribbon','beaconLens',...Object.keys(mimicItems)];
// Equipment changes capacity only. Re-equipping cannot refill a spent pool.
export function syncRingBonuses(g) {
  if(!g.h || !g.gear || !g.pack)return;
  const h=g.h;
  syncSeries(g);
  h.jewels=jewelBonuses(g.gear);
  syncFang(g);
  for(const item of bonusItems){
    const slot=gearItems[item].slots.find(id=>g.gear[id]===item);
    if(slot && !g.pack.cells.some(c=>c?.item===item && c.count>0))delete g.gear[slot];
    if(slot && g.gear[slot])h[item]=true;
    else delete h[item];
  }
  clampVitals(h);
}

export function clampVitals(h) {
  h.mana=min(h.mana,manaLimit(h));
  if(h.mana===manaLimit(h))h.manaRecovery=0;
  h.hp=min(h.hp,healthLimit(h));
  h.stamina=min(h.stamina,staminaLimit(h));
  if(h.stamina===staminaLimit(h))h.staminaRecovery=0;
}
const savedSoup = save => save.hpUnit === 'hp' && Number.isFinite(save.soupTime) &&
  save.soupTime > 0 && save.soupTime <= soupDuration ? save.soupTime : 0;

export function tickSoup(h, dt) {
  if (tickEffects(h,dt)) clampVitals(h);
}

// Both valley and generated worlds used to store HP in hearts.
export function savedHealth(save) {
  if (save?.fallen===true) return save.hpUnit==='hp' && save.hp===0 ? 0 : null;
  if (!Number.isFinite(save?.hp) || save.hp < 1) return null;
  const hp = save.hpUnit === undefined ? save.hp * heartHP : save.hpUnit === 'hp' ? save.hp : NaN;
  const mimicHeart=save.hpUnit==='hp' && gearItems.mimicHeart.slots.some(slot=>save.gear?.[slot]==='mimicHeart');
  const jewels=save.hpUnit==='hp' ? jewelBonuses(save.gear) : undefined;
  return hp <= healthLimit({jewels,fang:savedFang(save),soupTime:savedSoup(save),mimicHeart,heartRing:save.hpUnit==='hp' &&
    [save.gear?.ring1,save.gear?.ring2].includes('heartRing')}) ? hp : null;
}
export const dashCost = 1;
export const dashTime=.18;
export const dashProtected=h=>h.dash>dashTime-.12+1e-9;
const manaInterval = 5;

export function restoreVitals(hero) {
  Object.assign(hero, maxVitals, { hp: healthLimit(hero), stamina:staminaLimit(hero), mana:manaLimit(hero), manaRecovery: 0, staminaRecovery: 0 });
}

export function recoverMana(hero, dt) {
  if (hero.mana === manaLimit(hero)) return;
  hero.manaRecovery += dt;
  const restored = Math.floor((hero.manaRecovery + 1e-8) / manaInterval);
  hero.mana = min(manaLimit(hero), hero.mana + restored);
  hero.manaRecovery = hero.mana === manaLimit(hero) ? 0 : max(0, hero.manaRecovery - restored * manaInterval);
}

export function loadAbilityReserves(hero, save) {
  if (save.hpUnit==='hp') Object.assign(hero,saveEffects(save));
  for (const pool of ['mana', 'stamina']) {
    const stored = save[pool];
    if (Number.isInteger(stored)) hero[pool] = max(0, min(vitalLimit(hero,pool), stored));
  }
  const timer=save.staminaRecovery;
  hero.staminaRecovery=hero.stamina===staminaLimit(hero)?0:
    Number.isFinite(timer) && timer>=-.8 && timer<.7 ? timer : -.8;
  const elapsed = save.manaRecovery;
  hero.manaRecovery = hero.mana < manaLimit(hero) && Number.isFinite(elapsed) &&
    elapsed >= 0 && elapsed < manaInterval ? elapsed : 0;
}

export function spendDash(h) {
  if (!spend(h,'stamina',dashCost)) return false;
  if (hasTalent(h,'breath')) h.staminaRecovery=-.65;
  return true;
}

export function spend(hero, pool, cost) {
  if (hero[pool] < cost) return false;
  hero[pool] -= cost;
  if(pool==='stamina') hero.staminaRecovery=-.8;
  return true;
}

// Negative time is the post-spend delay. The first point takes another 0.7 s.
export function recoverStamina(h,dt) {
  if(h.stamina===staminaLimit(h) || h.guarding) return;
  h.staminaRecovery+=dt;
  while(h.staminaRecovery>=.7-1e-9 && h.stamina<staminaLimit(h)) {
    h.stamina++;
    h.staminaRecovery=max(0,h.staminaRecovery-.7);
  }
  if(h.stamina===staminaLimit(h)) h.staminaRecovery=0;
}

export function shielded(h,amount) {
  if(!h.barrier) return amount;
  const exact=amount/2+(h.barrierRemainder||0);
  h.barrierRemainder=exact-Math.floor(exact);
  return Math.floor(exact);
}
