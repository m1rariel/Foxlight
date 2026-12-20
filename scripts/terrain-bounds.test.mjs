import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { ground, WEST, EAST } from '../game/valley.js';
import { CELL, mine } from '../game/grid.js';
import { baseAt, WORLD_BOTTOM, blocked } from '../game/terrain.js';
import { renderer } from '../game/render.js';

test('Both edges keep hero and shaken camera inside the valley after resize', () => {
  const draw = renderer(), app = { mode: 'play' };
  for (const left of [true, false]) {
    const x = left ? WEST + 12 : EAST - 12;
    const g = createGame({ ...snapshot(createGame()), x, y: ground(x) });
    for (let i = 0; i < 100; i++) tick(g, STEP, { left, right: !left });
    assert.equal(g.h.x, x);
    for (const width of [512, 699, 1024]) {
      g.shake = 0.13;
      g.t = (left ? 1.5 : 0.5) * Math.PI / 127;
      draw(g, app, width, 320);
      assert.equal(app.cam, left ? WEST : EAST - width);
    }
  }
});

test('A full shaft cannot outrun the camera or drop the hero past the floor', () => {
  const draw = renderer(), app = { mode: 'play' };
  const g = createGame();
  g.h.x += CELL / 2;
  for (let y = g.h.y; y < WORLD_BOTTOM; y += CELL)
    assert.ok(mine(g.grid, g.h.x, y, 'front', baseAt).ok);
  for (let i = 0; i < 230; i++) {
    tick(g, STEP);
    assert.ok(g.h.y - g.camY <= 288 && g.h.y - g.camY >= 32);
    assert.ok(g.camY >= 0 && g.camY <= WORLD_BOTTOM - 288);
  }
  assert.equal(g.h.y, WORLD_BOTTOM);
  assert.ok(g.h.grounded && !blocked(g, g.h.x, g.h.y));
  for (const height of [288, 384]) {
    const b = draw(g, app, 512, height);
    assert.equal(height - app.viewTop, WORLD_BOTTOM);
    assert.ok(app.hits.every(hit => hit.y + hit.h <= height - 48));
    assert.ok(b.data.every(pixel => pixel >>> 24 === 255));
  }
  const reloaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(reloaded.h.y, WORLD_BOTTOM);
  assert.equal(reloaded.camY, WORLD_BOTTOM - 288);
});

test('Generated worlds stop the hero and resized camera at both banks and the floor', () => {
  const draw = renderer(), app = { mode: 'play' };
  for (const [size, width, height] of [['small',1200,500], ['medium',2400,900], ['large',4800,1800]]) {
    const base = createGame(undefined, 'fox', { seed: 754, size, generatorVersion: 2 });
    const { west, east, bottom, ground, baseAt } = base.map;
    assert.equal(east - west, width * CELL);
    assert.equal(bottom, height * CELL);
    for (const left of [true, false]) {
      const x = left ? west + 12 : east - 12;
      const edge = createGame({ ...snapshot(base), x, y: ground(x) });
      for (let i = 0; i < 80; i++) tick(edge, STEP, { left, right: !left });
      assert.equal(edge.h.x, x);
      for (const w of [512, 1024]) {
        draw(edge, app, w, 320);
        assert.equal(app.cam, left ? west : east - w);
      }
    }
    const x = west + CELL * 10 + CELL / 2;
    for (let y = bottom - CELL * 3; y < bottom; y += CELL)
      mine(base.grid, x, y, 'front', baseAt);
    const deep = createGame({ ...snapshot(base), x, y: bottom - CELL });
    for (let i = 0; i < 60; i++) tick(deep, STEP);
    assert.equal(deep.h.y, bottom);
    assert.ok(deep.h.grounded);
    draw(deep, app, 640, 384);
    assert.equal(384 - app.viewTop, bottom);
  }
});
