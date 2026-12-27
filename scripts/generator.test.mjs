import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, GENERATOR_VERSION } from '../game/generator.js';
import { CELL, createGrid, materialAt, mine, place } from '../game/grid.js';
import { ground as valleyGround, SPAWN } from '../game/valley.js';

const parameters = seed => ({ seed, size: 'small', generatorVersion: 1 });
const profile = map => Array.from({ length: (map.east - map.west) / CELL },
  (_, column) => map.ground(map.west + column * CELL));

test('generator accepts only supported numeric seeds, size and version', () => {
  for (const value of [undefined, null, [], {}, 0, 'map'])
    assert.equal(generateMap(value), null);
  for (const seed of [-1, 1000000, 0.5, NaN, Infinity, '0', null, undefined])
    assert.equal(generateMap(parameters(seed)), null);
  for (const size of ['medium', 'large', 'toString', '', 1200, null])
    assert.equal(generateMap({ ...parameters(0), size }), null);
  for (const generatorVersion of [0, GENERATOR_VERSION + 1, '1', null, undefined])
    assert.equal(generateMap({ ...parameters(0), generatorVersion }), null);
  assert.ok(generateMap(parameters(0)));
  assert.ok(generateMap(parameters(999999)));
});

test('a JSON parameter round trip reproduces all 1200 surface columns', () => {
  for (const seed of [0, 1, 123456, 999999]) {
    const input = parameters(seed);
    const original = generateMap(input);
    assert.deepEqual(profile(generateMap(JSON.parse(JSON.stringify(input)))), profile(original));
    assert.deepEqual(input, parameters(seed));
  }
  const profiles = [0, 1, 2, 123456, 999999].map(seed => JSON.stringify(profile(generateMap(parameters(seed)))));
  assert.equal(new Set(profiles).size, profiles.length);
});

test('small map uses world pixels and keeps every bank gradual and bounded', () => {
  for (const seed of [0, 1, 42, 500000, 999999]) {
    const map = generateMap(parameters(seed));
    assert.equal(map.east - map.west, 1200 * CELL);
    assert.equal((map.west + map.east) / 2, SPAWN);
    assert.equal(map.bottom, 500 * CELL);
    const heights = profile(map);
    for (let column = 0; column < heights.length; column++) {
      assert.ok(heights[column] >= 96 && heights[column] <= 336);
      assert.equal(heights[column] % CELL, 0);
      if (column) assert.ok(Math.abs(heights[column] - heights[column - 1]) <= 2 * CELL);
      assert.equal(map.ground(map.west + column * CELL + CELL - 0.01), heights[column]);
    }
    assert.equal(map.ground(map.west - CELL), heights[0]);
    assert.equal(map.ground(map.east), heights.at(-1));
    for (const x of [NaN, Infinity, '256', null]) assert.ok(Number.isNaN(map.ground(x)));
  }
});

test('all seeds preserve the valley and a clear, flat spawn footprint', () => {
  for (const seed of [0, 1, 17, 87654, 999999]) {
    const map = generateMap(parameters(seed));
    for (let x = -656; x < 1664; x++) assert.equal(map.ground(x), valleyGround(x));
    const feet = map.ground(SPAWN);
    for (let x = SPAWN - 32; x <= SPAWN + 32; x++) {
      assert.equal(map.ground(x), feet);
      assert.equal(map.baseAt(x, feet - 32, 'front'), null);
      assert.equal(map.baseAt(x, feet - 1, 'front'), null);
      assert.equal(map.baseAt(x, feet, 'front'), 'dirt');
    }
  }
});

test('base terrain has two soil rows, stone backing and strict world bounds', () => {
  const map = generateMap(parameters(142));
  for (const x of [map.west, -656, SPAWN, 1664, map.east - 1]) {
    const surface = map.ground(x);
    assert.equal(map.baseAt(x, surface - 1, 'front'), null);
    assert.equal(map.baseAt(x, surface, 'front'), 'dirt');
    assert.equal(map.baseAt(x, surface + CELL, 'front'), 'dirt');
    assert.equal(map.baseAt(x, surface + 2 * CELL, 'front'), 'stone');
    assert.equal(map.baseAt(x, surface, 'back'), 'stone');
    assert.equal(map.baseAt(x, map.bottom - 1, 'front'), 'stone');
  }
  for (const [x, y, layer] of [
    [map.west - 1, 400, 'front'], [map.east, 400, 'front'], [SPAWN, -1, 'front'],
    [SPAWN, map.bottom, 'front'], [SPAWN, 400, 'other'], [NaN, 400, 'front'],
    [SPAWN, Infinity, 'front'], [SPAWN, '400', 'front'],
  ]) assert.equal(map.baseAt(x, y, layer), null);
});

test('edits remain deltas and regenerating the seed restores the untouched base', () => {
  const input = parameters(2026), map = generateMap(input), grid = createGrid();
  const x = map.west + 20 * CELL, y = map.ground(x);
  assert.ok(mine(grid, x, y, 'front', map.baseAt).ok);
  assert.ok(place(grid, x, y - CELL, 'stone', 'front', map.baseAt).ok);
  assert.equal(materialAt(grid, x, y, 'front', map.baseAt), null);
  const fresh = generateMap(JSON.parse(JSON.stringify(input))), freshGrid = createGrid();
  assert.deepEqual(profile(fresh), profile(map));
  assert.equal(materialAt(freshGrid, x, y, 'front', fresh.baseAt), 'dirt');
  assert.equal(materialAt(freshGrid, x, y - CELL, 'front', fresh.baseAt), null);
});
