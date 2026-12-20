import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpack, expand, put, move, assignQuick, useQuick, toggleFavorite, sortBackpack, serialize, restore } from '../game/backpack.js';

const ref = slot => ({ slot });
const total = pack => pack.cells.filter(Boolean).reduce((sum, stack) => sum + stack.count, 0);
const names = { wood: 'Ясень', stone: 'Камень', axe: 'Топор', armor: 'Броня' };

for (const capacity of [30, 60]) {
  test(`sorting ${capacity} shared cells preserves identical stacks, instances and every quick reference`, () => {
    let pack = capacity === 60 ? expand(createBackpack()) : createBackpack();
    const half = capacity / 2;
    const last = capacity - 1;
    for (const [slot, item, count] of [[0, 'wood', 4], [3, 'stone', 8], [5, 'stone', 8], [half - 1, 'wood', 2]]) {
      pack = put(pack, slot, { item, count });
    }
    const axe = { item: 'axe', count: 1, instanceId: 'axe-1', rarity: 3, properties: [{ id: 'power', value: 2 }] };
    pack = put(pack, last, axe);
    pack = put(pack, half + 4, { item: 'armor', count: 1, instanceId: 'armor-1' });
    pack = toggleFavorite(toggleFavorite(pack, ref(half - 1)), ref(last));
    const refs = [0, 3, 5, half - 1, last, half + 4, 5, 3, half - 1, 0].map(ref);
    refs.forEach((r, i) => { pack = assignQuick(pack, i, r); });
    const before = structuredClone(pack);
    const sorted = sortBackpack(pack, item => names[item]);
    assert.deepEqual(pack, before);
    assert.equal(total(sorted), total(pack));
    assert.equal(sorted.cells.length, capacity);
    assert.deepEqual(sorted.cells.slice(0, 6).map(s => s.item), ['axe', 'wood', 'armor', 'stone', 'stone', 'wood']);
    assert.ok(sorted.cells.slice(6).every(s => s === null));
    assert.equal(sorted.quick.length, 10);
    sorted.quick.forEach((r, i) => assert.equal(sorted.cells[r.slot], pack.cells[refs[i].slot]));
    assert.notDeepEqual(sorted.quick[1], sorted.quick[2]);
    assert.deepEqual(sortBackpack(sorted, item => names[item]), sorted);
    assert.deepEqual(restore(JSON.parse(JSON.stringify(serialize(sorted)))), sorted);
    assert.deepEqual(sorted.cells[0], { ...axe, favorite: true });
    assert.equal(sorted.cells[1].favorite, true);
    assert.equal(Object.hasOwn(sorted.cells[5], 'favorite'), false);
  });
}

test('favorite toggles only the selected stack and rejects invalid or empty references', () => {
  const pack = put(put(createBackpack(), 0, { item: 'wood', count: 2 }), 1, { item: 'wood', count: 2 });
  const marked = toggleFavorite(pack, ref(1));
  assert.equal(marked.cells[1].favorite, true);
  assert.equal(Object.hasOwn(pack.cells[1], 'favorite'), false);
  assert.equal(Object.hasOwn(marked.cells[0], 'favorite'), false);
  assert.deepEqual(toggleFavorite(marked, ref(1)), pack);
  for (const r of [null, ref(-1), ref(30), ref(2), { section: 'unknown', slot: 0 }]) assert.equal(toggleFavorite(pack, r), pack);
});

test('moves, partial merges, put and quick use preserve favorite without marking another stack', () => {
  let pack = put(createBackpack(), 0, { item: 'wood', count: 10, favorite: true });
  pack = put(pack, 1, { item: 'wood', count: 995, favorite: true });
  pack = put(pack, 2, { item: 'wood', count: 5 });
  pack = assignQuick(pack, 0, ref(0));
  assert.equal(move(pack, ref(0), ref(2)), pack);
  assert.equal(move(pack, ref(2), ref(0)), pack);
  assert.equal(put(pack, 0, { item: 'wood', count: 1 }), pack);
  assert.equal(put(pack, 2, { item: 'wood', count: 1, favorite: true }), pack);
  const merged = move(pack, ref(0), ref(1));
  assert.equal(merged.cells[0].count, 6);
  assert.equal(merged.cells[1].count, 999);
  assert.ok(merged.cells[0].favorite && merged.cells[1].favorite);
  assert.equal(total(merged), total(pack));
  const moved = move(merged, ref(0), ref(4));
  assert.equal(moved.cells[4].favorite, true);
  assert.deepEqual(moved.quick[0], ref(4));
  assert.equal(useQuick(moved, 0).cells[4].favorite, true);
  const added = put(moved, 4, { item: 'wood', count: 1, favorite: true });
  assert.equal(added.cells[4].count, 7);
  assert.equal(added.cells[4].favorite, true);
  let one = put(createBackpack(), 0, { item: 'wood', count: 1, favorite: true });
  one = assignQuick(one, 9, ref(0));
  const empty = useQuick(one, 9);
  assert.equal(empty.cells[0], null);
  assert.equal(empty.quick[9], null);
});

test('restore accepts only the boolean true favorite marker', () => {
  const pack = createBackpack();
  [true, false, 'true', 1].forEach((favorite, slot) => { pack.cells[slot] = { item: 'wood', count: 1, favorite }; });
  const restored = restore({ version: 1, backpack: pack });
  assert.equal(restored.cells[0].favorite, true);
  for (let slot = 1; slot < 4; slot++) assert.equal(Object.hasOwn(restored.cells[slot], 'favorite'), false);
});
