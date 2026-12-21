import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, promptFor } from '../game/world.js';
import { editPack } from '../game/pack-controls.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const idle = (g, frames) => {
  for (let i = 0; i < frames; i++) tick(g, STEP);
};
function walk(g, direction, frames) {
  for (let i = 0; i < frames; i++) tick(g, STEP, {[direction]:true});
  idle(g, 20);
  assert.equal(g.h.grounded, true);
}
function harvest(g) {
  const tree = g.nodes.find(n => n.kind === 'tree' && n.x === -67);
  const before = g.bag[2];
  // Advance the actual world clock; neither stocks nor respawn timers are edited.
  for (let i = 0; tree.respawn > 0 && i < 54 / STEP; i++) tick(g, STEP);
  assert.equal(tree.respawn, 0);
  assert.equal(promptFor(g, 2)?.x, tree.x);
  g.h.tool = 2;
  for (let swing = 0; swing < 3; swing++) {
    tick(g, STEP, {press:true, attack:true});
    idle(g, 90);
  }
  assert.equal(g.bag[2], before + 1);
  assert.ok(tree.respawn > 0);
  assert.equal(g.h.hp, 100, 'The gathering route stays safe without healing or enemy edits');
}
function refused(g, app, id) {
  const before = JSON.stringify(snapshot(g));
  assert.equal(editPack(g, app, id), false, id);
  assert.equal(JSON.stringify(snapshot(g)), before, id + ' must not consume or create anything');
}

test('R001–R002: ten naturally harvested logs become a placed workbench and usable persistent chest', () => {
  // Only the starting position changes; inventory, nodes and enemies are the real valley defaults.
  let g = createGame({...snapshot(createGame()), x:-67, y:192});
  let app = {};
  assert.equal(g.bag[2], 0);
  assert.equal(g.chestKits, 0);
  assert.equal(g.workbenchKits, 0);
  editPack(g, app, 'chests');
  editPack(g, app, 'chestCraft');

  for (let i = 0; i < 3; i++) harvest(g);
  refused(g, app, 'makeWorkbench'); // One log short of R001.
  for (let i = 3; i < 9; i++) harvest(g);
  walk(g, 'right', 22); // Cross the small step onto the clear y=208 platform.
  assert.ok(g.h.x > -45 && g.h.x < -25);
  assert.equal(g.h.y, 208);
  assert.equal(editPack(g, app, 'makeWorkbench'), true);
  assert.equal(g.bag[2], 5);
  assert.equal(g.workbenchKits, 1);
  g = reload(g);
  assert.equal(g.workbenchKits, 1);
  assert.equal(editPack(g, app, 'placeWorkbench'), true);
  assert.equal(g.workbenchKits, 0);
  assert.equal(g.workbenches.length, 1);
  const bench = structuredClone(g.workbenches[0]);
  g = reload(g);
  assert.deepEqual(g.workbenches, [bench]);
  editPack(g, app, 'recipe:R002');
  refused(g, app, 'makeChest'); // One log short of R002 beside the actual station.
  walk(g, 'left', 22); // Return to the same tree; a different tree is nearer the bench.
  harvest(g);
  walk(g, 'right', 22);
  assert.equal(g.bag[2], 6); // Ten harvested in total, four already spent.

  walk(g, 'right', 150);
  assert.ok(Math.abs(g.h.x - bench.x) > 120);
  refused(g, app, 'makeChest'); // All six logs are present, but the station is distant.
  walk(g, 'left', 150);
  assert.ok(Math.abs(g.h.x - bench.x) < 40);
  assert.equal(editPack(g, app, 'makeChest'), true);
  assert.equal(g.bag[2], 0);
  assert.equal(g.chestKits, 1);
  g = reload(g);
  assert.equal(g.chestKits, 1);
  // Loading restores the default facing; turn through the actual movement controls.
  walk(g, 'left', 1);
  assert.equal(g.h.face, -1);
  assert.equal(editPack(g, app, 'placeChest'), true);
  assert.equal(g.chestKits, 0);
  assert.equal(g.chests.length, 1);
  assert.deepEqual(g.workbenches, [bench]);

  editPack(g, app, 'chestCraft');
  assert.equal(g.fruit, 2);
  assert.equal(editPack(g, app, 'deposit:apple:'+g.pack.cells.findIndex(c=>c?.item==='apple'),false,{shiftKey:true}), true);
  assert.equal(g.fruit, 0);
  const chest = structuredClone(g.chests[0]);
  assert.deepEqual(chest.slots[0], {item:'apple', count:2});
  g = reload(g);
  assert.equal(g.bag[2], 0);
  assert.equal(g.workbenchKits, 0);
  assert.equal(g.chestKits, 0);
  assert.deepEqual(g.workbenches, [bench]);
  assert.deepEqual(g.chests, [chest]);
  app = {};
  editPack(g, app, 'chests');
  editPack(g, app, 'take:0', true);
  assert.equal(editPack(g, app, 'deposit::'+g.pack.cells.indexOf(null)), true);
  assert.equal(g.fruit, 1);
  assert.deepEqual(g.chests[0].slots[0], {item:'apple', count:1});
  assert.equal(chest.slots[0].count, 2, 'The loaded chest does not alias the saved data');
});
