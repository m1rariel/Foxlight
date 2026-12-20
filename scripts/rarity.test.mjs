// Rarity tests in the style of scripts/professions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RARITIES,
  BONUS_POOL,
  bonusCount,
  rarityFor,
  rollInstance,
  serialize,
  restoreInstance,
} from '../game/rarity.js';

// Helper: create a deterministic RNG matching art.js random(seed) interface.
// Calling rng() returns a number in [0, 1).
const makeRng = (seed) => {
  let a = seed | 0;
  return () => {
    a = (a * 1664525 + 1013904223) | 0;
    return (a >>> 0) / 4294967296;
  };
};

// --- Rarity registry tests ---

test('RARITIES has exactly seven entries with correct properties', () => {
  assert.equal(RARITIES.length, 7);
  for (const r of RARITIES) {
    assert.ok(r.id >= 0 && r.id <= 6);
    assert.ok(r.name && typeof r.name === 'string');
    assert.ok(r.color && typeof r.color === 'string');
    assert.ok(Number.isInteger(r.bonusCount) && r.bonusCount >= 0 && r.bonusCount <= 3);
    assert.ok(r.flags && typeof r.flags === 'object');
  }
});

test('RARITIES bonus counts match the spec', () => {
  assert.equal(bonusCount('Обычная'), 0);
  assert.equal(bonusCount('Необычная'), 1);
  assert.equal(bonusCount('Редкая'), 2);
  assert.equal(bonusCount('Эпическая'), 3);
});

// --- bonusCount and rarityFor tests ---

test('bonusCount returns correct values for string ids', () => {
  assert.equal(bonusCount('Обычная'), 0);
  assert.equal(bonusCount('Необычная'), 1);
  assert.equal(bonusCount('Редкая'), 2);
  assert.equal(bonusCount('Эпическая'), 3);
  assert.equal(bonusCount('Легендарная'), 3);
  assert.equal(bonusCount('Мифическая'), 3);
  assert.equal(bonusCount('Древняя'), 3);
  assert.equal(bonusCount('unknown'), 0);
});

test('rarityFor looks up by number id', () => {
  assert.equal(rarityFor(0).name, 'Обычная');
  assert.equal(rarityFor(6).name, 'Древняя');
});

test('rarityFor looks up by Russian name', () => {
  assert.equal(rarityFor('Необычная').id, 1);
  assert.equal(rarityFor('Легендарная').id, 4);
});

// --- rollInstance tests ---

test('rollInstance creates instance with correct bonus count per rarity', () => {
  const rng = makeRng(42);

  // Ordinary - 0 bonuses
  const common = rollInstance('меч', 'Обычная', rng);
  assert.equal(common.rarity, 0);
  assert.equal(common.properties.length, 0);

  // Uncommon - 1 bonus
  const uncommon = rollInstance('меч', 'Необычная', rng);
  assert.equal(uncommon.rarity, 1);
  assert.equal(uncommon.properties.length, 1);

  // Rare - 2 bonuses
  const rare = rollInstance('меч', 'Редкая', rng);
  assert.equal(rare.rarity, 2);
  assert.equal(rare.properties.length, 2);

  // Epic - 3 bonuses
  const epic = rollInstance('меч', 'Эпическая', rng);
  assert.equal(epic.rarity, 3);
  assert.equal(epic.properties.length, 3);
});

test('rollInstance properties contain id and value', () => {
  const rng = makeRng(42);

  const instance = rollInstance('test-item', 'Эпическая', rng);
  for (const prop of instance.properties) {
    assert.ok(prop.id && typeof prop.id === 'string');
    assert.ok(typeof prop.value === 'number');
    assert.ok(prop.value >= 1 && prop.value <= 10);
  }
});

test('legendary has uniqueProperty flag', () => {
  const rng = makeRng(42);

  const legendary = rollInstance('клинок', 'Легендарная', rng);
  assert.ok(legendary.flags.uniqueProperty, 'Legendary should have uniqueProperty flag');
});

test('mythic has specialAbility flag', () => {
  const rng = makeRng(42);

  const mythic = rollInstance('украшение', 'Мифическая', rng);
  assert.ok(mythic.flags.specialAbility, 'Mythic should have specialAbility flag');
});

test('ancient has uniqueMechanic and noCraft flags', () => {
  const rng = makeRng(42);

  const ancient = rollInstance('урна', 'Древняя', rng);
  assert.ok(ancient.flags.uniqueMechanic, 'Ancient should have uniqueMechanic flag');
  assert.ok(ancient.flags.noCraft, 'Ancient should have noCraft flag');
});

// --- seed determinism tests ---

test('same seed gives same instance properties', () => {
  const rng1 = makeRng(42);
  const rng2 = makeRng(42);

  const instance1 = rollInstance('item', 'Эпическая', rng1);
  const instance2 = rollInstance('item', 'Эпическая', rng2);

  assert.equal(instance1.properties.length, instance2.properties.length);
  for (let i = 0; i < instance1.properties.length; i++) {
    assert.equal(
      instance1.properties[i].id,
      instance2.properties[i].id,
      'Same seed should produce same property ids'
    );
    assert.equal(
      instance1.properties[i].value,
      instance2.properties[i].value,
      'Same seed should produce same property values'
    );
  }
});

