import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, hop, snapshot } from '../game/world.js';
import { CELL, mine, place } from '../game/grid.js';
import { editBlock, blocked } from '../game/terrain.js';

const feet = m => m.y - hop(m);
function advance(g, seconds) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) tick(g, STEP);
}
function setup(depth = 256) {
  const g = createGame();
  const m = g.slimes[2];
  Object.assign(m, { x: 360, home: 360, y: 208, phase: 0.1, vy: 0, grounded: true, dir: 0 });
  g.slimes = [m];
  g.h.x = 256;
  for (let x = 320; x < 400; x += CELL)
    for (let y = 208; y < depth; y += CELL) mine(g.grid, x, y, 'front', g.map.baseAt);
  return { g, m };
}

test('The final support cell removed by the pick starts a fall and the shaft floor stops it', () => {
  const { g, m } = setup();
  place(g.grid, 352, 208, 'dirt', 'front', g.map.baseAt);
  advance(g, 0.2);
  assert.equal(feet(m), 208);
  assert.equal(m.grounded, true);
  g.h.x = 330;
  assert.ok(editBlock(g, { x: 352, y: 208 }));
  tick(g, STEP);
  assert.ok(feet(m) > 208);
  g.h.x = 256;
  advance(g, 0.55);
  assert.equal(feet(m), 256);
  assert.equal(m.grounded, true);
  assert.equal(blocked(g, m.x, feet(m), 12, 17), false);
});

test('A back wall cannot hold a slime over an open shaft', () => {
  const { g, m } = setup();
  advance(g, 0.65);
  assert.equal(feet(m), 256);
});

test('A fast knock cannot tunnel through either shaft wall', () => {
  for (const dir of [-1, 1]) {
    const { g, m } = setup();
    m.y = 256;
    m.knock = dir * 10000;
    tick(g, STEP);
    assert.equal(m.x, dir > 0 ? 388 : 332);
    assert.equal(blocked(g, m.x, feet(m), 12, 17), false);
  }
});

test('A fast fall cannot tunnel through the floor or the world bottom', () => {
  for (const depth of [256, 1024]) {
    const { g, m } = setup(depth);
    m.vy = 200000;
    tick(g, STEP);
    assert.equal(feet(m), depth);
    assert.equal(m.vy, 0);
  }
});

test('Respawning above an excavated home falls again, and reload uses the edited grid', () => {
  const { g, m } = setup();
  m.respawn = STEP;
  m.vy = 9999;
  advance(g, 0.65);
  assert.equal(feet(m), 256);
  const save = snapshot(g);
  save.slimes = Array(8).fill(0);
  const loaded = createGame(save);
  const original = loaded.slimes[2];
  advance(loaded, 0.65);
  assert.ok(feet(original) > 208);
});

test('Ordinary hops keep the existing height and return to solid ground', () => {
  const g = createGame();
  const m = g.slimes[2];
  g.slimes = [m];
  Object.assign(m, { phase: 0.9, vy: 0, grounded: true, y: 208, dir: 0 });
  advance(g, 0.27);
  assert.ok(Math.abs(feet(m) - 190) < 0.02);
  advance(g, 0.3);
  assert.equal(feet(m), 208);
  assert.equal(m.grounded, true);
});

test('Repeated jumps in the shaft remain finite across the apex', () => {
  const { g, m } = setup();
  for (let i = 0; i < 1000; i++) {
    tick(g, STEP);
    assert.ok(Number.isFinite(m.y));
    assert.ok(feet(m) <= 256);
    assert.equal(blocked(g, m.x, feet(m), 12, 17), false);
  }
});
