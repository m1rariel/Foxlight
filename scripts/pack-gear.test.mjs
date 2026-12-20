import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { editPack } from '../game/pack-controls.js';
import { quickItem } from '../game/inventory.js';

const slotOf = (g, item) => g.pack.cells.findIndex(cell => cell?.item === item);
const identities = g => g.pack.cells.filter(cell => cell?.instanceId).map(cell => cell.instanceId).sort();
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));

for (const version of [1, 2]) {
  const fresh = () => createGame(undefined, 'fox', version === 1 ? undefined :
    {seed:147,size:'small',generatorVersion:6});

  test('Pack cells equip both hands immediately and incompatible selections preserve equipment v' + version, () => {
    const g = fresh(), app = {mode:'pack'};
    const before = structuredClone(g.pack);
    for (const [item, hand, tool] of [['pickaxe','mainHand',1], ['axe','offHand',2]]) {
      editPack(g, app, 'cell:' + slotOf(g, item));
      assert.equal(editPack(g, app, 'wear:' + hand), true);
      assert.equal(g.gear[hand], item);
      assert.equal(g.h.tool, tool);
      assert.equal(app.packSelection, null);
    }
    const gear = structuredClone(g.gear);
    const active = g.h.tool;
    for (const hand of ['mainHand','offHand']) {
      editPack(g, app, 'cell:' + slotOf(g, 'apple'));
      assert.equal(editPack(g, app, 'wear:' + hand), false);
      assert.deepEqual(g.gear, gear);
      assert.equal(g.h.tool, active);
      // Cancel the rejected selection through its actual source cell.
      editPack(g, app, 'cell:' + slotOf(g, 'apple'));
    }
    assert.deepEqual(g.pack, before);
    editPack(g, app, 'wear:mainHand', true);
    assert.equal(g.h.tool, 1);
    assert.equal(quickItem(g, g.quickSlot), 'pickaxe');
  });

  test('Equipped starter instances survive cell moves, sorting, shortcuts and save v' + version, () => {
    const g = fresh(), app = {mode:'pack'};
    const originalIds = identities(g);
    assert.deepEqual(originalIds, ['starter:axe','starter:pickaxe','starter:seeds','starter:sword']);
    const sword = slotOf(g, 'sword');
    editPack(g, app, 'cell:' + sword);
    assert.equal(editPack(g, app, 'wear:mainHand'), true);
    editPack(g, app, 'cell:' + sword);
    assert.equal(editPack(g, app, 'slot9'), true);
    assert.equal(quickItem(g, 9), 'sword');
    const empty = g.pack.cells.findIndex(cell => cell === null);
    editPack(g, app, 'cell:' + sword);
    assert.equal(editPack(g, app, 'cell:' + empty), true);
    assert.equal(g.pack.cells[sword], null);
    assert.equal(g.pack.cells[empty].instanceId, 'starter:sword');
    assert.equal(g.pack.quick[9].slot, empty);
    assert.equal(g.gear.mainHand, 'sword');
    assert.equal(editPack(g, app, 'sort'), true);
    assert.equal(quickItem(g, 9), 'sword');
    assert.equal(g.pack.cells[g.pack.quick[9].slot].instanceId, 'starter:sword');
    assert.deepEqual(identities(g), originalIds);
    assert.equal(new Set(identities(g)).size, originalIds.length);
    const loaded = reload(g);
    assert.deepEqual(loaded.pack, g.pack);
    assert.deepEqual(loaded.gear, g.gear);
    assert.deepEqual(identities(loaded), originalIds);
    assert.equal(quickItem(loaded, 9), 'sword');
    assert.equal(loaded.h.tool, g.h.tool);
  });
}
