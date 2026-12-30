// #243 compares the same five biomes across the v7 duels and v8 source probes.
// Keep live encounter weights, without mixing in biomes added after the survey.
import assert from 'node:assert/strict';
import { rates } from '../game/encounter-rates.js';

const zones=['valley','jungle','mushroom','desert','frost'];
export const sampleRates=Object.fromEntries(zones.map(zone=>{
  assert.equal(Object.keys(rates[zone].weights).length,6,zone);
  return [zone,rates[zone]];
}));
