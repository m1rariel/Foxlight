import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEED_KINDS,
  kindFor,
  produceFor,
  growthFor,
  plantKind,
  bedAt,
  serialize,
  restoreBeds,
} from '../game/seeds.js';

// Helper: make a minimal kind object for plantKind calls
const cropKind = { id: 'crop' };

test('Registry contains confirmed kind crop with product crop and growth 9', () => {
  const kind = kindFor('crop');
  assert.ok(kind, 'kind crop should exist');
  assert.equal(kind.id, 'crop');
  assert.equal(produceFor('crop'), 'crop');
  assert.equal(growthFor('crop'), 9);
});

test('Lookup functions safely handle unknown kind', () => {
  assert.equal(kindFor('unknown'), null);
  assert.equal(produceFor('unknown'), null);
  assert.equal(growthFor('unknown'), 0);
});

test('plantKind plants a kind in a bed', () => {
  const beds = [null, null, null];
  plantKind(beds, 1, cropKind);
  assert.equal(beds[0].kind, 'crop');
  assert.equal(beds[0].progress, 0);
});

test('bedAt reads kind and progress from a bed', () => {
  const beds = [{ kind: 'crop', progress: 5 }, null, null];
  const result = bedAt(beds, 1);
  assert.ok(result !== null, 'bedAt should return a result for valid bed');
  assert.equal(result.kind, 'crop');
  assert.equal(result.progress, 5);
});

test('bedAt returns null for invalid bed index', () => {
  const beds = [null, null, null];
  assert.equal(bedAt(beds, 0), null);
  assert.equal(bedAt(beds, 10), null);
});

test('serialize and restoreBeds round-trip preserves kind and progress', () => {
  const beds = [
    { kind: 'crop', progress: 3 },
    null,
    { kind: 'crop', progress: 0 }
  ];
  const serialized = JSON.parse(JSON.stringify(serialize(beds)));
  const restored = restoreBeds(serialized);
  assert.deepEqual(restored[0], { kind: 'crop', progress: 3 });
  assert.deepEqual(restored[1], null);
  assert.deepEqual(restored[2], { kind: 'crop', progress: 0 });
});

test('restoreBeds handles bad data safely', () => {
  const result = restoreBeds(null);
  assert.deepEqual(result, [null, null, null]);

  const result2 = restoreBeds(undefined);
  assert.deepEqual(result2, [null, null, null]);

  const result3 = restoreBeds({ bad: 'data' });
  assert.deepEqual(result3, [null, null, null]);

  const result4 = restoreBeds({ beds: 'not an array' });
  assert.deepEqual(result4, [null, null, null]);

  // Entries missing kind or with non-numeric progress become null
  const result5 = restoreBeds({
    beds: [{ progress: 5 }, { kind: 'crop', progress: 5 }, { kind: 'crop', progress: -1 }]
  });
  assert.deepEqual(result5[0], null);       // missing kind
  assert.deepEqual(result5[1], { kind: 'crop', progress: 5 }); // valid
  assert.equal(result5[2], null); // negative progress is invalid
});

test('serialize does not throw on bad input', () => {
  assert.doesNotThrow(() => serialize(null));
  assert.doesNotThrow(() => serialize(undefined));
  assert.doesNotThrow(() => serialize('bad'));
  assert.doesNotThrow(() => serialize({}));
});

test('serialize preserves 3-bed structure even with shorter input', () => {
  const serialized = JSON.parse(JSON.stringify(serialize([{ kind: 'crop', progress: 1 }])));
  const restored = restoreBeds(serialized);
  assert.equal(restored.length, 3);
  assert.deepEqual(restored[0], { kind: 'crop', progress: 1 });
  assert.deepEqual(restored[1], null);
  assert.deepEqual(restored[2], null);
});


test('inherited object properties are unknown seed kinds', () => {
  for (const id of ['toString', 'constructor', '__proto__', null, undefined, {}, 1]) {
    assert.equal(kindFor(id), null);
    assert.equal(produceFor(id), null);
    assert.equal(growthFor(id), 0);
  }
});

test('invalid bed numbers and missing gardens cannot be read or planted', () => {
  const beds = [null, null, null];
  for (const bed of [NaN, Infinity, -1, 0, 4, 1.5, '1', null, undefined]) {
    assert.equal(bedAt(beds, bed), null);
    plantKind(beds, bed, cropKind);
  }
  assert.deepEqual(beds, [null, null, null]);
  assert.deepEqual(Object.keys(beds), ['0', '1', '2']);
  for (const garden of [null, undefined, {}]) {
    assert.equal(bedAt(garden, 1), null);
    assert.doesNotThrow(() => plantKind(garden, 1, cropKind));
  }
});

test('planting refuses unknown kinds and occupied beds without changing progress', () => {
  const beds = [{ kind: 'crop', progress: 5 }, null, null];
  plantKind(beds, 1, cropKind);
  for (const kind of [null, undefined, {}, { id: 'unknown' }, { id: 'toString' }]) {
    assert.doesNotThrow(() => plantKind(beds, 2, kind));
  }
  assert.deepEqual(beds, [{ kind: 'crop', progress: 5 }, null, null]);
});

test('invalid saved plant kinds or progress become empty beds', () => {
  for (const kind of ['unknown', '__proto__', null, {}]) {
    const beds = [{ kind, progress: 1 }, null, null];
    assert.deepEqual(restoreBeds({ beds }), [null, null, null]);
    assert.deepEqual(serialize(beds).beds, [null, null, null]);
  }
  for (const progress of [NaN, Infinity, -Infinity, -1, growthFor('crop') + 0.1, '3', null]) {
    const beds = [{ kind: 'crop', progress }, null, null];
    assert.deepEqual(restoreBeds({ beds }), [null, null, null]);
    assert.deepEqual(serialize(beds).beds, [null, null, null]);
  }
});

test('saved plants accept both growth interval boundaries', () => {
  const beds = [{ kind: 'crop', progress: 0 }, { kind: 'crop', progress: growthFor('crop') }, null];
  assert.deepEqual(serialize(beds).beds, beds);
  assert.deepEqual(restoreBeds({ beds }), beds);
});
