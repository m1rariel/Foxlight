import { mealBonus, potionBonus } from './consumables.js';
import { series } from './series.js';
import { regalia, regaliaDefense } from './regalia.js';

export const armorLimit = 45;

export function armorPoints(g) {
  let points = mealBonus(g.h,'defense') + potionBonus(g.h,'defense') + (g.h?.jewels?.ward??0);
  for (const [slot,item] of Object.entries(g.gear ?? {})) {
    const armor=regalia[item];
    points += armor?.kind===slot ? regaliaDefense(g,armor) : series[item]?.defense ?? 0;
  }
  return points;
}
