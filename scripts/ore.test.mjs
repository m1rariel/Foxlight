import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { CELL, materialAt } from '../game/grid.js';
import { editBlock } from '../game/terrain.js';
import { SPAWN } from '../game/valley.js';
import { addStock, removeStock, stockCount, stockRoom } from '../game/inventory.js';

function approach(map) {
  // Find a vertical route through a chamber to an exposed mineral deposit.
  for (let i = 0; i < 50; i++) {
    const x = SPAWN + (i % 2 ? -(i + 1) / 2 : i / 2) * CELL + CELL / 2;
    for (let y = 28 * CELL; y < 49 * CELL; y += CELL)
      if (map.baseAt(x, y, 'front') === 'ore' &&
          !map.baseAt(x, y - CELL, 'front') && !map.baseAt(x, y - 2 * CELL, 'front'))
        return { x, y };
  }
  assert.fail('No shallow chamber with ore in its floor');
}

function swing(g, x, y) {
  tick(g, STEP, { block: { x, y } });
  for (let i = 0; i < Math.ceil(1 / STEP); i++) tick(g, STEP);
}

test('A pick opens a shaft into a cave, awards ore once and preserves the route across reloads', () => {
  for (const seed of [0, 876, 999999]) {
    const spec = { seed, size: 'small', generatorVersion: 2 };
    const g = createGame(undefined, 'fox', spec);
    const { x, y } = approach(g.map);
    g.h.x = x;
    g.h.y = g.map.ground(x);
    g.h.tool = 1;
    const top = g.h.y;
    for (let i = 0; i < 49 && g.h.y < y; i++) swing(g, x, g.h.y);
    assert.equal(g.h.y, y);
    const bag = g.bag.slice();
    addStock(g, 'ore', 999 - stockCount(g, 'ore'));
    const filler = stockRoom(g, 'wood');
    addStock(g, 'wood', filler);
    assert.equal(editBlock(g, { x, y }), null);
    assert.equal(materialAt(g.grid, x, y, 'front', g.map.baseAt), 'ore');
    removeStock(g, 'wood', filler);
    swing(g, x, y);
    assert.equal(stockCount(g, 'ore'), 1000);
    assert.deepEqual(g.pack.cells.filter(cell => cell?.item === 'ore').map(cell => cell.count), [999, 1]);
    assert.deepEqual(g.bag, bag);
    let restored = g;
    for (let i = 0; i < 2; i++) {
      restored = createGame(JSON.parse(JSON.stringify(snapshot(restored))));
      assert.equal(stockCount(restored, 'ore'), 1000);
      assert.equal(restored.h.y, g.h.y);
      for (let row = top; row <= y; row += CELL)
        assert.equal(materialAt(restored.grid, x, row, 'front', restored.map.baseAt), null);
      assert.equal(restored.map.baseAt(x, y, 'front'), 'ore');
      assert.equal(editBlock(restored, { x, y }), null);
    }
    const legacy = createGame(undefined, 'fox', { ...spec, generatorVersion: 1 });
    assert.equal(legacy.map.baseAt(x, y, 'front'), 'stone');
    assert.equal(legacy.map.baseAt(x, y - CELL, 'front'), 'stone');
  }
});
