import { hold } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { CELL, materialAt, mine } from '../game/grid.js';
import { baseAt, blocked } from '../game/terrain.js';
import { renderer } from '../game/render.js';
import { ground, SPAWN } from '../game/valley.js';

const at = (g, x, y) => materialAt(g.grid, x, y, 'front', baseAt);

function advance(g, seconds, input = {}, observe = () => {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    tick(g, STEP, i ? { ...input, jump: false, block: undefined } : input);
    assert.equal(blocked(g, g.h.x, g.h.y), false, 'Hero must never overlap solid terrain');
    observe(g.h);
  }
}

function excavate(g, left, top, right, bottom) {
  for (let x = left; x < right; x += CELL)
    for (let y = top; y < bottom; y += CELL)
      assert.equal(mine(g.grid, x, y, 'front', baseAt).ok, true);
}

function enter(g, x, y) {
  const loaded = createGame({ ...snapshot(g), x, y });
  assert.equal(loaded.h.y, y);
  loaded.h.tool = 1;
  return loaded;
}

function edit(g, x, y, material) {
  if (material) hold(g,material); else g.h.tool=1;
  advance(g, material ? 0.9 : 1.45, { block: { x, y, place: !!material, material } });
}

function visible(app, x, y, width = 512, height = 288) {
  assert.ok(x - app.cam >= 0 && x - app.cam < width, 'Route must remain horizontally visible');
  assert.ok(y + app.viewTop >= 0 && y + app.viewTop < height, 'Route must remain vertically visible');
}

test('A mined tunnel collides with ceiling and wall; mining opens it and placing closes it again', () => {
  const setup = createGame();
  const left = 256, floor = 448, wall = 352;
  excavate(setup, left, floor - 3 * CELL, wall, floor);
  excavate(setup, wall + CELL, floor - 3 * CELL, 512, floor);
  const g = enter(setup, left + CELL / 2, floor);
  let highest = floor;
  advance(g, 0.9, { jump: true }, h => { highest = Math.min(highest, h.y); });
  assert.equal(highest, floor - CELL, 'A 48px tunnel allows only 16px of headroom');
  assert.equal(g.h.y, floor);
  assert.equal(g.h.grounded, true);
  advance(g, 1, { right: true });
  assert.equal(g.h.x, wall - 6);
  assert.equal(g.h.y, floor);

  // Both cells intersecting the standing hero must be removed through real pick actions.
  edit(g, wall, floor - CELL);
  edit(g, wall, floor - 2 * CELL);
  assert.equal(at(g, wall, floor - CELL), null);
  assert.equal(at(g, wall, floor - 2 * CELL), null);
  assert.equal(g.bag[1], 2);
  advance(g, 0.5, { right: true });
  assert.ok(g.h.x > wall + CELL);
  advance(g, 0.8, { left: true });
  advance(g, 0.2);
  assert.ok(g.h.x < wall - 6 && g.h.x > wall - 3 * CELL);
  edit(g, wall, floor - CELL, 'stone');
  assert.equal(at(g, wall, floor - CELL), 'stone');
  assert.equal(g.bag[1], 1);
  advance(g, 1, { right: true });
  assert.equal(g.h.x, wall - 6);
  assert.equal(g.h.grounded, true);
});

test('A fall through an excavated shaft lands on its grid floor without crossing it', () => {
  const setup = createGame();
  const x = SPAWN + CELL / 2, top = ground(x), bottom = 640;
  excavate(setup, 256, top, 272, bottom);
  const g = enter(setup, x, top);
  assert.equal(g.h.grounded, false);
  let fastest = 0;
  advance(g, 2, {}, h => { fastest = Math.max(fastest, h.vy); });
  assert.ok(fastest > 500, 'Exercise a sustained fall rather than a single step');
  assert.equal(g.h.y, bottom);
  assert.equal(g.h.vy, 0);
  assert.equal(g.h.grounded, true);
  advance(g, 0.5);
  assert.equal(g.h.y, bottom);
});

test('Digging down, exploring horizontally and jumping onto placed blocks returns to the surface with a two-axis camera', () => {
  const g = createGame();
  const shaft = SPAWN, x = shaft + CELL / 2, surface = ground(x), floor = 544;
  // Only the horizontal destination is prepared; the shaft is dug by the player below.
  excavate(g, shaft + CELL, floor - 3 * CELL, 736, floor);
  const draw = renderer(), app = { mode: 'play' };
  draw(g, app);
  const initialTop = app.viewTop;
  // Walk from spawn to the middle of its cell without teleporting the hero.
  advance(g, 0.08, { right: true });
  advance(g, 0.2);
  assert.ok(g.h.x - 6 >= shaft && g.h.x + 6 <= shaft + CELL);
  g.h.tool = 1;
  for (let y = surface; y < floor; y += CELL) {
    edit(g, x, y);
    assert.equal(at(g, x, y), null);
    assert.equal(g.h.y, y + CELL);
    assert.equal(g.h.grounded, true);
    draw(g, app);
    visible(app, x, g.h.y - 16);
    visible(app, x, g.h.y + CELL);
  }
  assert.ok(app.viewTop < initialTop - 200, 'Camera must reveal the deep route');
  const shaftCam = app.cam;
  advance(g, 2.5, { right: true });
  advance(g, 0.3);
  assert.ok(g.h.x > shaft + 300);
  assert.equal(g.h.y, floor);
  draw(g, app);
  assert.ok(app.cam > shaftCam + 250, 'Camera must follow travel along the underground tunnel');
  visible(app, g.h.x + 3 * CELL, floor - CELL);
  visible(app, g.h.x, g.h.y - 32);
  visible(app, g.h.x, g.h.y);

  advance(g, 3.5, { left: true });
  advance(g, 0.3);
  assert.equal(g.h.x, shaft + 6);
  draw(g, app);
  assert.ok(app.cam < shaftCam + 10);
  for (let y = floor; y > surface; y -= CELL) {
    const material = g.bag[1] > 0 ? 'stone' : 'dirt';
    const count = g.bag[1] + g.dirt;
    hold(g,material);
    advance(g, 0.9, { jump: true, block: { x, y: y - CELL, place: true, material } });
    assert.equal(at(g, x, y - CELL), material);
    assert.equal(g.bag[1] + g.dirt, count - 1);
    assert.equal(g.h.y, y - CELL, 'Jump and placement must create the next foothold');
    assert.equal(g.h.grounded, true);
    draw(g, app);
    visible(app, g.h.x, g.h.y - 32);
    visible(app, g.h.x, g.h.y);
  }
  assert.equal(g.h.y, surface);
  assert.equal(g.bag[1] + g.dirt, 0, 'Return uses exactly the blocks mined from the shaft');
  assert.ok(Math.abs(app.viewTop - initialTop) <= 1, 'Camera returns to its surface framing');
});
