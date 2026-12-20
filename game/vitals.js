import { max, min } from './art.js';

export const maxVitals = Object.freeze({ hp: 5, mana: 5, stamina: 5 });
export const dashCost = 1;
const manaInterval = 5;

export function restoreVitals(hero) {
  Object.assign(hero, maxVitals, { manaRecovery: 0 });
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
  const elapsed = save.manaRecovery;
  hero.manaRecovery = hero.mana < maxVitals.mana && Number.isFinite(elapsed) &&
    elapsed >= 0 && elapsed < manaInterval ? elapsed : 0;
}

export function spend(hero, pool, cost) {
  if (hero[pool] < cost) return false;
  hero[pool] -= cost;
  return true;
}
