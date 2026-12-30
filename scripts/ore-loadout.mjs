import assert from 'node:assert/strict';
import { addStock } from '../game/inventory.js';
import { usePick } from './pickaxe-route.mjs';

// A local mining fixture starts with the minimum tool, never with ore.
// The acquisition path itself is covered in pickaxe-chain and the walked routes.
export function equipForVein(g,id) {
  const item={
    copperOre:'pickaxe',tinOre:'gearR059',ironOre:'gearR063',
    silverOre:'gearR067',goldOre:'gearR067',cobaltOre:'gearR067',titaniumOre:'gearR071',
  }[id];
  assert.ok(item,id);
  if (item!=='pickaxe') assert.equal(addStock(g,item,1),1);
  usePick(g,item);
}
