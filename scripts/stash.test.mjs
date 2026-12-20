import test from 'node:test';
import assert from 'node:assert/strict';
import { stash } from '../game/chest-transfer.js';
import { CHEST_SIZE, nearbyChests } from '../game/chests.js';
import { bindQuick, stockCount } from '../game/inventory.js';
import { createGame, snapshot } from '../game/world.js';
import { CELL } from '../game/grid.js';

function game() {
  const g = createGame();
  bindQuick(g, 4, null);
  g.pack.quick.fill(null);
  g.pack.cells = g.pack.cells.map(cell => cell?.instanceId ? cell : null);
  return g;
}
function source(g, item, count, favorite = false) {
  const slot = g.pack.cells.indexOf(null);
  assert.notEqual(slot, -1);
  g.pack.cells[slot] = { item, count, ...(favorite ? { favorite:true } : {}) };
  return slot;
}
function chest(g, id, cells = [], distance = id) {
  const slots = Array(CHEST_SIZE).fill(null);
  cells.forEach((cell, i) => { slots[i] = cell; });
  const c = { id, x:g.h.x + distance * CELL, y:g.h.y, slots };
  g.chests.push(c);
  return c;
}
const count = (c, item) => c.slots.reduce((sum, cell) => sum + (cell?.item === item ? cell.count : 0), 0);
const totals = g => Object.fromEntries(['dirt','stone','wood','crop','spark','ore','rareOre','apple','workbench','chest']
  .map(item => [item, stockCount(g, item) + g.chests.reduce((sum, c) => sum + count(c, item), 0)]));
function reload(g, expected) {
  const saved = snapshot(g), loaded = createGame(saved);
  assert.deepEqual(totals(loaded), expected);
  assert.deepEqual(loaded.chests, g.chests);
  assert.deepEqual(loaded.pack.cells, g.pack.cells);
  assert.deepEqual(loaded.pack.quick, g.pack.quick);
  for (const cell of [...loaded.pack.cells, ...loaded.chests.flatMap(c => c.slots)])
    if (cell) assert.ok(cell.count > 0 && cell.count <= 999);
  return loaded;
}

for (const mode of [undefined, 'all']) test(`stash ${mode ?? 'default'} keeps unrestricted storage and fills all stacks before holes`, () => {
  const g = game();
  source(g, 'dirt', 999);
  const a = chest(g, 1), b = chest(g, 2, [{item:'dirt', count:998}]);
  const before = totals(g);
  assert.equal(stash(g, nearbyChests(g), mode), 999);
  assert.equal(b.slots[0].count, 999);
  assert.deepEqual(a.slots[0], {item:'dirt', count:998});
  assert.equal(g.dirt, 0);
  reload(g, before);
});

test('item mode uses exact matches before a closer empty chest and excludes unrelated occupied chests', () => {
  const g = game();
  source(g, 'ore', 20);
  const empty = chest(g, 1), unrelated = chest(g, 2, [{item:'rareOre', count:2}]);
  const matching = chest(g, 3, [{item:'ore', count:998}]);
  for (let i=1; i<CHEST_SIZE; i++) matching.slots[i] = {item:'stone', count:999};
  const untouched = structuredClone(unrelated), before = totals(g);
  assert.equal(stash(g, nearbyChests(g), 'item'), 20);
  assert.equal(matching.slots[0].count, 999);
  assert.deepEqual(empty.slots[0], {item:'ore', count:19});
  assert.deepEqual(unrelated, untouched);
  reload(g, before);
});

for (const [anchor, item] of [['ore','rareOre'], ['apple','crop'], ['stone','dirt'], ['dirt','wood'], ['workbench','chest']])
  test(`category mode groups ${anchor} with ${item} and leaves unrelated occupied storage intact`, () => {
    const g = game();
    source(g, item, 17);
    const unrelated = chest(g, 1, [{item:'spark', count:1}]);
    const matching = chest(g, 2, [{item:anchor, count:5}]);
    const untouched = structuredClone(unrelated), before = totals(g);
    assert.equal(stash(g, nearbyChests(g), 'category'), 17);
    assert.equal(count(matching, item), 17);
    assert.deepEqual(unrelated, untouched);
    reload(g, before);
  });

