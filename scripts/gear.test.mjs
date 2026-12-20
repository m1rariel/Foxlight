import test from 'node:test';
import assert from 'node:assert/strict';
import { gearSlots, gearItems, changeGear, restoreGear } from '../game/gear.js';

test('all sixteen functional slots have distinct ids and labels', () => {
  assert.equal(gearSlots.length, 16);
  assert.equal(new Set(gearSlots.map(slot => slot.id)).size, 16);
  assert.ok(gearSlots.every(slot => slot.label));
  for (const id of ['mainHand', 'offHand', 'ring1', 'ring2', 'pet', 'backpack']) {
    assert.ok(gearSlots.some(slot => slot.id === id));
  }
  assert.equal(gearItems.sword.effect, 'Удар мечом');
  assert.equal(gearItems.pickaxe.effect, 'Добыча камня');
  assert.equal(gearItems.axe.effect, 'Рубка деревьев');
});

test('tools can equip either hand, replace an item and move without duplication', () => {
  for (const itemId of ['sword', 'pickaxe', 'axe']) {
    const original = Object.freeze({ mainHand: itemId, offHand: 'pickaxe' === itemId ? 'axe' : 'pickaxe' });
    const next = changeGear(original, 'offHand', itemId);
    assert.notEqual(next, original);
    assert.deepEqual(next, { offHand: itemId });
    assert.equal(original.mainHand, itemId);
    assert.deepEqual(changeGear({}, 'mainHand', itemId), { mainHand: itemId });
  }
});

test('invalid and unchanged requests preserve the original reference and contents', () => {
  const gear = Object.freeze({ mainHand: 'sword', offHand: 'axe' });
  for (const [slot, item] of [
    ['mainHand', 'sword'], ['head', 'sword'], ['ring1', 'axe'],
    ['unknown', 'sword'], ['__proto__', 'sword'], ['mainHand', 'constructor'],
    ['mainHand', '__proto__'], ['mainHand', undefined], ['mainHand', {}],
    ['head', null], ['unknown', null],
  ]) assert.equal(changeGear(gear, slot, item), gear);
  assert.deepEqual(gear, { mainHand: 'sword', offHand: 'axe' });
});

test('removing equipment deletes only the selected slot', () => {
  const gear = Object.freeze({ mainHand: 'sword', offHand: 'axe' });
  const next = changeGear(gear, 'mainHand', null);
  assert.deepEqual(next, { offHand: 'axe' });
  assert.equal(Object.hasOwn(next, 'mainHand'), false);
  assert.equal(gear.mainHand, 'sword');
});

test('restoring saves validates slots, compatibility, own keys and duplicate items', () => {
  const raw = {
    offHand: 'sword', mainHand: 'sword', head: 'axe', ring1: 'unknown',
    unknown: 'pickaxe', amulet: 'constructor', pet: { item: 'axe' },
  };
  assert.deepEqual(restoreGear(raw), { mainHand: 'sword' });
  assert.deepEqual(restoreGear(Object.create({ mainHand: 'sword' })), {});
  assert.deepEqual(restoreGear({ mainHand: 'sword', offHand: 'axe' }), { mainHand: 'sword', offHand: 'axe' });
  for (const raw of [null, undefined, 'sword', 1, [], ['axe']]) {
    assert.deepEqual(restoreGear(raw), {});
  }
  const restored = restoreGear(raw);
  restored.mainHand = 'axe';
  assert.equal(raw.mainHand, 'sword');
});

test('gear survives JSON save roundtrip with no item duplication', () => {
  const gear = changeGear(changeGear({}, 'mainHand', 'sword'), 'offHand', 'axe');
  assert.deepEqual(restoreGear(JSON.parse(JSON.stringify(gear))), gear);
});
