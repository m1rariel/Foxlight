import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createBackpack,
  expand,
  put,
  stackAt,
  move,
  assignQuick,
  useQuick,
  serialize,
  restore,
  unifyLayout,
  BASE_SLOTS,
  MAX_SLOTS,
  QUICK_SLOTS,
  MAX_STACK,
} from '../game/backpack.js';

// === BASE SLOT TESTS ===

test('creates backpack with correct slot counts', () => {
  assert.deepEqual(createBackpack(), {
    cells: new Array(30).fill(null),
    quick: new Array(10).fill(null),
  });
});

test('backpack base slots constant', () => {
  assert.equal(BASE_SLOTS, 30);
});

test('expand backpack to 60 slots, content preserved', () => {
  let pack = createBackpack();
  pack = put(pack, 0, { item: 'stone', count: 5 });
  pack = put(pack, 15, { item: 'wood', count: 3 });
  pack = assignQuick(pack, 9, { slot: 15 });

  const expanded = expand(pack);

  assert.equal(expanded.cells.length, 60);
  assert.deepEqual(expanded.cells.slice(30), new Array(30).fill(null));
  assert.deepEqual(expanded.quick, pack.quick);

  assert.equal(stackAt(expanded, 0).item, 'stone');
  assert.equal(stackAt(expanded, 0).count, 5);
  assert.equal(stackAt(expanded, 15).item, 'wood');
  assert.equal(stackAt(expanded, 15).count, 3);
});

test('expand beyond 60 is impossible', () => {
  const pack = createBackpack();
  const expanded = expand(pack);
  const twice = expand(expanded);
  assert.equal(twice.cells.length, 60);
  assert.equal(twice, expanded);
});

// === QUICK SLOT TESTS ===

test('assign quick slot and use consumes one unit', () => {
  let pack = createBackpack();
  pack = put(pack, 0, { item: 'stone', count: 5 });

  let assigned = assignQuick(pack, 0, { slot: 0 });
  assert.deepEqual(assigned.quick[0], { slot: 0 });

  let used = useQuick(assigned, 0);
  assert.equal(stackAt(used, 0).count, 4);

  let used2 = useQuick(used, 0);
  assert.equal(stackAt(used2, 0).count, 3);
});

test('use quick from tenth cell (index 9) consumes one unit', () => {
  let pack = createBackpack();
  pack = put(pack, 9, { item: 'spark', count: 3 });

  let assigned = assignQuick(pack, 9, { slot: 9 });
  let used = useQuick(assigned, 9);
  assert.equal(stackAt(used, 9).count, 2);
});

test('use quick from empty cell — refusal', () => {
  const pack = createBackpack();
  assert.equal(assignQuick(pack, 0, { slot: 0 }), pack);
  pack.quick[0] = { slot: 0 };
  const used = useQuick(pack, 0);
  assert.equal(used, pack);
});

// === MOVE TESTS (renamed to avoid conflicts) ===

test('move-item-from-source', () => {
  let pack = createBackpack();
  pack = put(pack, 0, { item: 'stone', count: 5 });

  const moved = move(pack, { slot: 0 }, { slot: 1 });
  assert.equal(stackAt(moved, 0), null);
  assert.equal(stackAt(moved, 1).count, 5);
});

test('move-merge-stacks', () => {
  let pack = createBackpack();
  pack = put(pack, 0, { item: 'stone', count: 3 });
  pack = put(pack, 1, { item: 'stone', count: 4 });

  const moved = move(pack, { slot: 0 }, { slot: 1 });
  assert.equal(stackAt(moved, 1).count, 7);
  assert.equal(stackAt(moved, 0), null);
});

// === SERIALIZE/RESTORE TESTS ===

test('serialize and restore preserves content', () => {
  let pack = createBackpack();
  pack = put(pack, 0, { item: 'crop', count: 4 });
  pack = put(pack, 15, { item: 'stone', count: 1 });
  pack = assignQuick(pack, 0, { slot: 0 });

  const data = serialize(pack);
  const restored = restore(data);

  assert.equal(stackAt(restored, 0).item, 'crop');
  assert.equal(stackAt(restored, 0).count, 4);
  assert.equal(stackAt(restored, 15).item, 'stone');
  assert.equal(stackAt(restored, 15).count, 1);
  assert.deepEqual(restored.quick[0], { slot: 0 });
});

