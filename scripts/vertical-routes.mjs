import assert from 'node:assert/strict';
import { createGame, STEP, tick } from '../game/world.js';
import { CELL } from '../game/grid.js';
import { openShaft, act, at, climb, reload, walkToColumn } from './route-actions.mjs';

const alive = g => assert.ok(g.h.hp > 0 && !g.respawn, 'The route must keep the original hero alive');
function checkpoint(g) {
  alive(g);
  const next = reload(g);
  assert.deepEqual([next.mapSpec, next.bag, next.dirt, next.ore, next.rareOre, next.h.hp],
    [g.mapSpec, g.bag, g.dirt, g.ore, g.rareOre, g.h.hp]);
  return next;
}

function underground(saved) {
  let g = createGame(saved);
  assert.ok(g.used);
  let x = 488;
  // Sparse networks may miss a fixed shaft. Walk to a column above an
  // actual chamber, then mine every step of the route from the surface.
  if (g.map.tunnels) {
    const candidates = [];
    for (; x<1600; x+=CELL) {
      let chamber = false;
      for (let y=30; y<79; y++) if (g.map.tunnels(x>>4,y)) chamber = true;
      if (chamber) candidates.push(x);
    }
    assert.ok(candidates.length);
    const clearance = u => Math.min(...g.slimes.map(m=>Math.abs(m.home-u)));
    x = candidates.find(u=>clearance(u)>115) ?? candidates.sort((a,b)=>clearance(b)-clearance(a))[0];
  }
  walkToColumn(g, x);
  const surface = g.h.y;
  openShaft(g,x);
  let crystal = false;
  for (let steps = 0; steps < 120 && g.map.biomeAt(g.h.x, g.h.y) !== 'depths'; steps++) {
    const y = g.h.y;
    if (g.map.biomeAt(g.h.x, y) === 'crystal' && g.map.baseAt(x, y - CELL, 'front') === null) {
      crystal = true;
      g = checkpoint(g);
    }
    // Deep chambers can take longer than one swing to cross in free fall.
    if (!g.h.grounded) {
      for (let i=0;i<240 && !g.h.grounded;i++) tick(g,STEP);
      assert.ok(g.h.grounded);
      continue;
    }
    // Recover building material beside the shaft before opening its floor.
    for (const side of [x - CELL, x + CELL]) {
      if (at(g, side, y - CELL)) act(g, side, y - CELL);
      if (at(g, side, y)) act(g, side, y);
    }
    act(g, x, y);
    alive(g);
    assert.ok(g.h.y > y, 'Mining the floor must advance the shaft');
  }
  assert.ok(crystal, 'The hero must enter a natural crystal chamber');
  assert.equal(g.map.biomeAt(g.h.x, g.h.y), 'depths');
  g = checkpoint(g);
  const depth = g.h.y;
  act(g, x, depth);
  assert.ok(g.h.y > depth);
  for (let steps = 0; steps < 150 && g.h.y > surface; steps++) {
    climb(g, x);
    alive(g);
  }
  assert.equal(g.h.y, surface);
  assert.equal(g.map.biomeAt(g.h.x, g.h.y), 'valley');
  return checkpoint(g);
}

function skyIsland(saved) {
  let g = createGame(saved);
  assert.ok(g.used);
  // Mine one tower column through an island, preserving the adjacent natural
  // landing rather than only testing altitude.
  const x = 488;
  let landing;
  for (let y = -CELL; y >= g.map.top && !landing; y -= CELL) {
    for (const side of [x - CELL, x + CELL]) {
      if (g.map.baseAt(side, y, 'front') && !g.map.baseAt(side, y - CELL, 'front')) {
        landing = { x: side, y };
        break;
      }
    }
  }
  assert.ok(landing, 'A natural island must exist near the valley');
  walkToColumn(g, x);
  const surface = g.h.y;
  openShaft(g,x);
  // Mine actual terrain for building supplies; never inject inventory.
  for (let row = 3; row < 14; row++) {
    const y = g.h.y;
    for (const dx of [-CELL, CELL, -2 * CELL, 2 * CELL, 0])
      if (at(g, x + dx, y)) act(g, x + dx, y);
    alive(g);
  }
  // The last swing can break into a tall chamber. Finish falling before
  // choosing the first construction cell or serializing the standing pose.
  for (let i=0; i<480 && !g.h.grounded; i++) tick(g, STEP);
  assert.ok(g.h.grounded);
  g = checkpoint(g);
  for (let steps = 0; steps < 150 && g.h.y > landing.y; steps++) {
    for (const y of [g.h.y - 3 * CELL, g.h.y - 4 * CELL])
      if (at(g, x, y)) act(g, x, y);
    climb(g, x);
    alive(g);
  }
  assert.equal(g.h.y, landing.y);
  g = checkpoint(g);
  const left = landing.x < x;
  for (let steps = 0; steps < 200 && Math.abs(g.h.x - landing.x) > CELL / 2; steps++)
    tick(g, STEP, { left, right: !left });
  for (let steps = 0; steps < 130; steps++) tick(g, STEP);
  alive(g);
  assert.equal(g.map.biomeAt(g.h.x, g.h.y), 'sky');
  assert.ok(g.h.grounded && g.h.y === landing.y, 'Reach the island on solid terrain');
  assert.ok(g.map.baseAt(g.h.x, g.h.y, 'front'), 'The landing must be natural island terrain');
  g = checkpoint(g);
  const previous = g.h.x;
  for (let steps = 0; steps < 10; steps++) tick(g, STEP, { left, right: !left });
  alive(g);
  assert.ok(left ? g.h.x < previous : g.h.x > previous, 'Continue across the island after loading');
  assert.ok(g.h.grounded && g.h.y === landing.y && g.map.baseAt(g.h.x, g.h.y, 'front'),
    'Continuation must remain on the natural island');
  assert.ok(g.h.y < surface);
  return g;
}

export function checkVertical(saved) {
  underground(saved);
  skyIsland(saved);
}
