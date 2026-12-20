import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot, STEP, tick } from '../game/world.js';
import { BEACON, SPAWN } from '../game/valley.js';
import { CELL } from '../game/grid.js';
import { blocked } from '../game/terrain.js';
import { act, at, reload } from './route-actions.mjs';
import { checkVertical } from './vertical-routes.mjs';

function rebuiltStart(size, seed, generatorVersion) {
  const g = createGame(undefined, 'fox', { seed, size, generatorVersion });
  assert.equal(g.mapSpec?.size, size);
  assert.equal(g.h.x, SPAWN);
  assert.equal(g.map.biomeAt(g.h.x, g.h.y), 'valley');
  assert.ok(g.h.grounded && !blocked(g, g.h.x, g.h.y));
  const { x, y, hp } = g.h;
  for (let i = 0; i < 120; i++) tick(g, STEP);
  assert.equal(g.h.hp, hp);
  assert.equal(g.h.y, y);
  // Move one tile into the westbound route, leaving a gap beside it.
  act(g, x - CELL, y);
  act(g, x - 2 * CELL, y - CELL, 'dirt');
  const r = reload(g);
  assert.equal(at(r, x - CELL, y), null);
  assert.equal(at(r, x - 2 * CELL, y - CELL), 'dirt');
  assert.equal(r.dirt, 0);
  assert.equal(r.h.hp, hp);
  return JSON.parse(JSON.stringify(snapshot(r)));
}

function traverse(g, left, regions) {
  const pending = new Set(regions);
  for (let i = 0; i < 8000 && pending.size; i++) {
    tick(g, STEP, { left, right: !left, jump: g.h.grounded });
    assert.ok(g.h.hp > 0 && !g.respawn);
    if (g.h.grounded) pending.delete(g.map.biomeAt(g.h.x, g.h.y));
  }
  assert.deepEqual([...pending], []);
}

function checkBeacon(g) {
  for (let i = 0; i < 1800 && g.h.x < BEACON - CELL; i++)
    tick(g, STEP, { right: true, jump: g.h.grounded });
  for (let i = 0; i < 135; i++) tick(g, STEP);
  assert.equal(promptFor(g)?.type, 'beacon');
  tick(g, STEP, { press: true, use: true });
  for (let i = 0; i < 60; i++) tick(g, STEP);
  assert.equal(g.toast, 'Нужны все четыре ресурса');
}

for (const generatorVersion of [3, 4, 5, 6]) for (const size of ['small', 'medium', 'large']) {
  for (const seed of [0, 1, 42, 147, 999999]) {
    test('Routes after rebuilding and reloading: v' + generatorVersion + ' / ' + size + ' / ' + seed, () => {
      const saved = rebuiltStart(size, seed, generatorVersion);
      traverse(createGame(saved), true, ['mushroom', 'frost']);
      const east = createGame(saved);
      checkBeacon(east);
      traverse(reload(east), false, ['jungle', 'desert']);
      checkVertical(saved);
    });
  }
}
