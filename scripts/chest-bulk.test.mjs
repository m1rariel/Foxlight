import test from 'node:test';
import assert from 'node:assert/strict';
import { chestBulk } from '../game/chest-bulk.js';
import { createBackpack, expand, MAX_STACK } from '../game/backpack.js';
import { CHEST_SIZE } from '../game/chests.js';
import { materials } from '../game/inventory.js';

const setup = () => ({ g: { pack: createBackpack() }, chest: { slots: Array(CHEST_SIZE).fill(null) } });
const totals = (g, chest) => Object.fromEntries(materials.map(item => [item,
  [...g.pack.cells, ...chest.slots].reduce((sum, cell) => sum + (cell?.item === item ? cell.count : 0), 0)]));

for (const id of ['lootAll', 'depositAll']) test(`${id} fills partial stacks before holes and preserves overflow`, () => {
  const { g, chest } = setup();
  const source = id === 'lootAll' ? chest.slots : g.pack.cells;
  const target = id === 'lootAll' ? g.pack.cells : chest.slots;
  source[0] = { item: 'wood', count: 10 };
  target.fill(null);
  target[4] = { item: 'wood', count: 995 };
  const before = totals(g, chest);
  assert.equal(chestBulk(g, chest, id), 10);
  assert.deepEqual(target[4], { item: 'wood', count: 999 });
  assert.deepEqual(target[0], { item: 'wood', count: 6 });
  assert.equal(source[0], null);
  assert.deepEqual(totals(g, chest), before);
  source[0] = { item: 'wood', count: 10 };
  for (let i = 0; i < target.length; i++) target[i] = { item: 'stone', count: 999 };
  target[4] = { item: 'wood', count: 995 };
  assert.equal(chestBulk(g, chest, id), 4);
  assert.deepEqual(source[0], { item: 'wood', count: 6 });
  assert.equal(chestBulk(g, chest, id), 0);
});

for (const id of ['lootAll', 'depositAll', 'restock']) test(`${id} protects favorites on both sides and quick references`, () => {
  const { g, chest } = setup();
  g.pack.cells[0] = { item: 'wood', count: 100, favorite: true };
  g.pack.cells[1] = { item: 'wood', count: 100 };
  g.pack.quick[2] = { slot: 1 };
  g.pack.cells[2] = { item: 'wood', count: 998 };
  g.pack.cells[3] = { item: 'sword', count: 1, instanceId: 'sword:test', properties: [{ id: 'damage', value: 3 }] };
  chest.slots[0] = { item: 'wood', count: 998, favorite: true };
  chest.slots[1] = { item: 'wood', count: 2 };
  const before = totals(g, chest);
  const protectedBefore = structuredClone([g.pack.cells.slice(0, 2), g.pack.cells[3], g.pack.quick, chest.slots[0]]);
  assert.ok(chestBulk(g, chest, id) > 0);
  assert.deepEqual([g.pack.cells.slice(0, 2), g.pack.cells[3], g.pack.quick, chest.slots[0]], protectedBefore);
  assert.deepEqual(totals(g, chest), before);
});

test('restock only tops up existing unprotected stacks and leaves holes empty', () => {
  const { g, chest } = setup();
  g.pack.cells[5] = { item: 'wood', count: 998 };
  chest.slots[0] = { item: 'wood', count: 5 };
  chest.slots[1] = { item: 'stone', count: 5 };
  assert.equal(chestBulk(g, chest, 'restock'), 1);
  assert.equal(g.pack.cells[5].count, 999);
  assert.equal(g.pack.cells.filter(Boolean).length, 1);
  assert.deepEqual(chest.slots.slice(0, 2), [{ item: 'wood', count: 4 }, { item: 'stone', count: 5 }]);
  assert.equal(chestBulk(g, chest, 'restock'), 0);
});

test('sortChest keeps favorite positions and quantities, sorts names stably and is idempotent', () => {
  const { g, chest } = setup();
  const fixed = { item: 'stone', count: 7, favorite: true };
  const wood = { item: 'wood', count: 3 };
  const otherWood = { item: 'wood', count: 8 };
  const apple = { item: 'apple', count: 10 };
  chest.slots[1] = fixed;
  chest.slots[3] = apple;
  chest.slots[5] = wood;
  chest.slots[7] = otherWood;
  const before = totals(g, chest);
  assert.equal(chestBulk(g, chest, 'sortChest'), 1);
  assert.deepEqual(chest.slots.slice(0, 4), [wood, fixed, otherWood, apple]);
  assert.equal(chest.slots[1], fixed);
  assert.deepEqual(totals(g, chest), before);
  assert.equal(chestBulk(g, chest, 'sortChest'), 0);
});

test('expanded backpack and all supported materials round trip', () => {
  const { g, chest } = setup();
  g.pack = expand(g.pack);
  for (let start=0; start<materials.length; start+=CHEST_SIZE) {
    const batch = materials.slice(start,start+CHEST_SIZE);
    g.pack.cells.fill(null);
    for (const [i,item] of batch.entries()) g.pack.cells[60-batch.length+i] = {item, count:999};
    const before = totals(g, chest);
    assert.equal(chestBulk(g, chest, 'depositAll'), batch.length * 999);
    assert.equal(chestBulk(g, chest, 'lootAll'), batch.length * 999);
    assert.deepEqual(totals(g, chest), before);
  }
});

test('invalid actions and malformed chests leave inventory untouched', () => {
  const { g, chest } = setup();
  const before = structuredClone(g);
  for (const id of ['lootAll', 'depositAll', 'restock', 'sortChest']) {
    assert.equal(chestBulk(g, null, id), 0);
    assert.equal(chestBulk(g, { slots: [] }, id), 0);
    chest.slots[0] = { item: 'wood', count: MAX_STACK + 1 };
    assert.equal(chestBulk(g, chest, id), 0);
  }
  assert.equal(chestBulk(g, chest, 'unknown'), 0);
  assert.deepEqual(g, before);
});

test('seed 192: 2000 bulk actions conserve each material and protected cells', () => {
  const { g, chest } = setup();
  let seed = 192;
  const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
  for (const cells of [g.pack.cells, chest.slots]) {
    for (let i = 0; i < cells.length; i++) if (random(3)) cells[i] = {
      item: materials[random(materials.length)], count: 1 + random(999), ...(random(5) === 0 ? { favorite: true } : {}),
    };
  }
  g.pack.quick[0] = { slot: 0 };
  const before = totals(g, chest);
  const fixedPack = g.pack.cells.map((cell, slot) => cell?.favorite || slot === 0 ? structuredClone(cell) : undefined);
  const fixedChest = chest.slots.map(cell => cell?.favorite ? structuredClone(cell) : undefined);
  for (let i = 0; i < 2000; i++) {
    chestBulk(g, chest, ['lootAll', 'depositAll', 'restock', 'sortChest'][random(4)]);
    assert.deepEqual(totals(g, chest), before, `action ${i}`);
    for (const cells of [g.pack.cells, chest.slots]) for (const cell of cells) {
      if (cell) assert.ok(cell.count > 0 && cell.count <= MAX_STACK, `action ${i}`);
    }
    fixedPack.forEach((cell, slot) => { if (cell !== undefined) assert.deepEqual(g.pack.cells[slot], cell); });
    fixedChest.forEach((cell, slot) => { if (cell !== undefined) assert.deepEqual(chest.slots[slot], cell); });
  }
});
