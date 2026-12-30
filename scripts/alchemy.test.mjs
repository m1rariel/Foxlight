import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { fixtureInfo, makeFixture } from '../game/craft.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { ALCHEMY_XP, levelFor, MAX_XP } from '../game/professions.js';
import { surface, c } from '../game/art.js';
import { hud } from '../game/ui.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function setup(generated = false, n = 1) {
  const g = createGame(undefined, 'fox', generated ? {seed:42, size:'small', generatorVersion:7} : undefined);
  g.knownRecipes.add('R124');
  g.stations.push({item:'alchemy', x:280, y:208});
  if (n) {
    addStock(g, 'vial', n);
    addStock(g, 'berry', n * 2);
  }
  return g;
}

function bar(g) {
  const screen = surface(512, 288);
  hud(screen, g, 0, {mode:'quest',skillsOpen:true});
  const start = 149 * 512 + 217;
  return screen.data.slice(start, start + 78).filter(pixel => pixel === c('ffcb62')).length;
}

for (const generated of [false, true]) {
  test('R124 grants practice once, persists and shows partial progress in ' + (generated ? 'v7' : 'valley'), () => {
    const g = setup(generated, 3), app = {};
    const expected = structuredClone(g.professions);
    assert.equal(bar(g), 0);
    assert.ok(fixtureInfo(g, 'healingPotion').ready);
    editPack(g, app, 'craft');
    editPack(g, app, 'recipe:R124');
    assert.deepEqual(g.professions, expected);
    for (let i = 1; i <= 3; i++) {
      assert.ok(editPack(g, app, 'make:R124'));
      expected.alchemy.xp += ALCHEMY_XP;
      assert.deepEqual(g.professions, expected);
      assert.equal(stockCount(g, 'healingPotion'), i);
      assert.equal(stockCount(g, 'berry'), 6 - 2 * i);
      assert.equal(stockCount(g, 'vial'), 3 - i);
    }
    assert.equal(editPack(g, app, 'make:R124'), false);
    const next = reload(g);
    assert.deepEqual(next.professions, expected);
    assert.equal(levelFor(next.professions.alchemy.xp), 2);
    assert.equal(bar(next), 39);
    next.h.hp = 70;
    const bag = {};
    editPack(next, bag, 'cell:' + next.pack.cells.findIndex(cell => cell?.item === 'healingPotion'));
    assert.ok(editPack(next, bag, 'consume'));
    assert.deepEqual(next.professions, expected);
  });
}

test('incomplete ingredients, unknown recipe, distant table and full pack preserve stocks and practice', () => {
  const berry = setup(false, 0), vial = setup(false, 0);
  addStock(berry, 'berry', 1);
  addStock(berry, 'vial', 1);
  addStock(vial, 'berry', 2);
  const unknown = setup(), far = setup(), full = setup(false, 0);
  unknown.knownRecipes.delete('R124');
  far.stations.at(-1).x += 200;
  full.pack.cells = Array.from({length:30}, () => ({item:'wood', count:999}));
  full.chests = [{id:1, x:240, y:208, slots:[{item:'berry', count:2}, {item:'vial', count:1}, ...Array(38).fill(null)]}];
  for (const g of [berry, vial, unknown, far, full]) {
    const before = snapshot(g);
    assert.equal(makeFixture(g, 'healingPotion'), false);
    assert.deepEqual(snapshot(g), before);
  }
});

test('a vial made in a furnace gives no alchemy practice', () => {
  const g = setup(false, 0);
  g.knownRecipes.add('R033');
  g.stations.push({item:'furnace', x:232, y:208});
  addStock(g, 'glass', 1);
  addStock(g, 'wood', 1);
  assert.ok(makeFixture(g, 'vial'));
  assert.equal(g.professions.alchemy.xp, 0);
});

test('level ten persists and brewing still delivers potions at the cap', () => {
  const batches = MAX_XP / ALCHEMY_XP;
  const g = setup(true, batches + 1);
  for (let i = 0; i < batches; i++) assert.ok(makeFixture(g, 'healingPotion'));
  const next = reload(g);
  assert.equal(levelFor(next.professions.alchemy.xp), 10);
  assert.equal(bar(next), 78);
  assert.ok(makeFixture(next, 'healingPotion'));
  assert.equal(stockCount(next, 'healingPotion'), batches + 1);
  assert.equal(next.professions.alchemy.xp, MAX_XP);
});
