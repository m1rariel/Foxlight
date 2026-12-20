import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, tick } from '../game/world.js';
import { SIZES, generateMap } from '../game/generator.js';
import { CELL } from '../game/grid.js';
import { openShaft, at, act, climb, reload, walkToColumn } from './route-actions.mjs';
import { renderer } from '../game/render.js';

const spec = (seed = 0, size = 'small') => ({ seed, size, generatorVersion: 3 });
const start = () => createGame(undefined, 'fox', spec());
function visible(g) {
  const app = { mode: 'play' };
  const b = renderer()(g, app, 512, 288);
  assert.ok(g.h.y + app.viewTop >= 32 && g.h.y + app.viewTop <= b.h);
  assert.ok(b.data.every(p => p >>> 24 === 255));
  return b;
}

test('All sizes reproduce surface boundaries, ice caves, crystals, deep deposits and floating secrets', () => {
  for (const [size, [width, height]] of Object.entries(SIZES)) for (const seed of [0, 147, 999999]) {
    const m = generateMap(spec(seed, size)), copy = generateMap(spec(seed, size));
    assert.equal(m.bottom - m.top, height * CELL);
    assert.equal(m.east - m.west, width * CELL);
    const seen = new Set();
    for (let x = m.west; x < m.east; x += CELL) {
      const surface = m.biomeAt(x, m.ground(x));
      assert.equal(copy.biomeAt(x, copy.ground(x)), surface);
      assert.equal(copy.ground(x), m.ground(x));
      seen.add(surface);
      if (surface === 'frost' && !seen.has('ice')) {
        for (let y = 26 * CELL; y < 54 * CELL; y += CELL)
          if (m.baseAt(x, y, 'front') === null && m.biomeAt(x, y) === 'frost') seen.add('ice');
      }
    }
    for (let x = -512; x < 1024; x += CELL) for (let y = m.top; y < 160 * CELL; y += CELL) {
      const material = m.baseAt(x, y, 'front');
      assert.equal(copy.baseAt(x, y, 'front'), material);
      assert.equal(copy.biomeAt(x, y), m.biomeAt(x, y));
      assert.equal(copy.secretAt(x, y), m.secretAt(x, y));
      if (m.secretAt(x, y)) {
        assert.equal(material, 'stone');
        seen.add('sky');
      }
      if (material === 'rareOre') seen.add(m.biomeAt(x, y));
      if (material === 'ore' && m.biomeAt(x, y) === 'crystal') seen.add('crystal');
    }
    assert.deepEqual(seen, new Set(['valley','mushroom','jungle','desert','frost','ice','sky','depths','crystal']));
  }
});

for (const [left, route] of [[true, ['valley','mushroom','frost']], [false, ['valley','jungle','desert']]]) {
  test('Walk, dig, build and revisit ' + route.join(' / '), () => {
    let g = start();
    const changes = [];
    for (const region of route) {
      for (let i = 0; i < 6000 && g.map.biomeAt(g.h.x,g.h.y) !== region; i++)
        tick(g, STEP, { left, right: !left, jump: g.h.grounded });
      if (region !== 'valley') for (let i = 0; i < 60; i++) tick(g, STEP, { left, right: !left, jump: g.h.grounded });
      for (let i = 0; i < 150; i++) tick(g, STEP);
      assert.equal(g.map.biomeAt(g.h.x,g.h.y), region);
      // Open the column underfoot before replacing its top block.
      const seam = Math.round(g.h.x / CELL) * CELL;
      for (let i = 0; i < 80 && Math.abs(g.h.x - seam) > 3; i++)
        tick(g, STEP, {left: g.h.x > seam, right: g.h.x < seam});
      const x = g.map.ground(seam) > g.h.y ? seam - CELL :
        g.map.ground(seam - CELL) > g.h.y ? seam : Math.floor(g.h.x / CELL) * CELL;
      const y = g.map.ground(x);
      act(g, x, y);
      assert.ok(g.dirt);
      act(g, x, y + CELL);
      act(g, x, y, 'dirt', g.h.y > y);
      changes.push([x,y]);
      g = reload(g);
      for (const [u,v] of changes) {
        assert.equal(at(g,u,v), 'dirt');
        assert.equal(at(g,u,v + CELL), null);
      }
    }
    for (let i = 0; i < 5500 && g.map.biomeAt(g.h.x,g.h.y) !== 'valley'; i++)
      tick(g, STEP, { left: !left, right: left, jump: g.h.grounded });
    assert.equal(g.map.biomeAt(g.h.x,g.h.y), 'valley');
    for (const [u,v] of changes) assert.equal(at(g,u,v + CELL), null);
  });
}

test('A shaft crosses the crystal caves, reaches rare ore and preserves the return through player blocks', () => {
  let g = start();
  const x = 488;
  walkToColumn(g, x);
  const surface = g.h.y;
  openShaft(g,x);
  let cave = false;
  while (g.h.y < 1584) {
    const y = g.h.y;
    if (g.map.biomeAt(x, y) === 'crystal' && !g.map.baseAt(x,y - CELL,'front')) cave = true;
    // Quarry both walls to have enough stone to bridge naturally empty chambers.
    for (const side of [x - CELL, x + CELL]) {
      if (at(g, side, y - CELL)) act(g, side, y - CELL);
      if (at(g, side, y)) act(g, side, y);
    }
    act(g, x, y);
    assert.ok(g.h.y > y);
  }
  assert.ok(cave && g.camY > 1000);
  assert.equal(at(g,x,g.h.y), 'rareOre');
  const before = g.rareOre;
  act(g, x, g.h.y);
  g = reload(g);
  assert.equal(g.rareOre, before + 1);
  assert.equal(at(g,x,1584), null);
  visible(g);
  while (g.h.y > surface) climb(g,x);
  assert.equal(reload(g).h.y, surface);
});

test('Mine a supply, build from the jungle into the sky, expose a hidden star and reload at altitude', () => {
  let g = start();
  const x = 1832;
  walkToColumn(g, x);
  for (let i = 0; i < 10; i++) {
    for (const dx of [-16,16,-32,32,0]) act(g,x + dx,g.h.y);
  }
  while (g.h.y > -224) {
    const ceiling = g.h.y - 3 * CELL;
    if (at(g,x,ceiling)) act(g,x,ceiling);
    if (at(g,x,ceiling - CELL)) act(g,x,ceiling - CELL);
    climb(g,x);
  }
  assert.ok(g.camY < -224);
  assert.ok(g.map.secretAt(x,-176));
  // Clear the tower to reveal the backing again.
  for (let i = 0; i < 4; i++) act(g,x,g.h.y);
  g = reload(g);
  assert.equal(at(g,x,-176),null);
  assert.ok(g.map.secretAt(x,-176));
  visible(g);
});
