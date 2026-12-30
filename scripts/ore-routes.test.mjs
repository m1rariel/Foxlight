import { equipForVein } from './ore-loadout.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { generateMap, SIZES } from '../game/generator.js';
import { ORES } from '../game/ore-veins.js';
import { CELL, mine } from '../game/grid.js';
import { createGame, snapshot } from '../game/world.js';
import { stockCount } from '../game/inventory.js';
import { blockTarget, blocked } from '../game/terrain.js';
import { paintVein, metalColors } from '../game/workshop-art.js';
import { act, at, reload } from './route-actions.mjs';

// A local mining fixture, explicitly not a traversal from the surface. Prefer
// an existing two-cell cave face; record any excavation needed for the rest.
function approaches(map) {
  const found = new Map();
  for (let radius = 0; radius < 600; radius++) {
    for (const x of new Set([256 - radius * CELL, 256 + radius * CELL])) {
      if (x < map.west + CELL || x >= map.east - CELL) continue;
      for (let y = 2 * CELL; y < 150 * CELL; y += CELL) {
        const id = map.baseAt(x, y, 'front');
        if (!ORES.includes(id) || found.get(id)?.clear.length === 0) continue;
        for (const dx of [-CELL, CELL]) {
          const side = x + dx;
          if (!map.baseAt(side, y + CELL, 'front')) continue;
          const clear = [y - CELL, y].filter(row => map.baseAt(side, row, 'front'));
          if (!found.has(id) || clear.length < found.get(id).clear.length)
            found.set(id, { x, y, side, clear });
        }
      }
    }
    if (found.size === ORES.length && [...found.values()].every(p => !p.clear.length)) break;
  }
  return found;
}

for (const size of Object.keys(SIZES)) for (const seed of [0, 1, 42, 999999]) {
  test(`v7 local approaches, own drops and reload: ${size}/${seed}`, () => {
    const parameters = { size, seed, generatorVersion: 7 };
    const map = generateMap(parameters), targets = approaches(map);
    assert.equal(targets.size, ORES.length);
    for (const [id, { x, y, side, clear }] of targets) {
      const fixture = createGame(undefined, 'fox', parameters);
      // Preserve this distinction: clearing and positioning prepare a fixture;
      // only the final swing and reload exercise real gameplay input.
      for (const row of clear) assert.ok(mine(fixture.grid, side, row, 'front', map.baseAt).ok);
      const g = createGame({ ...snapshot(fixture), x: side + CELL / 2, y: y + CELL });
      equipForVein(g,id);
      assert.equal(blocked(g, g.h.x, g.h.y), false);
      assert.ok(g.h.grounded);
      assert.ok(blockTarget(g, { x, y }).ok, `${id} has a clear mining approach`);
      assert.equal(stockCount(g, id), 0);
      act(g, x, y);
      assert.equal(stockCount(g, id), 1);
      assert.equal(at(g, x, y), null);
      const next = reload(g);
      assert.deepEqual(next.mapSpec, parameters);
      assert.equal(stockCount(next, id), 1);
      assert.equal(at(next, x, y), null);
      assert.equal(next.map.baseAt(x, y, 'front'), id);
    }
  });
}

test('ore inclusion silhouettes and colour ramps differ independently', () => {
  const silhouettes = new Set(), palettes = new Set();
  for (const id of ORES) {
    const calls = [];
    paintVein({ stamp: (...args) => calls.push(args) }, 0, 0, id, false);
    assert.equal(calls.length, 2, `${id}: shadow and inclusion`);
    const [, , pattern, palette] = calls[1];
    assert.equal(palette, metalColors[id]);
    const mask = pattern.map(row => row.replace(/[LMD]/g, '#')).join('\n');
    assert.match(mask, /#/);
    silhouettes.add(mask);
    palettes.add(JSON.stringify(palette));
  }
  assert.equal(silhouettes.size, ORES.length);
  assert.equal(palettes.size, ORES.length);
});

test('sampled v1–7 geology stays fixed for existing save deltas', () => {
  // Captured from the pre-#179 implementation, small/42: both layers, every
  // seventh column and eleventh row, including sky and the full world depth.
  const digests = [
    '26a45d08127d2a31da78adc49d3a84f20d97e51717f4c57dc27ab08e829e3230',
    '852703b560ae86f1d9a2ef48c05b0cef3c23f99d816a84d0e8d0ad117740af40',
    '0164f1e3a2075e26d073421736a0e67b4bea422e68a9a757b865dde122749c06',
    '1d1d6f2dcef1b566c29315bf7e6fc5bbbcd0b8cc88b26c612ce40382a6c7af1e',
    'c72367e6d0f69db89fe491dddf39390a3406934091d7129093d716df42d3c5ad',
    'e10a48cb39cbf5af3f1a844511e4bfa248d2ce2f91b7b29455c7f31c761c1e12',
    '437fa0ec4f97bfb83358e5aec1e4b250a1cdd83224e766203b47b2175f214767',
  ];
  for (let version = 1; version <= 7; version++) {
    const map = generateMap({ size: 'small', seed: 42, generatorVersion: version });
    const hash = createHash('sha256');
    for (let x = map.west; x < map.east; x += 7 * CELL)
      for (let y = map.top; y < map.bottom; y += 11 * CELL)
        hash.update(`${map.ground(x)}:${map.baseAt(x, y, 'front')}:${map.baseAt(x, y, 'back')};`);
    assert.equal(hash.digest('hex'), digests[version - 1], `v${version} save base`);
  }
});
