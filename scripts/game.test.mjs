import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, snapshot, ready, growth, STEP } from '../game/world.js';
import { ground, SPAWN, BEACON } from '../game/valley.js';
import { newBeaconRoute, stepBeaconRoute } from './beacon-route.mjs';
import { itemCount } from '../game/catalog.js';
import { addStock, removeStock, stockCount, stockRoom } from '../game/inventory.js';
import { renderer } from '../game/render.js';

function advance(g, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++)
    tick(g, STEP, i ? { ...input, press: false, jump: false } : input);
}
test('An ordinary jump reaches a platform, dropping through it lands on solid ground', () => {
  let g = createGame(),
    h = g.h;
  h.x = 558;
  h.y = ground(h.x);
  advance(g, 0.86, { jump: true });
  assert.equal(h.y, 165);
  assert.ok(h.grounded);
  advance(g, 0.54, { down: true });
  assert.equal(h.y, ground(h.x));
});
test('A swing telegraphs, strikes once and has no reach behind the player', () => {
  let g = createGame(),
    h = g.h,
    m = g.slimes[2];
  h.x = 317;
  m.phase = 0.05;
  m.x = h.x + 37;
  advance(g, 0.15, { press: true, attack: true });
  assert.equal(m.hp, 30);
  assert.ok(g.effects.some((f) => f.id === 'slash'));
  advance(g, 0.35);
  assert.equal(m.hp, 20);
  assert.ok(m.x > 354);
  advance(g, 0.15);
  h.face = -1;
  advance(g, 0.4, { press: true, attack: true });
  assert.equal(m.hp, 20);
});
test('Crops survive save/load and a held interact button does not immediately replant', () => {
  let g = createGame();
  g.h.x = 201;
  advance(g, 0.55, { press: true, use: true });
  const oldBag = [4, 2, 3, 7, 0, 13];
  const oldSave = { ...snapshot(g), version: 1, bag: oldBag };
  g = createGame(JSON.parse(JSON.stringify(oldSave)));
  assert.equal(g.used, true);
  assert.deepEqual(g.bag, oldBag);
  assert.deepEqual(['crop', 'stone', 'wood', 'spark'].map((id) => itemCount(g.bag, id)), [4, 2, 3, 7]);
  advance(g, 9.1);
  advance(g, 0.5, { press: true, use: true });
  assert.ok(g.texts.some(({ str }) => str === '+1 Урожай'));
  advance(g, 0.5, { use: true });
  assert.deepEqual(g.bag, [5, 2, 3, 7, 0, 13]);
  assert.equal(g.crops[1], -1);
  assert.equal(g.fruit, 3);
});
test('Harvesting fills one stack and starts another, including apples above the old cap', () => {
  const save = snapshot(createGame());
  for (const crop of [998, 999]) {
    const g = createGame({
      ...save,
      x: 201,
      crops: [-1, growth, -1],
    });
    addStock(g, 'crop', crop);
    const apples = crop === 998 ? 99 : 999;
    addStock(g, 'apple', apples - stockCount(g, 'apple'));
    advance(g, 0.5, { press: true, use: true });
    assert.equal(stockCount(g, 'crop'), crop + 1);
    assert.equal(g.crops[1], -1);
    assert.equal(stockCount(g, 'apple'), apples + 1);
    assert.ok(g.texts.some(({ str }) => str === '+1 Урожай'));
  }
});
test('Harvesting saves the ripe crop until both rewards fit', () => {
  const g = createGame({
    ...snapshot(createGame()),
    x: 201,
    crops: [-1, growth, -1],
    cropKeys: [null, 'ripe-crop', null],
  });
  addStock(g, 'crop', 999);
  addStock(g, 'apple', 999 - stockCount(g, 'apple'));
  addStock(g, 'wood', stockRoom(g, 'wood') - 999);
  advance(g, 0.5, { press: true, use: true });
  assert.equal(g.crops[1], growth);
  assert.equal(g.cropKeys[1], 'ripe-crop');
  assert.equal(stockCount(g, 'crop'), 999);
  assert.equal(stockCount(g, 'apple'), 999);
  assert.equal(g.professions.farming.xp, 0);
  assert.equal(g.toast, 'В рюкзаке нет места');

  removeStock(g, 'wood', 999);
  advance(g, 0.15);
  advance(g, 0.5, { press: true, use: true });
  assert.equal(g.crops[1], -1);
  assert.equal(g.cropKeys[1], null);
  assert.equal(stockCount(g, 'crop'), 1000);
  assert.equal(stockCount(g, 'apple'), 1000);
  assert.equal(g.professions.farming.xp, 5);
});
test('Damage, invulnerability window, revival and resources', () => {
  const g = createGame(),
    m = g.slimes[2];
  g.h.x = m.x;
  Object.assign(m,{phase:0.9,grounded:true,vy:0,y:ground(m.x)});
  g.h.hp = 24;
  g.bag[0] = 1;
  tick(g, STEP);
  assert.equal(g.h.hp, 12);
  advance(g, 0.2);
  assert.equal(g.h.hp, 12);
  // Stay clear of body damage until the next attacking jump.
  g.h.x=434;
  advance(g, 1.55);
  for(let i=0;i<12 && m.phase<.9-STEP;i++) tick(g,STEP);
  Object.assign(g.h, {x:m.x,y:ground(m.x),vx:0,vy:0,knock:0});
  assert.equal(g.h.inv,0);
  advance(g, 1.36);
  assert.equal(g.h.hp, 100);
  assert.equal(g.h.x, SPAWN);
  assert.equal(g.bag[0], 1);
});
test('The recorded test route completes the beacon quest using real actions and PixelFX', () => {
  const d = newBeaconRoute(),
    r = renderer(),
    ids = new Set(),
    poses = new Set();
  let beforeIgnition;
  while (!d.done && d.frames < 4000) {
    stepBeaconRoute(d);
    const g = d.world;
    if (!g.lit && ready(g)) beforeIgnition = g.bag.slice();
    if (!g.h.grounded) poses.add('jump');
    if (Math.abs(g.h.vx) > 80) poses.add('run');
    if (g.h.action) poses.add(g.h.action.tool);
    for (const f of g.effects) ids.add(f.id);
    if (!(d.frames % 20)) r(g, { mode: 'play', px: -1, py: -1 });
  }
  assert.ok(d.done && d.world.lit);
  assert.deepEqual(beforeIgnition, [1, 1, 1, 1]);
  assert.deepEqual(d.world.bag, [0, 0, 0, 0]);
  for (const key of ['jump', 'run', 0, 1, 2, 3]) assert.ok(poses.has(key));
  for (const id of ['slash', 'hit', 'poof', 'loot', 'chip']) assert.ok(ids.has(id));
  assert.equal(createGame(snapshot(d.world)).lit, true);
});
function useBeacon(g) {
  g.h.x = BEACON;
  g.h.y = ground(BEACON);
  advance(g, 0.5, { press: true, use: true });
}
test('The beacon spends one of each valley resource once, even with extra bag slots', () => {
  for (const extra of [[], [0, 12, 0]]) {
    const original = { ...snapshot(createGame()), bag: [2, 3, 4, 5, ...extra] };
    const g = createGame(JSON.parse(JSON.stringify(original)));
    const remaining = [1, 2, 3, 4, ...extra];
    assert.equal(ready(g), true);
    useBeacon(g);
    assert.equal(g.lit, true);
    assert.ok(g.win > 0);
    assert.deepEqual(g.bag, remaining);

    useBeacon(g);
    assert.deepEqual(g.bag, remaining);
    assert.equal(g.sounds.filter((id) => id === 'win').length, 1);

    const loaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.equal(loaded.lit, true);
    assert.deepEqual(loaded.bag, remaining);
    useBeacon(loaded);
    advance(loaded, 6);
    assert.equal(loaded.lit, true);
    assert.deepEqual(loaded.bag, remaining);
    assert.ok(!loaded.sounds.includes('win'));
  }
});
test('No missing required resource can be replaced by other items or categories', () => {
  for (let missing = 0; missing < 4; missing++) {
    const g = createGame();
    g.bag = [1, 1, 1, 1, 99, 99];
    g.bag[missing] = 0;
    g.inventory = { relics: [1], plants: [99], materials: [99] };
    const before = g.bag.slice();
    const loaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
    for (const world of [g, loaded]) {
      assert.equal(ready(world), false);
      useBeacon(world);
      assert.equal(world.lit, false);
      assert.equal(world.win, 0);
      assert.deepEqual(world.bag, before);
      assert.ok(!world.sounds.includes('win'));
    }
  }
});
test('The beacon requires a full unit in each required bag slot', () => {
  for (const bag of [[], [1, 1, 1], [1, , 1, 1], [1, 0.5, 1, 1], [1, 1, 1, NaN]]) {
    const g = createGame();
    g.bag = bag;
    assert.equal(ready(g), false);
    useBeacon(g);
    assert.equal(g.lit, false);
  }
});
