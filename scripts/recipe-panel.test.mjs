import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { expand } from '../game/backpack.js';
import { stockCount } from '../game/stock.js';
import { editPack, recipePageEntries } from '../game/pack-controls.js';
import { hud, includes } from '../game/ui.js';
import { createGame, snapshot } from '../game/world.js';

const actions = ['makeWorkbench', 'placeWorkbench', 'makeChest', 'placeChest'];
const filters = ['all', 'hand', 'bench', 'ready'];
const hitFor = (app, id) => app.hits.find(hit => hit.id === id);
const recipeActions = app => app.hits.filter(hit => actions.includes(hit.id)).map(hit => hit.id).sort();
const expectedActions = products => products.flatMap(product => [`make${product}`, `place${product}`]).sort();
const recipeId = product => product === 'Workbench' ? 'R001' : 'R002';
function assertProducts(g, app, click, products) {
  const known = recipePageEntries(g,app).entries.filter(info => info.known && ['R001','R002'].includes(info.recipe.id));
  assert.deepEqual(known.map(info => info.recipe.id), products.map(recipeId));
  for (const product of products) {
    click('recipe:'+recipeId(product));
    assert.deepEqual(recipeActions(app), expectedActions([product]));
    assert.deepEqual(app.hits.filter(hit=>/^(make|place)/.test(hit.id)).map(hit=>hit.id).sort(),
      expectedActions([product]));
  }
  if (products.length) click('recipe:'+recipeId(products[0]));
  else assert.deepEqual(recipeActions(app), []);
}
function assertLayout(app,w,h,capacity) {
  for (const [i,a] of app.hits.entries()) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x+a.w <= w && a.y+a.h <= h,a.id);
    for (const b of app.hits.slice(i+1)) assert.ok(
      a.x+a.w <= b.x || b.x+b.w <= a.x || a.y+a.h <= b.y || b.y+b.h <= a.y,
      `${a.id} overlaps ${b.id} at ${w}x${h}/${capacity}`);
  }
}

function workshop(wood = 0, bench = false, capacity = 30) {
  const g = createGame({ ...snapshot(createGame()), bag: [0, 0, wood, 0],
    workbenches: bench ? [{x: 280, y: 208}] : [] });
  if (capacity === 60) g.pack = expand(g.pack);
  const app = { mode: 'pack' };
  const render = (w = 512, h = 288) => hud(new Screen(w, h), g, 0, app);
  const click = (id, secondary = false, modifiers = {}) => {
    const hit = hitFor(app, id);
    assert.ok(hit, `Missing visible control ${id}`);
    assert.equal(app.hits.find(target => includes(target, hit.x + hit.w / 2, hit.y + hit.h / 2))?.id, id);
    const changed = editPack(g, app, id, secondary, modifiers);
    render();
    return changed;
  };
  render();
  click('craft');
  return { g, app, render, click };
}

test('Recipe atlas and backpack mode keep every control inside supported viewports', () => {
  for (const capacity of [30,60]) {
    const {g,app,render} = workshop(0,false,capacity);
    assert.equal(app.recipeFilter,'all');
    for (const [w,h] of [[512,288],[640,360],[699,320],[1024,480]]) {
      render(w,h);
      assert.deepEqual(recipeActions(app),expectedActions(['Workbench']));
      for (const filter of filters) assert.ok(hitFor(app,`recipes:${filter}`));
      for (const id of ['R001','R002']) assert.ok(hitFor(app,'recipe:'+id));
      assert.equal(app.hits.filter(hit=>hit.id.startsWith('craftCell:')).length,0);
      assertLayout(app,w,h,capacity);
      editPack(g,app,'recipe:R002');
      render(w,h);
      assert.deepEqual(recipeActions(app),expectedActions(['Chest']));
      assertLayout(app,w,h,capacity);
      editPack(g,app,'recipe:R001');
      editPack(g,app,'recipes:bag');
      render(w,h);
      const cells=app.hits.filter(hit=>hit.id.startsWith('craftCell:'));
      assert.equal(cells.length,capacity);
      assert.deepEqual(cells.map(hit=>Number(hit.id.slice(10))).sort((a,b)=>a-b),
        Array.from({length:capacity},(_,i)=>i));
      assert.equal(app.hits.filter(hit=>hit.id.startsWith('recipe:')).length,0);
      assert.deepEqual(recipeActions(app),expectedActions(['Workbench']));
      assertLayout(app,w,h,capacity);
      editPack(g,app,'recipes:bag');
    }
  }
});