for (const mode of ['item','category']) test(`${mode} leaves unmatched items in the backpack when there is no wholly empty chest`, () => {
  const g = game();
  source(g, 'ore', 7);
  chest(g, 1, [{item:'apple', count:1}]);
  const before = totals(g), cells = structuredClone(g.pack.cells), chests = structuredClone(g.chests);
  assert.equal(stash(g, nearbyChests(g), mode), 0);
  assert.deepEqual(g.pack.cells, cells);
  assert.deepEqual(g.chests, chests);
  reload(g, before);
});

for (const mode of ['item','category']) test(`${mode} assigns an empty chest to its first item instead of mixing unrelated items`, () => {
  const g = game();
  source(g, 'ore', 11);
  source(g, 'apple', 13);
  const c = chest(g, 1), before = totals(g);
  assert.equal(stash(g, nearbyChests(g), mode), 11);
  assert.equal(count(c, 'ore'), 11);
  assert.equal(count(c, 'apple'), 0);
  assert.equal(g.fruit, 13);
  reload(g, before);
});

for (const mode of ['all','item','category']) test(`${mode} protects favorite and quick stacks and skips favorite chest destinations`, () => {
  const g = game();
  const favorite = source(g, 'dirt', 30, true), quick = source(g, 'dirt', 40);
  source(g, 'dirt', 5);
  // Even an inactive quick slot protects its referenced stack.
  g.pack.quick[9] = {slot:quick};
  const c = chest(g, 1, [{item:'dirt', count:998, favorite:true}, {item:'dirt', count:997}]);
  for (let i=2; i<CHEST_SIZE; i++) c.slots[i] = {item:'wood', count:999};
  const before = totals(g), quickBefore = structuredClone(g.pack.quick);
  assert.equal(stash(g, nearbyChests(g), mode), 2);
  assert.deepEqual(c.slots[0], {item:'dirt', count:998, favorite:true});
  assert.equal(c.slots[1].count, 999);
  assert.deepEqual(g.pack.cells[favorite], {item:'dirt', count:30, favorite:true});
  assert.deepEqual(g.pack.cells[quick], {item:'dirt', count:40});
  assert.equal(g.dirt, 73);
  assert.deepEqual(g.pack.quick, quickBefore);
  const loaded = reload(g, before);
  assert.equal(stash(loaded, nearbyChests(loaded), mode), 0);
});

test('category fills an existing item stack in every matching chest before allocating a hole', () => {
  const g = game();
  source(g, 'rareOre', 999);
  const a = chest(g, 1, [{item:'ore', count:1}]);
  const b = chest(g, 2, [{item:'rareOre', count:998}]);
  const before = totals(g);
  assert.equal(stash(g, nearbyChests(g), 'category'), 999);
  assert.equal(b.slots[0].count, 999);
  assert.deepEqual(a.slots[1], {item:'rareOre', count:998});
  assert.equal(g.rareOre, 0);
  reload(g, before);
});

for (const mode of ['all','item','category']) test(`${mode} respects the six-cell radius and conserves legacy counters after partial transfer and reload`, () => {
  const g = game();
  source(g, 'stone', 12);
  const edge = chest(g, 1, [{item:'stone', count:997}], 6);
  for (let i=1; i<CHEST_SIZE; i++) edge.slots[i] = {item:'ore', count:999};
  const far = chest(g, 2, [{item:'stone', count:1}], 6.01);
  const untouched = structuredClone(far), before = totals(g);
  assert.deepEqual(nearbyChests(g).map(c => c.id), [edge.id]);
  assert.equal(stash(g, nearbyChests(g), mode), 2);
  assert.equal(g.bag[1], 10);
  assert.equal(stockCount(g, 'stone'), 10);
  assert.deepEqual(far, untouched);
  const loaded = reload(g, before);
  assert.equal(loaded.bag[1], 10);
  assert.deepEqual(loaded.chests[1], untouched);
});
