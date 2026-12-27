import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { fixtureInfo, makeFixture, RECIPES } from '../game/craft.js';
import { CELL } from '../game/grid.js';

// Test supplies model already learned recipes, not routes for acquiring them.
// Each row can be extended without duplicating the source/save scenarios.
const cases = [
  ['R003', 'furnace', 'workbench', {stone:8, wood:2}, 1],
  ['R014', 'iron', 'furnace', {ironOre:2, wood:1}, 1],
  ['R035', 'nail', 'anvil', {iron:1}, 8],
  ['R134', 'floor', 'sawmill', {plank:2}, 4],
  ['R034', 'brick', 'furnace', {stone:3, wood:1}, 3],
  ['R036', 'thread', 'workbench', {fiber:2}, 3],
  ['R038', 'paint', 'workbench', {berry:2, coal:1}, 3],
  ['R031', 'cloth', 'loom', {fiber:3}, 1],
  ['R124', 'healingPotion', 'alchemy', {vial:1, berry:2}, 1],
  ['R129', 'soup', 'kitchen', {crop:2}, 1],
  ['R037', 'lens', 'jeweler', {glass:2, silver:1}, 1],
  ['R160', 'enchantBlank', 'enchanting', {crystal:2, lens:1}, 1],
  ['R021', 'deepAlloy', 'forge', {titanium:1, cobalt:1, coal:1}, 2],
];
const bases = new Map([1,2].map(version => [version, snapshot(createGame(undefined, 'fox',
  version === 2 ? {seed:147, size:'small', generatorVersion:6} : undefined))]));
const count = (cells, item) => cells.reduce((n, stack) => n + (stack?.item === item ? stack.count : 0), 0);
const stacks = amounts => Object.entries(amounts).filter(([,n]) => n > 0)
  .map(([item,n]) => ({item, count:n, favorite:true}));
const pad = (cells, size) => cells.concat(Array(size-cells.length).fill(null));
const costsOf = recipe => Object.fromEntries(recipe.inputs.map(({item,count}) => [item,count]));
const chest = (g, id) => g.chests.find(c => c.id === id);
const sources = g => [g.pack.cells, chest(g,1).slots, chest(g,2).slots];
const totals = (g, item) => count(g.pack.cells,item) + g.chests.reduce((n,c) => n + count(c.slots,item), 0);
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));

function setup(version, recipe, station, amounts, far = {}) {
  const at = {x:264+3*CELL, y:208};
  return createGame({...bases.get(version), x:264, y:208,
    inventory:{version:3, capacity:30, appleDefault:false,
      cells:pad(stacks({...amounts[0], dirt:17}),30), quick:Array(10).fill(null)},
    knownRecipes:[recipe.id],
    workbenches:station === 'workbench' ? [at] : [],
    stations:station === 'workbench' ? [] : [{...at, item:station}],
    // Deliberately list the six-block chest before the closest one.
    chests:[
      {id:2,x:264+6*CELL,y:208,slots:pad(stacks({...amounts[2],dirt:23}),40)},
      {id:1,x:264-CELL,y:208,slots:pad(stacks({...amounts[1],dirt:19}),40)},
      {id:3,x:264+6*CELL+1,y:208,slots:pad(stacks(far),40)},
    ],
  });
}

function distributions(recipe) {
  const units = recipe.inputs.flatMap(({item,count}) => Array(count).fill(item));
  // A one-unit recipe cannot draw from all three sources in one batch.
  const offsets = units.length < 3 ? [0,1,2] : [0];
  return offsets.map(offset => {
    const amounts = [{},{},{}];
    units.forEach((item,i) => {
      const source = amounts[(i+offset)%3];
      source[item] = (source[item] ?? 0)+1;
    });
    return amounts;
  });
}

function refused(g, product) {
  const before = snapshot(g);
  const info = fixtureInfo(g,product);
  assert.equal(info.ready,false);
  assert.deepEqual(snapshot(g),before,'availability must be pure');
  assert.equal(makeFixture(g,product),false);
  assert.deepEqual(snapshot(g),before,'refusal must preserve every source');
  return info;
}

