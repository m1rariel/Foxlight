import { mealBonus, potionBonus } from './consumables.js';
import { series } from './series.js';

export const armorLimit = 45;

export function armorPoints(g) {
  let points = mealBonus(g.h,'defense') + potionBonus(g.h,'defense');
  for (const item of Object.values(g.gear ?? {})) points += series[item]?.defense ?? 0;
  return points;
}
