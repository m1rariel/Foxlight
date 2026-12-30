import assert from 'node:assert/strict';
import { bindQuick, heldMaterial } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';

export function hold(g,item,slot=g.pack.cells.findIndex(c=>c?.item===item)) {
  assert.ok(bindQuick(g,9,{slot}),item);
  assert.ok(selectSlot(g,{},9));
  assert.equal(heldMaterial(g),item);
}

export function takeFromPack({key,button,load},item) {
  const slot=load().pack.cells.findIndex(c=>c?.item===item);
  assert.ok(slot>=0,item);
  key('KeyB');
  button('cell:'+slot);
  button('slot9');
  key('KeyB');
  key('Digit0');
}
