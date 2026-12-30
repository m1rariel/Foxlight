import test from 'node:test';
import assert from 'node:assert/strict';
import { expand, MAX_STACK } from '../game/backpack.js';
import { restoreInventory, syncInventory, saveInventory, inventoryView, quickItem, toolFor, itemName, moveItem, bindQuick } from '../game/inventory.js';

const game = n => ({ bag: [n, n, n, n], dirt: n, ore: n, rareOre: n, fruit: n });
const ref = (g,id) => ({slot:g.pack.cells.findIndex(cell=>cell?.item===id)});
const stock = g => JSON.stringify([g.bag, g.dirt, g.ore, g.rareOre, g.fruit]);

for (const n of [0, 99, 100, 999]) {
  test(`cells preserve legacy totals at ${n}`, () => {
    const g = game(n), before = stock(g);
    restoreInventory(g);
    const view = inventoryView(g);
    assert.equal(g.pack.cells.length, 30);
    assert.equal(view.cells.filter(c=>c && !c.instanceId).length, n ? 8 : 0);
    assert.ok(view.cells.filter(c=>c && !c.instanceId).every(cell => cell.count === n));
    assert.ok(g.pack.cells.filter(c=>c && !c.instanceId).every(cell => cell.count === n));
    assert.equal(g.pack.cells.filter(c=>c?.instanceId).length, 4);
    assert.equal(MAX_STACK, 999);
    const saved = JSON.parse(JSON.stringify(saveInventory(g)));
    assert.equal(JSON.stringify(saved).includes('count'), true);
    const loaded = game(n);
    restoreInventory(loaded, saved);
    assert.deepEqual(inventoryView(loaded), view);
    assert.equal(stock(g), before);
    assert.equal(stock(loaded), before);
  });
}

test('default tools and tenth slot follow moves without changing stock', () => {
  const g = game(999);
  restoreInventory(g);
  assert.deepEqual(Array.from({ length: 5 }, (_, i) => quickItem(g, i)), ['sword', 'pickaxe', 'axe', 'seeds', 'apple']);
  const before = stock(g);
  const from = ref(g, 'apple'), to = { slot: 14 };
  assert.equal(bindQuick(g, 9, from), true);
  assert.equal(moveItem(g, from, to), true);
  assert.equal(g.pack.cells[from.slot], null);
  assert.equal(quickItem(g, 9), 'apple');
  assert.deepEqual(g.pack.quick[9], to);
  assert.equal(moveItem(g, to, to), false);
  assert.equal(moveItem(g, to, ref(g,'axe')), false);
  assert.equal(moveItem(g, to, ref(g, 'stone')), false);
  assert.equal(stock(g), before);
  const loaded = game(999);
  restoreInventory(loaded, JSON.parse(JSON.stringify(saveInventory(g))));
  assert.deepEqual(loaded.pack.quick[9], to);
  assert.equal(quickItem(loaded, 9), 'apple');
});

test('removing a marker clears its links before another material fills its slot', () => {
  const g = game(0);
  g.dirt = 1;
  restoreInventory(g);
  assert.equal(bindQuick(g, 9, ref(g, 'dirt')), true);
  g.dirt = 0;
  g.bag[1] = 100;
  // Reads reflect stock changes without rebuilding the pack each frame.
  const pack = g.pack;
  assert.equal(quickItem(g, 9), null);
  assert.equal(g.pack, pack);
  syncInventory(g);
  assert.equal(quickItem(g, 9), null);
  assert.equal(ref(g, 'dirt').slot, -1);
  assert.equal(g.pack.cells[0].item, 'stone');
});

test('tools, apples and building materials may be bound; null clears', () => {
  const g = game(1);
  restoreInventory(g);
  for (const id of ['sword', 'pickaxe', 'axe', 'seeds', 'apple', 'dirt', 'stone', 'wood']) {
    assert.equal(bindQuick(g, 9, ref(g, id)), true);
    assert.equal(quickItem(g, 9), id);
    assert.equal(typeof itemName(id), 'string');
  }
  for (const id of ['crop', 'spark', 'ore', 'rareOre']) {
    assert.equal(bindQuick(g, 9, ref(g, id)), false);
    assert.equal(toolFor(id), null);
  }
  assert.equal(toolFor('dirt'), 8);
  assert.equal(toolFor('stone'), 8);
  assert.equal(toolFor('constructor'), null);
  for (const index of [-1, 10, 0.1, NaN]) assert.equal(bindQuick(g, index, null), false);
  assert.equal(bindQuick(g, 9, { slot: 10000 }), false);
  assert.equal(bindQuick(g, 9, null), true);
  assert.equal(quickItem(g, 9), null);
});

