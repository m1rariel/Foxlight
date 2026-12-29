import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { RECIPES, fixtureInfo, makeFixture } from '../game/craft.js';
import { editPack, recipePageEntries } from '../game/pack-controls.js';

const profiles = [
  {id:'R168', item:'bow', count:1, inputs:{plank:4,fiber:2}},
  {id:'R169', item:'arrow', count:10, inputs:{plank:1}},
  {id:'R170', item:'poisonArrow', count:5, inputs:{arrow:5,poisonBucket:1}},
];
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function setup() {
  const g = createGame();
  Object.assign(g.h,{x:264,y:208});
  g.pack.cells.fill(null);
  g.chests = [];
  g.workbenches = [{x:280,y:208}];
  return g;
}
function chest(g, inputs, x = 248) {
  const slots = Array(40).fill(null);
  Object.entries(inputs).forEach(([item,count],i) => { slots[i] = {item,count}; });
  return {id:1,x,y:g.h.y,slots};
}
function unchangedRefusal(g,item) {
  const before = snapshot(g);
  assert.equal(makeFixture(g,item),false);
  assert.deepEqual(snapshot(g),before);
}

test('the first plank unlocks all bow recipes and the workbench UI grants exact outputs', () => {
  let g = setup();
  for (const p of profiles) assert.equal(fixtureInfo(g,p.item).known,false);
  addStock(g,'fiber',2);
  addStock(g,'poisonBucket',1);
  for (const p of profiles) assert.equal(fixtureInfo(g,p.item).known,false);
  addStock(g,'plank',5);
  for (const p of profiles) {
    assert.ok(g.knownRecipes.has(p.id));
    assert.ok(g.newRecipes.has(p.id));
    const r = RECIPES.find(r => r.id === p.id);
    assert.equal(r.station,'верстак');
    assert.deepEqual(r.inputs,Object.entries(p.inputs).map(([item,count]) => ({item,count})));
    assert.deepEqual(r.output,{item:p.item,count:p.count});
    const app = {};
    editPack(g,app,'craft');
    while (!recipePageEntries(g,app).entries.some(info => info.recipe.id === p.id)) {
      const page = app.recipePage;
      editPack(g,app,'recipes:next');
      assert.equal(app.recipePage,page+1);
    }
    editPack(g,app,'recipe:'+p.id);
    assert.ok(editPack(g,app,'make:'+p.id));
    assert.equal(stockCount(g,p.item),p.count);
  }
  assert.equal(stockCount(g,'arrow'),5);
  assert.equal(stockCount(g,'bucket'),1);
  assert.equal(stockCount(g,'poisonBucket'),0);
  assert.equal(stockCount(g,'plank'),0);
  g = reload(g);
  for (const [item,count] of [['bow',1],['arrow',5],['poisonArrow',5],['bucket',1]])
    assert.equal(stockCount(g,item),count);
  for (const p of profiles) assert.ok(g.knownRecipes.has(p.id));
});

test('first plank stored in a chest restores every bow discovery without notifications', () => {
  let g = setup();
  g.chests = [chest(g,{plank:1})];
  g = reload(g);
  for (const p of profiles) {
    assert.ok(g.knownRecipes.has(p.id));
    assert.equal(g.newRecipes.has(p.id),false);
  }
});

for (const p of profiles) {
  test(`${p.id}: backpack and aliased nearby chests supply ingredients exactly once`, () => {
    const g = setup();
    g.knownRecipes.add(p.id);
    const inputs = {...p.inputs};
    const first = Object.keys(inputs)[0];
    addStock(g,first,1);
    inputs[first]--;
    const box = chest(g,Object.fromEntries(Object.entries(inputs).filter(([,n]) => n)));
    g.chests = [box,box,{...box,id:2}];
    const before = snapshot(g);
    assert.ok(fixtureInfo(g,p.item).ready);
    assert.deepEqual(snapshot(g),before,'preview is pure');
    assert.ok(makeFixture(g,p.item));
    assert.equal(stockCount(g,p.item),p.count);
    for (const item of Object.keys(p.inputs)) assert.equal(stockCount(g,item),0);
    assert.ok(box.slots.every(slot => slot === null));
    assert.equal(stockCount(g,'bucket'),p.item === 'poisonArrow' ? 1 : 0);
    unchangedRefusal(g,p.item);
  });

  test(`${p.id}: full backpack, ingredient shortage, unknown recipe and remote station refuse atomically`, () => {
    for (const reason of ['full','missing','unknown','station','remoteChest']) {
      const g = setup();
      g.knownRecipes.add(p.id);
      const box = chest(g,p.inputs,reason === 'remoteChest' ? 500 : 248);
      g.chests = [box];
      if (reason === 'full') g.pack.cells = Array.from({length:30},() => ({item:'wood',count:999}));
      if (reason === 'missing') box.slots[0].count--;
      if (reason === 'unknown') g.knownRecipes.delete(p.id);
      if (reason === 'station') g.workbenches[0].x = 500;
      assert.equal(fixtureInfo(g,p.item).ready,false,reason);
      unchangedRefusal(g,p.item);
    }
  });
}

test('poisoning refuses if arrows fit but the returned bucket has no room', () => {
  const g = setup();
  g.knownRecipes.add('R170');
  g.pack.cells = Array.from({length:30},() => ({item:'wood',count:999}));
  g.pack.cells[0] = {item:'poisonArrow',count:994};
  g.chests = [chest(g,{arrow:5,poisonBucket:1})];
  assert.equal(fixtureInfo(g,'poisonArrow').space,false);
  unchangedRefusal(g,'poisonArrow');
  g.pack.cells[1] = {item:'bucket',count:998};
  assert.ok(makeFixture(g,'poisonArrow'));
  assert.equal(stockCount(g,'poisonArrow'),999);
  assert.equal(stockCount(g,'bucket'),999);
});

test('poisoning can reuse cells freed by its ingredients and clears exhausted quick links', () => {
  const g = setup();
  g.knownRecipes.add('R170');
  g.pack.cells = Array.from({length:30},() => ({item:'wood',count:999}));
  g.pack.cells[0] = {item:'arrow',count:5};
  g.pack.cells[1] = {item:'poisonBucket',count:1};
  g.pack.quick[6] = {slot:0};
  g.pack.quick[7] = {slot:1};
  assert.ok(makeFixture(g,'poisonArrow'));
  assert.equal(stockCount(g,'poisonArrow'),5);
  assert.equal(stockCount(g,'bucket'),1);
  assert.equal(g.pack.quick[6],null);
  assert.equal(g.pack.quick[7],null);
});
