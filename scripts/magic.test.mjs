import test from 'node:test';
import assert from 'node:assert/strict';
import { characters } from '../game/characters.js';
import { BEACON, ground, SPAWN } from '../game/valley.js';
import { createGame, promptFor, snapshot, STEP, tick } from '../game/world.js';

function advance(g, seconds, first = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++)
    tick(g, STEP, i === 0 ? first : {});
}

function place(g, x) {
  Object.assign(g.h, { x, y: ground(x) });
}

function interact(g) {
  advance(g, 0.5, { press: true, use: true });
}

function awaken() {
  const g = createGame();
  place(g, BEACON);
  g.bag = [1, 1, 1, 1];
  interact(g);
  assert.equal(g.knowsSpark, true);
  return g;
}

function castAt(g, x, y) {
  tick(g, STEP, { cast: { x, y } });
}

function castUp(g) {
  castAt(g, g.h.x, g.h.y - 100);
}

const reserves = (g) => [g.h.hp, g.h.mana, g.h.stamina];

test('Every hero learns Spark only after successfully lighting the beacon', () => {
  for (const { id } of characters) {
    const g = createGame(undefined, id);
    place(g, BEACON);
    g.bag = [1, 1, 0, 1];
    castUp(g);
    interact(g);
    castUp(g);
    assert.equal(g.knowsSpark, false);
    assert.equal(g.lit, false);
    assert.equal(g.sparks.length, 0);
    assert.deepEqual(g.bag, [1, 1, 0, 1]);
    assert.deepEqual(reserves(g), [100, 5, 5]);

    g.bag[2] = 1;
    interact(g);
    assert.equal(g.knowsSpark, true);
    assert.equal(g.h.species, id);
    assert.equal(g.lit, true);
    assert.ok(g.win > 0);
    assert.deepEqual(g.bag, [0, 0, 0, 0]);
    castUp(g);
    assert.equal(g.sparks.length, 1);
    assert.deepEqual(reserves(g), [100, 4, 5]);
  }
});

test('A legacy lit beacon teaches Spark on interaction without replay or material cost', () => {
  const original = { ...snapshot(createGame(undefined, 'cat')), x: BEACON, lit: true, bag: [0, 2, 0, 4] };
  delete original.knowsSpark;
  const g = createGame(original);
  assert.equal(g.knowsSpark, false);
  assert.equal(promptFor(g).label, 'Изучить Искру');
  castUp(g);
  assert.equal(g.sparks.length, 0);
  interact(g);
  assert.equal(g.knowsSpark, true);
  assert.equal(g.win, 0);
  assert.equal(g.sounds.includes('win'), false);
  assert.deepEqual(g.bag, original.bag);
  assert.match(g.toast, /Изучено заклинание Искра/);
  assert.equal(promptFor(g)?.type, 'studyFire');
  interact(g);
  assert.ok(g.knownRecipes.has('R157'));
  assert.equal(promptFor(g)?.type, 'beaconMenu');

  castUp(g);
  const reloaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(reloaded.h.species, 'cat');
  assert.equal(reloaded.knowsSpark, true);
  assert.deepEqual(reserves(reloaded), [100, 4, 5]);
  assert.equal(reloaded.sparks.length, 0);
  interact(reloaded);
  assert.equal(reloaded.openBeaconMenu, true);
  assert.equal(reloaded.win, 0);
  assert.deepEqual(reloaded.bag, original.bag);
  assert.equal(createGame({ ...original, lit: false, knowsSpark: true }).knowsSpark, false);
});

test('A Spark follows the cursor in a straight line and expires after 0.8 seconds', () => {
  const g = awaken();
  const x = g.h.x;
  const y = g.h.y - 16;
  castAt(g, x + 30, y - 40);
  advance(g, 0.4 - STEP);
  assert.equal(g.sparks.length, 1);
  const [spark] = g.sparks;
  assert.ok(Math.abs(spark.x - (x + 72)) < 1e-8);
  assert.ok(Math.abs(spark.y - (y - 96)) < 1e-8);
  assert.ok(Math.abs(Math.hypot(spark.dx, spark.dy) - 1) < 1e-8);
  advance(g, 0.4 - STEP);
  assert.equal(g.sparks.length, 1);
  tick(g, STEP);
  assert.equal(g.sparks.length, 0);
});