test('restore validates duplicate, misplaced, absent and unknown markers and ignores counts', () => {
  const g = game(100);
  restoreInventory(g);
  const saved = {version:1,materials:Array(15).fill(null),equipment:Array(15).fill(null),quick:[]};
  saved.materials[0] = { item: 'stone', count: 999999 };
  saved.materials[1] = 'stone';
  saved.materials[2] = 'sword';
  saved.materials[3] = 'unknown';
  saved.quick[9] = { section: 'materials', slot: 1 };
  saved.quick[8] = { section: 'materials', slot: 0 };
  saved.equipment[0] = 'apple';
  restoreInventory(g, saved);
  assert.equal(g.pack.cells.filter(cell => cell?.item === 'stone').length, 1);
  assert.equal(g.pack.cells[0].count, 100);
  assert.equal(quickItem(g, 9), null);
  assert.equal(quickItem(g, 8), 'stone');
  assert.equal(g.pack.cells.filter(c=>c?.instanceId).length, 4);
  assert.equal(inventoryView(g).cells[0].count, 100);
  assert.equal(stock(g), stock(game(100)));
});

test('only explicit valid expanded layout restores expansion; junk length does not expand', () => {
  const g = game(999);
  restoreInventory(g);
  g.pack = expand(g.pack);
  assert.equal(moveItem(g, ref(g, 'stone'), { slot: 29 }), true);
  assert.equal(bindQuick(g, 9, { slot: 29 }), true);
  const saved = saveInventory(g);
  restoreInventory(g, JSON.parse(JSON.stringify(saved)));
  assert.equal(g.pack.cells.length, 60);
  assert.equal(quickItem(g, 9), 'stone');
  const junk = { version: 1, materials: new Array(999).fill('unknown'), equipment: new Array(999).fill(null), quick: saved.quick };
  restoreInventory(g, junk);
  assert.equal(g.pack.cells.length, 30);
  junk.capacity = 60;
  restoreInventory(g, junk);
  assert.equal(g.pack.cells.length, 30);
});

test('legacy defaults can gain apples later without overriding an explicit choice', () => {
  const g = game(0);
  restoreInventory(g);
  assert.equal(quickItem(g, 4), null);
  g.fruit = 1;
  syncInventory(g);
  assert.equal(quickItem(g, 4), 'apple');
  const other = game(0);
  restoreInventory(other);
  bindQuick(other, 4, ref(other, 'axe'));
  other.fruit = 1;
  syncInventory(other);
  assert.equal(quickItem(other, 4), 'axe');
  const clear = game(0);
  restoreInventory(clear);
  bindQuick(clear, 4, null);
  clear.fruit = 1;
  syncInventory(clear);
  assert.equal(quickItem(clear, 4), null);
});

test('default apple preference survives depletion and saves but manual changes persist', () => {
  const g = game(1);
  restoreInventory(g);
  g.fruit = 0;
  syncInventory(g);
  const saved = JSON.parse(JSON.stringify(saveInventory(g)));
  assert.equal(saved.appleDefault, true);
  restoreInventory(g, saved);
  g.fruit = 1;
  syncInventory(g);
  assert.equal(quickItem(g, 4), 'apple');
  bindQuick(g, 4, ref(g, 'axe'));
  g.fruit = 0;
  syncInventory(g);
  restoreInventory(g, JSON.parse(JSON.stringify(saveInventory(g))));
  g.fruit = 1;
  syncInventory(g);
  assert.equal(quickItem(g, 4), 'axe');
  bindQuick(g, 4, null);
  g.fruit = 0;
  syncInventory(g);
  restoreInventory(g, JSON.parse(JSON.stringify(saveInventory(g))));
  g.fruit = 1;
  syncInventory(g);
  assert.equal(quickItem(g, 4), null);
});

test('view and save reflect current counters without changing pack or its links', () => {
  const g = game(1);
  restoreInventory(g);
  const pack = g.pack;
  g.fruit = 0;
  g.bag[1] = 999;
  const previous = JSON.stringify(pack);
  const view = inventoryView(g), saved = saveInventory(g);
  assert.equal(view.cells.find(cell => cell?.item === 'stone').count, 999);
  assert.equal(view.cells.some(cell => cell?.item === 'apple'), false);
  assert.equal(saved.quick[4], null);
  assert.equal(g.pack, pack);
  assert.equal(JSON.stringify(g.pack), previous);
});
