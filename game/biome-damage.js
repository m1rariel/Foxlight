import {rates} from './encounter-rates.js';
import {heartHP} from './vitals.js';

// Use the species' native biome even when it crosses a boundary.
const power={valley:12,jungle:14,mushroom:16,desert:20,frost:25};
const bySpecies=new Map(Object.entries(rates).flatMap(([zone,row])=>
  Object.keys(row.weights).map(id=>[id,power[zone]])));

export function ordinaryPower(id) {
  return bySpecies.get(id)??heartHP;
}

// Shots can outlive their source. Boulder multipliers are applied by the caller.
const byShot={bubble:power.jungle,mud:power.jungle,feather:power.frost,rock:power.frost,
  venom:power.desert,venomArc:power.desert,ball:power.desert,shard:power.desert,skyOrb:heartHP*2,skyGust:heartHP};
export function shotPower(kind) {
  return Object.hasOwn(byShot,kind)?byShot[kind]:heartHP;
}
