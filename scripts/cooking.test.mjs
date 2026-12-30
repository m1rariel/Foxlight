import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { fixtureInfo, makeFixture } from '../game/craft.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { COOKING_XP, levelFor, MAX_XP } from '../game/professions.js';
import { healthLimit } from '../game/vitals.js';
import { surface, c } from '../game/art.js';
import { hud } from '../game/ui.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function kitchen(crops, spec) {
  const g = createGame(undefined, 'fox', spec);
  g.knownRecipes.add('R129');
  g.stations.push({item:'kitchen', x:232, y:208});
  if (crops) addStock(g, 'crop', crops);
  return g;
}

function cookingBar(g) {
  const screen = surface(512, 288);
  hud(screen, g, 0, {mode:'quest',skillsOpen:true});
  const start = 149 * 512 + 313;
  return screen.data.slice(start, start + 78).filter(pixel => pixel === c('ffcb62')).length;
}

const generated = {seed:42, size:'small', generatorVersion:7};
for (const spec of [undefined, generated]) {
  test('R129 grants practice only on cooking and the carried meal works after reload in ' + (spec ? 'v7' : 'valley'), () => {
    const g = kitchen(7, spec), app = {};
    const expected = structuredClone(g.professions);
    assert.equal(cookingBar(g), 0);
    assert.ok(fixtureInfo(g, 'soup').ready);
    editPack(g, app, 'craft');
    editPack(g, app, 'recipe:R129');
    assert.deepEqual(g.professions, expected);
    for (let i = 1; i <= 3; i++) {
      assert.ok(editPack(g, app, 'make:R129'));
      expected.cooking.xp += COOKING_XP;
      assert.deepEqual(g.professions, expected);
      assert.equal(stockCount(g, 'soup'), i);
      assert.equal(stockCount(g, 'crop'), 7 - i * 2);
    }
    const before = snapshot(g);
    assert.equal(editPack(g, app, 'make:R129'), false);
    assert.deepEqual(snapshot(g), before);
    const next = reload(g);
    assert.deepEqual(next.professions, expected);
    assert.equal(levelFor(next.professions.cooking.xp), 2);
    assert.equal(cookingBar(next), 39);
    next.h.x += 200;
    const bag = {};
    editPack(next, bag, 'cell:' + next.pack.cells.findIndex(cell => cell?.item === 'soup'));
    assert.ok(editPack(next, bag, 'consume'));
    assert.equal(stockCount(next, 'soup'), 2);
    assert.equal(healthLimit(next.h), 110);
    assert.equal(next.h.soupTime, 180);
    assert.deepEqual(next.professions, expected);
  });
}

test('unknown recipe, wrong or distant station and no space prevent cooking and practice', () => {
  const unknown = kitchen(2), wrong = kitchen(2), far = kitchen(2), full = kitchen(0);
  unknown.knownRecipes.delete('R129');
  wrong.stations.at(-1).item = 'alchemy';
  far.stations.at(-1).x += 200;
  full.pack.cells = Array.from({length:30}, () => ({item:'wood', count:999}));
  full.chests = [{id:1, x:240, y:208, slots:[{item:'crop', count:2}, ...Array(39).fill(null)]}];
  assert.equal(fixtureInfo(full, 'soup').missing, 0);
  for (const g of [unknown, wrong, far, full]) {
    const before = snapshot(g);
    assert.equal(makeFixture(g, 'soup'), false);
    assert.deepEqual(snapshot(g), before);
  }
});

test('level ten persists and cooking at the cap still yields soup', () => {
  const batches = MAX_XP / COOKING_XP;
  const g = kitchen(2 * (batches + 1), generated);
  for (let i = 0; i < batches; i++) assert.ok(makeFixture(g, 'soup'));
  const next = reload(g);
  assert.equal(levelFor(next.professions.cooking.xp), 10);
  assert.equal(cookingBar(next), 78);
  assert.ok(makeFixture(next, 'soup'));
  assert.equal(stockCount(next, 'soup'), batches + 1);
  assert.equal(next.professions.cooking.xp, MAX_XP);
});
