import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpack } from '../game/backpack.js';
import { RECIPES } from '../game/craft.js';
import { insert, stockCount } from '../game/stock.js';
import { init, update, actions, configure, hint } from '../game/furnace-control.js';

function setup(ids = ['R014']) {
  const g = {h:{x:8,y:16}, stations:[{item:'furnace',x:24,y:16}], chests:[],
    pack:createBackpack(), knownRecipes:new Set(ids), newRecipes:new Set()};
  const n = {kind:'furnace',x:16,y:0,on:false};
  assert.equal(init(g,n,{}),undefined);
  return {g,n};
}

function signal(g,n,on,dt = 1/60) {
  update(g,n,on,dt);
  n.on = on;
}

test('installation requires a furnace at the exact node cell and leaves base fields intact',()=>{
  const {g} = setup();
  const n = {kind:'furnace',x:0,y:0,on:false};
  for (const item of [null,'anvil']) {
    if (item) g.stations.push({item,x:8,y:16});
    assert.match(init(g,n,{}),/печи/);
    assert.deepEqual(n,{kind:'furnace',x:0,y:0,on:false});
  }
});

test('switch edge consumes one batch from pack and nearby chests, including after reload',()=>{
  const {g,n} = setup(['R012','R014','R035']);
  assert.match(configure(g,n,'next'),/Железо/);
  insert(g.pack,'ironOre',1);
  g.chests = [
    {id:1,x:104,y:16,slots:[{item:'wood',count:2}]},
    {id:2,x:40,y:16,slots:[{item:'ironOre',count:3}]},
  ];
  signal(g,n,true,0);
  signal(g,n,true,0);
  assert.equal(stockCount(g,'ironOre'),0);
  assert.equal(stockCount(g,'iron'),1);
  assert.ok(g.knownRecipes.has('R035') && g.knownRecipes.has('R004'));
  assert.deepEqual(g.chests.map(c=>c.slots[0].count),[1,2]);
  const raw = JSON.parse(JSON.stringify(n));
  const restored = {kind:n.kind,x:n.x,y:n.y,on:raw.on};
  init(g,restored,raw);
  assert.equal(restored.recipe,'R014');
  signal(g,restored,true,0);
  signal(g,restored,true);
  assert.equal(stockCount(g,'iron'),1);
  signal(g,restored,false,0);
  signal(g,restored,true,0);
  assert.equal(stockCount(g,'iron'),2);
  assert.deepEqual(g.chests.map(c=>c.slots[0]),[null,null]);
});

test('no batch on unpowered installation, held input, configuration or falling edge',()=>{
  const {g,n} = setup(['R014','R029']);
  insert(g.pack,'wood',4);
  insert(g.pack,'ironOre',2);
  signal(g,n,false,0);
  assert.equal(stockCount(g,'wood'),4);
  signal(g,n,true,0);
  signal(g,n,true);
  // Smelting iron unlocks steel between iron and coal. Wrap backwards to coal.
  assert.match(configure(g,n,'prev'),/Уголь/);
  signal(g,n,true);
  signal(g,n,false);
  assert.equal(stockCount(g,'iron'),1);
  assert.equal(stockCount(g,'wood'),3);
  signal(g,n,true);
  assert.equal(stockCount(g,'coal'),2);
  assert.equal(stockCount(g,'wood'),1);
});

test('missing fuel, distant chest and full pack leave every stack intact',()=>{
  const {g,n} = setup();
  insert(g.pack,'ironOre',3);
  g.chests = [{id:1,x:120,y:16,slots:[{item:'wood',count:1}]}];
  const before = structuredClone(g);
  signal(g,n,true);
  assert.deepEqual(g,before);
  g.chests[0].x = 40;
  signal(g,n,true);
  assert.equal(stockCount(g,'iron'),0);
  signal(g,n,false);
  insert(g.pack,'stone',999*(g.pack.cells.length-1));
  const full = structuredClone(g);
  signal(g,n,true);
  assert.deepEqual(g,full);
});

test('only the mounted furnace in reach may craft, even with a second furnace nearby',()=>{
  const {g,n} = setup();
  insert(g.pack,'ironOre',2);
  insert(g.pack,'wood',1);
  g.stations.push({item:'furnace',x:40,y:16});
  g.stations[0].item = 'anvil';
  signal(g,n,true);
  assert.match(hint(g,n),/нет печи/);
  signal(g,n,false);
  g.stations[0].item = 'furnace';
  g.h.x = 73;
  signal(g,n,true);
  assert.equal(stockCount(g,'iron'),0);
  signal(g,n,false);
  g.h.x = 72;
  signal(g,n,true);
  assert.equal(stockCount(g,'iron'),1);
});

test('locked, malformed and non-furnace selections never silently spend another recipe',()=>{
  const {g,n} = setup(['R035']);
  assert.deepEqual(actions(g,n),[]);
  insert(g.pack,'wood',2);
  insert(g.pack,'ironOre',2);
  g.knownRecipes.add('R029');
  for (const recipe of ['R014','R035',{},null]) {
    init(g,n,{recipe});
    signal(g,n,true);
    signal(g,n,false);
  }
  assert.equal(stockCount(g,'wood'),2);
  assert.equal(stockCount(g,'ironOre'),2);
  configure(g,n,actions(g,n)[0].id);
  assert.equal(n.recipe,'R029');
  g.knownRecipes.delete('R029');
  signal(g,n,true);
  assert.equal(stockCount(g,'wood'),2);
});

test('cycle all furnace recipes and verify each exact output and cost',()=>{
  const recipes = RECIPES.filter(r=>r.station==='печь');
  const {g,n} = setup(RECIPES.map(r=>r.id));
  configure(g,n,'prev');
  assert.equal(n.recipe,recipes.at(-1).id);
  for (const r of recipes) {
    g.pack = createBackpack();
    configure(g,n,'next');
    assert.equal(n.recipe,r.id);
    assert.ok(actions(g,n).length <= 3 && actions(g,n).every(a=>a.label.length <= 14));
    assert.ok(hint(g,n).length <= 65);
    for (const part of r.inputs) insert(g.pack,part.item,part.count);
    signal(g,n,true);
    assert.equal(stockCount(g,r.output.item),r.output.count,r.id);
    for (const part of r.inputs) assert.equal(stockCount(g,part.item),0);
    signal(g,n,false);
  }
});