test('serialize and restore survives round trip', () => {
  let pack = createBackpack();
  pack = put(pack, 0, { item: 'wood', count: 10 });
  pack = put(pack, 20, { item: 'spark', count: 2 });
  pack = assignQuick(pack, 3, { slot: 20 });

  const data = serialize(pack);
  const round1 = restore(data);
  const data2 = serialize(round1);
  const round2 = restore(data2);

  assert.equal(stackAt(round2, 0).item, 'wood');
  assert.equal(stackAt(round2, 0).count, 10);
  assert.equal(stackAt(round2, 20).item, 'spark');
  assert.equal(stackAt(round2, 20).count, 2);
  assert.deepEqual(round2.quick[3], { slot: 20 });
});

test('broken data restores to safe state', () => {
  for (const broken of [null, undefined, 'nope', 42, [], {}, { backpack: 'nope' }]) {
    assert.deepEqual(restore(broken), createBackpack());
  }
});

test('storage capacity excludes quick references and expansion keeps ten quick slots', () => {
  for (const [pack, capacity] of [[createBackpack(), BASE_SLOTS], [expand(createBackpack()), MAX_SLOTS]]) {
    assert.equal(pack.cells.length, capacity);
    assert.equal(pack.quick.length, QUICK_SLOTS);
    for (let i = 0; i < capacity; i++) pack.cells[i] = { item: 'wood', count: 1 };
    assert.deepEqual(restore(JSON.parse(JSON.stringify(serialize(pack)))), pack);
  }
});

test('self move and invalid indices cannot create stock or array properties', () => {
  const pack = put(createBackpack(), 0, { item: 'wood', count: 3 });
  const ref = { slot: 0 };
  assert.equal(move(pack, ref, ref), pack);
  for (const index of [NaN, Infinity, 0.5, '0', -1, 100]) {
    assert.equal(put(pack, index, { item: 'wood', count: 2 }), pack);
    assert.equal(stackAt(pack, index), null);
    assert.equal(assignQuick(pack, index, ref), pack);
    assert.equal(useQuick(pack, index), pack);
    assert.equal(move(pack, ref, { slot: index }), pack);
  }
});

test('put refuses malformed stacks, substitution and overflowing merge without loss', () => {
  const pack = put(createBackpack(), 0, { item: 'wood', count: 998 });
  for (const stack of [undefined, {}, { item: {}, count: 1 }, { item: 'wood', count: NaN },
    { item: 'wood', count: Infinity }, { item: 'wood', count: 0.5 },
    { item: 'wood', count: 2 }, { item: 'stone', count: 1 }]) {
    assert.equal(put(pack, 0, stack), pack);
  }
  assert.equal(put(pack, 0, { item: 'wood', count: 1 }).cells[0].count, MAX_STACK);
});

test('overflowing move keeps remainder and quick references on the source', () => {
  let pack = put(createBackpack(), 0, { item: 'wood', count: 10 });
  pack = put(pack, 15, { item: 'wood', count: 995 });
  pack = assignQuick(pack, 9, { slot: 0 });
  const moved = move(pack, { slot: 0 }, { slot: 15 });
  assert.equal(moved.cells[0].count, 6);
  assert.equal(moved.cells[15].count, 999);
  assert.equal(useQuick(moved, 9).cells[0].count, 5);
  assert.equal(pack.cells[0].count, 10);
});

test('quick references follow full moves and merges, never a replacement item', () => {
  for (const merge of [false, true]) {
    let pack = put(createBackpack(), 0, { item: 'wood', count: 2 });
    pack = assignQuick(assignQuick(pack, 0, { slot: 0 }), 9, { slot: 0 });
    if (merge) pack = put(pack, 15, { item: 'wood', count: 1 });
    pack = move(pack, { slot: 0 }, { slot: 15 });
    pack = put(pack, 0, { item: 'stone', count: 5 });
    pack = useQuick(pack, 9);
    assert.equal(pack.cells[0].count, 5);
    assert.equal(pack.cells[15].count, merge ? 2 : 1);
    while (pack.cells[15]) pack = useQuick(pack, 0);
    assert.equal(pack.quick[0], null);
    assert.equal(pack.quick[9], null);
  }
});