test('different seeds give different property values', () => {
  const rng1 = makeRng(1);
  const rng2 = makeRng(2);

  const instance1 = rollInstance('item', 'Редкая', rng1);
  const instance2 = rollInstance('item', 'Редкая', rng2);

  assert.notDeepEqual(
    instance1.properties,
    instance2.properties,
    'Different seeds should produce different properties'
  );
});

// --- serialize / restore tests ---

test('serialize produces serializable object', () => {
  const rng = makeRng(42);

  const instance = rollInstance('test', 'Редкая', rng);
  const s = serialize(instance);
  assert.ok(s.version === 1);
  assert.ok(typeof s.rarity === 'number');
  assert.ok(Array.isArray(s.properties));
  assert.ok(typeof s.flags === 'object');
});

test('serialize -> JSON -> restoreInstance preserves properties and rarity', () => {
  const seed = 12345;
  const rng = makeRng(seed);

  const original = rollInstance('меч', 'Легендарная', rng);
  const saved = JSON.parse(JSON.stringify(serialize(original)));
  const restored = restoreInstance(saved);

  assert.equal(restored.item, original.item, 'Item identity should be preserved');
  assert.equal(restored.rarity, original.rarity, 'Rarity should be preserved');
  assert.deepEqual(
    restored.properties,
    original.properties,
    'Properties should be preserved after serialize->JSON->restore'
  );
  assert.ok(restored.flags.uniqueProperty, 'uniqueProperty flag should be preserved');
});

test('broken data returns safe default without throwing', () => {
  const brokenValues = [null, undefined, 'nope', 42, [], {}, { version: 99 }];

  for (const broken of brokenValues) {
    const result = restoreInstance(broken);
    assert.ok(result, `Should not throw for broken data: ${typeof broken}`);
    assert.equal(result.rarity, 0, 'Broken data should default to rarity 0');
    assert.ok(Array.isArray(result.properties), 'Properties should be array');
    assert.equal(result.properties.length, 0, 'Properties should be empty for broken data');
  }
});

test('restoreInstance with missing properties defaults safely', () => {
  const result = restoreInstance({ rarity: 3 });
  assert.equal(result.rarity, 3);
  assert.ok(Array.isArray(result.properties));
  assert.equal(result.properties.length, 0);
});

test('restoreInstance with invalid rarity defaults to common', () => {
  const result = restoreInstance({ rarity: 99 });
  assert.equal(result.rarity, 0, 'Invalid rarity should default to 0 (Обычная)');
});

test('restoreInstance preserves flags for each rarity', () => {
  const testCases = [
    { rarity: 4, expected: { uniqueProperty: true } },
    { rarity: 5, expected: { specialAbility: true } },
    { rarity: 6, expected: { uniqueMechanic: true, noCraft: true } },
    { rarity: 0, expected: {} },
    { rarity: 1, expected: {} },
    { rarity: 2, expected: {} },
    { rarity: 3, expected: {} },
  ];

  for (const tc of testCases) {
    const result = restoreInstance({ rarity: tc.rarity });
    for (const [key, expectedValue] of Object.entries(tc.expected)) {
      assert.equal(
        result.flags[key],
        expectedValue,
        `Rarity ${tc.rarity} should have flag ${key}=${expectedValue}`
      );
    }
  }
});

// RARITIES colors match the spec table
test('RARITIES colors match the spec table', () => {
  const expectedColors = new Map([
    ['Обычная', 'white'],
    ['Необычная', 'green'],
    ['Редкая', 'blue'],
    ['Эпическая', 'purple'],
    ['Легендарная', 'orange'],
    ['Мифическая', 'red'],
    ['Древняя', 'rainbow'],
  ]);
  for (const r of RARITIES) {
    assert.equal(r.color, expectedColors.get(r.name), `${r.name} color mismatch`);
  }
});

test('JSON round trip keeps the concrete item for all seven rarities', () => {
  for (const rarity of RARITIES) {
    const instance = rollInstance('test-item', rarity.id, makeRng(7));
    const saved = JSON.parse(JSON.stringify(serialize(instance)));
    assert.deepEqual(restoreInstance(saved), instance);
  }
});

test('bonusCount accepts numeric ids, rarity objects and names consistently', () => {
  for (const rarity of RARITIES) {
    assert.equal(bonusCount(rarity.id), rarity.bonusCount);
    assert.equal(bonusCount(rarity), rarity.bonusCount);
    assert.equal(bonusCount(rarity.name), rarity.bonusCount);
  }
  for (const invalid of [-1, 7, 1.5, NaN, Infinity, null, undefined, {}, 'unknown']) {
    assert.equal(bonusCount(invalid), 0);
  }
  assert.equal(bonusCount({ bonusCount: 2 }), 2);
});