test('A Spark hits only the first slime and cannot pass through the ground', () => {
  const g = awaken();
  place(g, 300);
  const near = g.slimes[2];
  const far = g.slimes[3];
  // Place the farther slime first so iteration order cannot choose the target.
  Object.assign(near, { x: 350, home: 350, y: ground(350), phase: 0.1, hp: 1 });
  Object.assign(far, { x: 370, home: 370, y: ground(370), phase: 0.1 });
  g.slimes = [far, near];
  tick(g, 0.3, { cast: { x: 370, y: g.h.y - 16 } });
  assert.equal(near.hp, 0);
  assert.ok(near.respawn > 0);
  assert.equal(far.hp, 30);
  assert.equal(g.sparks.length, 0);
  assert.equal(g.bag[3], 1);
  assert.ok(g.texts.some(({ str }) => str === '-10'));
  assert.deepEqual(reserves(g), [100, 4, 5]);

  castAt(g, g.h.x, g.h.y + 100);
  assert.equal(g.sparks.length, 1);
  advance(g, 0.075);
  assert.equal(g.sparks.length, 0);
  assert.equal(far.hp, 30);

  castAt(g, far.x, far.y - 12);
  advance(g, 0.25);
  assert.equal(near.hp, 0);
  assert.equal(far.hp, 20);
  assert.equal(g.sparks.length, 0);
  assert.deepEqual(reserves(g), [100, 2, 5]);
});

test('Only mana is spent for Spark, a depleted cast is refused, and a dash still works', () => {
  const g = awaken();
  for (let i = 0; i < 5; i++) castUp(g);
  assert.equal(g.sparks.length, 5);
  assert.deepEqual(reserves(g), [100, 0, 5]);
  castUp(g);
  assert.equal(g.sparks.length, 5);
  assert.deepEqual(reserves(g), [100, 0, 5]);
  assert.match(g.toast, /Не хватает маны/);

  tick(g, STEP, { dash: true });
  assert.deepEqual(reserves(g), [100, 0, 4]);
  assert.ok(g.h.dash > 0);
});

test('Mana recovers in five-second intervals without restarting on the next cast', () => {
  const g = awaken();
  castUp(g);
  advance(g, 3 - STEP);
  castUp(g);
  advance(g, 2 - 2 * STEP);
  assert.equal(g.h.mana, 3);
  tick(g, STEP);
  assert.equal(g.h.mana, 4);
  advance(g, 5);
  assert.equal(g.h.mana, 5);
  advance(g, 5);
  assert.equal(g.h.mana, 5);

  castUp(g);
  place(g, 109);
  interact(g);
  assert.deepEqual(reserves(g), [100, 5, 5]);
  castUp(g);
  advance(g, 4.5);
  assert.equal(g.h.mana, 4);
});

test('Reload preserves the elapsed part of a five-second mana interval', () => {
  const g = awaken();
  castUp(g);
  advance(g, 4 - STEP);
  const saved = snapshot(g);
  const loaded = createGame(JSON.parse(JSON.stringify(saved)));
  advance(loaded, 1 - STEP);
  assert.equal(loaded.h.mana, 4);
  tick(loaded, STEP);
  assert.equal(loaded.h.mana, 5);
  for (const manaRecovery of [undefined, -1, 5, '4']) {
    const old = createGame({ ...saved, manaRecovery });
    advance(old, 1);
    assert.equal(old.h.mana, 4);
  }
});

test('Enemy damage spends health alone and respawn retains the hero and Spark knowledge', () => {
  const g = awaken();
  g.h.species = 'raccoon';
  Object.assign(g.h, { hp: 1, mana: 3, stamina: 2 });
  const slime = g.slimes[2];
  place(g, slime.x);
  Object.assign(slime,{phase:0.9,grounded:true,vy:0,y:ground(slime.x)});
  tick(g, STEP);
  assert.deepEqual(reserves(g), [0, 3, 2]);
  castUp(g);
  assert.equal(g.sparks.length, 0);
  assert.equal(snapshot(g).knowsSpark, true);
  advance(g, 1.3);
  assert.equal(g.h.x, SPAWN);
  assert.equal(g.h.species, 'raccoon');
  assert.equal(g.knowsSpark, true);
  castUp(g);
  assert.deepEqual(reserves(g), [100, 4, 5]);
});