test('restore bounds capacities, rejects invalid stacks and dangling quick references', () => {
  const cells = new Array(100).fill(null);
  cells[0] = { item: 'wood', count: 2 };
  cells[1] = { item: 'wood', count: NaN };
  cells[2] = { item: 'wood', count: 1000 };
  cells[3] = { item: 'wood', count: -1 };
  cells[4] = { item: 'wood', count: 1.5 };
  cells[5] = { item: {}, count: 1 };
  const pack = restore({ version: 1, backpack: {
    cells,
    quick: [{ section: '__proto__', slot: 0 }, { slot: 1 },
      { slot: 0.5 }, { slot: 99 },
      { slot: 0 }],
  } });
  assert.equal(pack.cells.length, 60);
  assert.equal(pack.quick.length, 10);
  assert.deepEqual(pack.cells.slice(1), new Array(59).fill(null));
  assert.deepEqual(pack.quick.slice(0, 4), new Array(4).fill(null));
  assert.equal(useQuick(pack, 4).cells[0].count, 1);
  assert.deepEqual(restore({ version: 99, backpack: pack }), createBackpack());
});

for (const capacity of [30, 60]) {
  test(`restore migrates legacy ${capacity}-cell layouts with stable positions and quick links`, () => {
    const half = capacity / 2;
    const materials = new Array(half).fill(null);
    const equipment = new Array(half).fill(null);
    materials[0] = { item: 'wood', count: 7 };
    materials[half - 1] = { item: 'wood', count: 9, favorite: true };
    equipment[0] = { item: 'axe', count: 1, instanceId: 'unique', rarity: 4, properties: [{ id: 'speed', value: 2 }] };
    equipment[half - 1] = { item: 'axe', count: 1, instanceId: 'another' };
    const quick = [
      { section: 'equipment', slot: 0 },
      { section: 'materials', slot: half - 1 },
      { section: 'equipment', slot: half - 1 },
      { section: 'materials', slot: half },
      { section: 'equipment', slot: 1 },
    ];
    const legacy = { materials, equipment, quick };
    const expected = {
      cells: [...materials, ...equipment],
      quick: [{ slot: half }, { slot: half - 1 }, { slot: capacity - 1 }, ...new Array(7).fill(null)],
    };
    const saved = restore({ version: 1, backpack: legacy });
    assert.deepEqual(saved, expected);
    assert.deepEqual(serialize(legacy), { version: 1, backpack: expected });
  });
}

test('unifyLayout keeps raw markers and maps only in-bounds legacy links', () => {
  const marker = { item: 'wood', count: 0 };
  const layout = unifyLayout({
    materials: [null, marker],
    equipment: ['pickaxe'],
    quick: [
      { section: 'materials', slot: 0 },
      { section: 'materials', slot: 1 },
      { section: 'equipment', slot: 0 },
      { section: 'equipment', slot: 1 },
      { section: 'materials', slot: 15 },
      { section: '__proto__', slot: 0 },
      { section: 'equipment', slot: -1 },
      { section: 'materials', slot: 1.5 },
      { slot: 0 },
    ],
  }, 30);
  assert.equal(layout.cells.length, 30);
  assert.equal(layout.cells[1], marker);
  assert.equal(layout.cells[15], 'pickaxe');
  assert.deepEqual(layout.quick, [{ slot: 0 }, { slot: 1 }, { slot: 15 }, ...new Array(7).fill(null)]);
});

test('instance identifiers stay unique across the full backpack', () => {
  const axe = { item: 'axe', count: 1, instanceId: 'unique' };
  const pack = put(createBackpack(), 0, axe);
  assert.equal(put(pack, 29, axe), pack);
  const duplicate = restore({ backpack: {
    cells: [...pack.cells.slice(0, -1), axe],
    quick: [{ slot: 0 }, { slot: 29 }],
  } });
  assert.deepEqual(duplicate.cells[0], axe);
  assert.equal(duplicate.cells[29], null);
  assert.deepEqual(duplicate.quick.slice(0, 2), [{ slot: 0 }, null]);
});

test('removing a stack clears every quick reference before a replacement is inserted', () => {
  let pack = put(createBackpack(), 0, { item: 'wood', count: 1 });
  pack = assignQuick(assignQuick(pack, 0, { slot: 0 }), 9, { slot: 0 });
  pack = put(pack, 0, null);
  pack = put(pack, 0, { item: 'stone', count: 2 });
  assert.equal(useQuick(pack, 0), pack);
  assert.equal(useQuick(pack, 9), pack);
  assert.equal(pack.cells[0].count, 2);
});

test('restore requires arrays and serialize handles incomplete data', () => {
  const invalid = { materials: { 0: { item: 'wood', count: 1 } }, equipment: null,
    quick: { 0: { section: 'materials', slot: 0 } } };
  assert.deepEqual(restore({ backpack: invalid }), createBackpack());
  for (const data of [null, {}, invalid, { cells: { 0: { item: 'wood', count: 1 } } }]) {
    assert.deepEqual(serialize(data).backpack, createBackpack());
  }
});
