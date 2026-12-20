import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpack, expand, put, stackAt, assignQuick } from '../game/backpack.js';

test('Expansion adds thirty shared places and keeps ten shortcuts', () => {
  let pack = put(createBackpack(), 0, { item: 'stone', count: 5 });
  pack = put(pack, 1, { item: 'wood', count: 3 });
  pack = assignQuick(pack, 0, {slot:0});
  const expanded = expand(pack);
  assert.equal(expanded.cells.length, 60);
  assert.equal(expanded.quick.length, 10);
  assert.deepEqual(stackAt(expanded, 0), {item:'stone',count:5});
  assert.deepEqual(stackAt(expanded, 1), {item:'wood',count:3});
  assert.deepEqual(expanded.quick[0], {slot:0});
});
