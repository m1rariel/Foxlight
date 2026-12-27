import { series } from './series.js';

export const armorLimit = 45;

export function armorPoints(g) {
  let points = 0;
  for (const item of Object.values(g.gear ?? {})) points += series[item]?.defense ?? 0;
  return points;
}