test('Recipe filters distinguish station requirements from actual crafting readiness', () => {
  for (const bench of [false, true]) for (const wood of [0, 3, 4, 5, 6, 10]) {
    const {g, app, click} = workshop(wood, bench);
    const before = snapshot(g);
    for (const [filter, products] of [
      ['hand', ['Workbench']], ['bench', ['Chest']],
      ['ready', [...(wood >= 4 ? ['Workbench'] : []), ...(bench && wood >= 6 ? ['Chest'] : [])]],
      ['all', ['Workbench', 'Chest']],
    ]) {
      click(`recipes:${filter}`);
      assert.equal(app.recipeFilter, filter);
      assertProducts(g,app,click,products);
      assert.equal(app.hits.filter(hit => hit.id.startsWith('craftCell:')).length, 0);
      assert.deepEqual(snapshot(g), before, 'Filtering must not alter inventory or world');
    }
  }
});

test('Filtered recipes reject hidden make actions even when resources and station are available', () => {
  const {g, app, click, render} = workshop(10, true);
  for (const [filter, hidden] of [['hand', 'makeChest'], ['bench', 'makeWorkbench']]) {
    click(`recipes:${filter}`);
    const before = snapshot(g);
    assert.equal(hitFor(app, hidden), undefined);
    assert.equal(editPack(g, app, hidden), false);
    render();
    assert.deepEqual(snapshot(g), before);
  }
});

test('Ready recipes update immediately after ingredients are spent and cannot spend twice', () => {
  const {g, app, click, render} = workshop(6, true);
  click('recipes:ready');
  assertProducts(g,app,click,['Workbench','Chest']);
  assert.equal(click('makeWorkbench'), true);
  assert.equal(stockCount(g, 'wood'), 2);
  assert.equal(stockCount(g, 'workbench'), 1);
  assert.deepEqual(recipeActions(app), []);
  const after = snapshot(g);
  for (const id of ['makeWorkbench', 'makeChest']) assert.equal(editPack(g, app, id), false);
  render();
  assert.deepEqual(snapshot(g), after);
  click('recipes:all');
  assertProducts(g,app,click,['Workbench','Chest']);
});

test('Backpack cells remain ordinary cursor targets while recipes and filters are visible', () => {
  for (const capacity of [30, 60]) {
    const {g, app, click} = workshop(10, true, capacity);
    click('recipes:bag');
    const source = g.pack.cells.findIndex(stack => stack?.item === 'wood');
    const destination = capacity - 1;
    const original = structuredClone(g.pack.cells[source]);
    assert.equal(g.pack.cells[destination], null);
    click(`craftCell:${source}`);
    assert.deepEqual(app.packSelection, {slot: source, item: 'wood', count: 10});
    click(`craftCell:${destination}`);
    assert.equal(g.pack.cells[source], null);
    assert.deepEqual(g.pack.cells[destination], original);
    assert.equal(app.packSelection, null);
    click(`craftCell:${destination}`, true);
    assert.deepEqual(app.packSelection, {slot: destination, item: 'wood', count: 1});
    click(`craftCell:${source}`);
    assert.equal(g.pack.cells[source].count, 1);
    assert.equal(g.pack.cells[destination].count, 9);
    assert.equal(stockCount(g, 'wood'), 10);
    assert.deepEqual(recipeActions(app),expectedActions(['Workbench']));
    click('recipes:bag');
    assertProducts(g,app,click,['Workbench','Chest']);
  }
});

test('Ready recipes require output space and may reuse the fully consumed ingredient cell', () => {
  for (const capacity of [30, 60]) for (const [wood, products] of [
    [4, ['Workbench']], [6, ['Chest']], [10, []],
  ]) {
    const {g, app, click, render} = workshop(wood, true, capacity);
    g.pack.cells = Array.from({length: capacity}, () => ({item: 'stone', count: 999}));
    g.pack.cells[0] = {item: 'wood', count: wood};
    g.pack.quick.fill(null);
    render();
    click('recipes:ready');
    assertProducts(g,app,click,products);
    if (products.length) {
      assert.equal(click(`make${products[0]}`), true);
      assert.equal(stockCount(g, products[0] === 'Workbench' ? 'workbench' : 'chest'), 1);
      assert.equal(stockCount(g, 'wood'), 0);
      assert.deepEqual(recipeActions(app), []);
    }
  }
});

test('A distant workbench does not make the chest recipe ready', () => {
  const {g, app, click, render} = workshop(6, true);
  g.workbenches[0].x = g.h.x + 1000;
  render();
  click('recipes:ready');
  assert.deepEqual(recipeActions(app), expectedActions(['Workbench']));
  click('recipes:bench');
  click('recipe:R002');
  assert.deepEqual(recipeActions(app), expectedActions(['Chest']));
  const before = snapshot(g);
  assert.equal(editPack(g, app, 'makeChest'), false);
  assert.deepEqual(snapshot(g), before);
});