for (const version of [1,2]) for (const [id,product,station,expectedCosts,expectedOutput] of cases) {
  test(`${id} ${station}: exact marked sources, one batch and reload v${version}`, () => {
    const recipe = RECIPES.find(r => r.id === id);
    assert.ok(recipe,`missing ${id}`);
    assert.equal(recipe.output.item,product);
    assert.equal(recipe.output.count,expectedOutput);
    assert.deepEqual(costsOf(recipe),expectedCosts);
    for (const amounts of distributions(recipe)) {
      const far = Object.fromEntries(recipe.inputs.map(({item}) => [item,17]));
      const g = setup(version,recipe,station,amounts,far);
      assert.equal(g.used,true);
      const before = snapshot(g), info = fixtureInfo(g,product);
      assert.equal(info.stationReady,true,'station at three blocks is reachable');
      assert.equal(info.ready,true);
      assert.equal(info.missing,0);
      assert.deepEqual(info.costs.map(({item,count,have,missing,nearby}) => ({item,count,have,missing,nearby})),
        recipe.inputs.map(({item,count}) => ({item,count,have:count,missing:0,
          nearby:(amounts[1][item]??0)+(amounts[2][item]??0)})));
      assert.deepEqual(snapshot(g),before);
      assert.equal(makeFixture(g,product),true);
      assert.equal(count(g.pack.cells,product),recipe.output.count);
      for (const {item,count:price} of recipe.inputs) {
        assert.equal(totals(g,item),17,`exact ${item} price ${price}`);
        assert.equal(sources(g).reduce((n,cells) => n+count(cells,item),0),0);
      }
      assert.deepEqual(chest(g,3).slots,before.chests.find(c=>c.id===3).slots);
      assert.deepEqual(sources(g).map(cells=>count(cells,'dirt')),[17,19,23]);
      refused(g,product);
      const saved = snapshot(g), loaded = reload(g);
      assert.deepEqual(snapshot(loaded),saved);
      refused(loaded,product);
      assert.equal(count(loaded.pack.cells,product),recipe.output.count);
    }
  });

  test(`${id}: backpack then closest chest then six-block chest v${version}`, () => {
    const recipe = RECIPES.find(r => r.id === id);
    assert.ok(recipe,`missing ${id}`);
    const costs = costsOf(recipe);
    const g = setup(version,recipe,station,[costs,costs,costs]);
    for (let batch=0;batch<3;batch++) {
      assert.equal(makeFixture(g,product),true);
      for (const {item,count:price} of recipe.inputs) {
        assert.deepEqual(sources(g).map(cells=>count(cells,item)),
          [0,1,2].map(i=>i<=batch ? 0 : price));
        assert.equal(totals(g,item),(2-batch)*price);
      }
      assert.equal(count(g.pack.cells,product),(batch+1)*recipe.output.count);
    }
    refused(g,product);
  });

  test(`${id}: shortage, far stock and wrong/out-of-range station are atomic v${version}`, () => {
    const recipe = RECIPES.find(r => r.id === id);
    assert.ok(recipe,`missing ${id}`);
    for (const reason of ['shortage','far','wrongStation','stationDistance']) {
      const amounts = distributions(recipe)[0];
      const item = recipe.inputs[0].item;
      const far = {};
      if (reason === 'shortage' || reason === 'far') {
        const source = amounts.find(a=>a[item]>0);
        source[item]--;
        if (reason === 'far') far[item]=1;
      }
      const g = setup(version,recipe,station,amounts,far);
      if (reason === 'wrongStation') {
        g.workbenches=[];
        g.stations=[{x:264+CELL,y:208,item:station==='furnace'?'anvil':'furnace'}];
      }
      if (reason === 'stationDistance')
        (station==='workbench'?g.workbenches[0]:g.stations[0]).x+=0.001;
      const info = refused(g,product);
      assert.equal(info.missing,reason==='shortage'||reason==='far'?1:0,reason);
      assert.equal(info.stationReady,reason==='shortage'||reason==='far',reason);
    }
  });
}
