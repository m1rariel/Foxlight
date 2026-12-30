import { equipmentEnhancements, savedEnhancements, syncAncientEquipment } from './gear-equipped.js';
import { hasTalent } from './talents.js';
import { mealBonus, potionBonus, saveEffects, tickEffects, soupDuration } from './consumables.js';
import { fangBonus, savedFang, syncFang } from './fang.js';
import { max, min } from './art.js';
import { gearItems, mimicItems, restoreGear } from './gear.js';
import { activeTreasurePairs, treasurePairs } from './treasure-table.js';
import { regalia } from './regalia.js';
import { series, syncSeries } from './series.js';

export const heartHP = 20;
export const maxVitals = Object.freeze({ hp: 5 * heartHP, mana: 5, stamina: 5 });

export { soupDuration };
function jewelBonuses(gear) {
  const totals = {hp:0, mana:0, stamina:0, walk:0};
  // savedHealth also calls this before the raw slots have been validated.
  const slots=restoreGear(gear);
  function apply(bonuses) {
    if(bonuses)for(const [stat,n] of Object.entries(bonuses))totals[stat]=(totals[stat]??0)+n;
  }
  for (const item of Object.values(slots)) {
    const piece = series[item];
    if (piece?.stat && piece.stat !== 'defense') totals[piece.stat] += piece.value;
    apply(gearItems[item]?.bonuses ?? regalia[item]?.trait?.bonuses);
  }
  for(const zone of activeTreasurePairs(slots))apply(treasurePairs[zone]);
  return totals;
}

export const healthLimit = h => maxVitals.hp + mealBonus(h,'hp') + (h.heartRing ? 5 : 0) + (h.mimicHeart ? 20 : 0) + (fangBonus(h,'hp')?5:0) + (h.jewels?.hp ?? 0) + (h.gearEnhancements?.hp ?? 0);
export function walkingRate(h, grounded) {
  if (!grounded) return 1;
  const j = h?.jewels;
  let bonus = (h?.ribbon ? 5 : 0) + (j?.walk ?? 0) + mealBonus(h,'walk') + potionBonus(h,'walk');
  if (j?.wounded && h.hp <= healthLimit(h) / 2) bonus += j.wounded;
  if (j?.unhurt && h.hp === healthLimit(h)) bonus += j.unhurt;
  if (j?.winded && h.stamina === 0) bonus += j.winded;
  if (j?.drained && h.mana === 0) bonus += j.drained;
  return (1 + bonus / 100) * (fangBonus(h,'walk') ? 1.05 : 1);
}
export const manaLimit = h => maxVitals.mana + mealBonus(h,'mana') + (h.beaconLens ? 5 : 0) + (h.jewels?.mana ?? 0) + (h.gearEnhancements?.mana ?? 0);
export const staminaLimit = h => maxVitals.stamina + mealBonus(h,'stamina') + (h.trailRing ? 5 : 0) + (fangBonus(h,'stamina')?5:0) + (h.jewels?.stamina ?? 0) + (h.gearEnhancements?.stamina ?? 0);
export const vitalLimit = (h,key) => key==='hp'?healthLimit(h):key==='stamina'?staminaLimit(h):key==='mana'?manaLimit(h):maxVitals[key];

const bonusItems=['heartRing','trailRing','ribbon','beaconLens',...Object.keys(mimicItems)];
// Equipment changes capacity only. Re-equipping cannot refill a spent pool.
export function syncRingBonuses(g) {
  if(!g.h || !g.gear || !g.pack)return;
  const h=g.h;
  const ancient=syncAncientEquipment(g);
  syncSeries(g);
  for (const [slot,item] of Object.entries(g.gear)) {
    if (gearItems[item]?.bonuses && !g.pack.cells.some(c=>c?.item===item && c.count>0)) delete g.gear[slot];
  }
  h.jewels=jewelBonuses(g.gear);
  syncFang(g);
  h.gearEnhancements=equipmentEnhancements(h.fang,ancient);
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

export function tickSoup(h, dt) {
  if (tickEffects(h,dt)) clampVitals(h);
}

// Both valley and generated worlds used to store HP in hearts.
export function savedHealth(save) {
  if (save?.fallen===true) return save.hpUnit==='hp' && save.hp===0 ? 0 : null;
  // Only legacy hearts have a one-heart minimum. A living hero can retain
  // a fraction of a hit point after damage, and a reload must not heal it.
  if (!Number.isFinite(save?.hp) || save.hp <= 0 || (save.hpUnit === undefined && save.hp < 1)) return null;
  const hp = save.hpUnit === undefined ? save.hp * heartHP : save.hpUnit === 'hp' ? save.hp : NaN;
  const mimicHeart=save.hpUnit==='hp' && gearItems.mimicHeart.slots.some(slot=>save.gear?.[slot]==='mimicHeart');
  const jewels=save.hpUnit==='hp' ? jewelBonuses(save.gear) : undefined;
  const active=save.hpUnit==='hp' ? saveEffects(save) : {};
  return hp <= healthLimit({...active,jewels,gearEnhancements:save.hpUnit==='hp'?savedEnhancements(save):null,fang:savedFang(save),mimicHeart,heartRing:save.hpUnit==='hp' &&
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
