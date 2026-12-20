import test from 'node:test';
import assert from 'node:assert/strict';
import { underground } from '../game/caves.js';
import { CELL } from '../game/grid.js';
import { SPAWN } from '../game/valley.js';

const seeds = [0, 1, 17, 42, 2026, 123456, 999999];
const at = (seed, column, row) => underground(seed, column * CELL, row * CELL);
const sample = seed => {
  const values = [];
  for (let column = -55; column < 75; column++)
    for (let row = 26; row < 100; row++) values.push(at(seed, column, row));
  return values;
};

test('caves repeat by seed regardless of query order, including negative world coordinates', () => {
  const signatures = seeds.map(seed => sample(seed));
  for (let i = seeds.length - 1; i >= 0; i--) assert.deepEqual(sample(seeds[i]), signatures[i]);
  assert.equal(new Set(signatures.map(values => JSON.stringify(values))).size, seeds.length);
  for (const values of signatures) {
    assert.ok(values.includes(null));
    assert.ok(values.includes('ore'));
    assert.ok(values.includes('stone'));
    assert.ok(values.every(value => value === null || value === 'ore' || value === 'stone'));
  }
});

test('surface foundations remain solid and malformed coordinates cannot carve a cave', () => {
  for (const seed of seeds)
    for (let column = -50; column <= 50; column++)
      for (let row = 0; row < 26; row++) assert.equal(at(seed, column, row), 'stone');
  for (const coordinate of [NaN, Infinity, -Infinity, '416', null]) {
    assert.equal(underground(0, coordinate, 416), 'stone');
    assert.equal(underground(0, 256, coordinate), 'stone');
  }
  assert.equal(underground('0', 256, 416), 'stone');
});

test('each sampled seed offers a shallow connected chamber and mineable ore near spawn', () => {
  for (const seed of seeds) {
    // At most a short horizontal exploration and a shaft from the valley:
    // search the first chamber, under the existing safe surface foundations.
    let entry;
    for (let row = 26; row <= 34 && !entry; row++)
      for (let column = SPAWN / CELL - 10; column <= SPAWN / CELL + 15; column++)
        if (at(seed, column, row) === null && at(seed, column, row + 1) === null &&
            at(seed, column, row + 2) === null) { entry = [column, row]; break; }
    assert.ok(entry, `seed ${seed}: chamber has 3-cell hero clearance by row 34`);
    for (let row = 26; row < entry[1]; row++)
      assert.ok(['stone', 'ore'].includes(at(seed, entry[0], row)), 'shaft can be mined down to entry');

    const queue = [entry], visited = new Set([entry.join(',')]);
    let exposedOre = 0;
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (at(seed, nx, ny) === 'ore') exposedOre++;
        const key = `${nx},${ny}`;
        if (at(seed, nx, ny) !== null || visited.has(key)) continue;
        visited.add(key);
        queue.push([nx, ny]);
      }
    }
    assert.ok(visited.size >= 100, `seed ${seed}: substantial connected chamber`);
    assert.ok(exposedOre >= 2, `seed ${seed}: ore exposed along reachable cave walls`);
  }
});
