import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, useFurnishing } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';
import { editBlock } from '../game/terrain.js';

const world=()=>createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:8});
function station(g,item) {
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.stations.push({item,x:232,y:208});
}
test('first plank reveals both displays, villagers still gate paint and signs',()=>{
  const g=world();
  station(g,'sawmill');
  addStock(g,'nail',4);
  assert.ok(!g.knownRecipes.has('R161') && !g.knownRecipes.has('R162'));
  addStock(g,'plank',1);
  assert.ok(g.knownRecipes.has('R161') && g.knownRecipes.has('R162'));
  addStock(g,'plank',7);
  for(const item of ['rack','mannequin']) assert.ok(makeFixture(g,item));
  assert.equal(stockCount(g,'plank')+stockCount(g,'nail'),0);
  assert.ok(!g.knownRecipes.has('R038') && !g.knownRecipes.has('R154'));
});

test('studying altar unlocks a pair of craftable teleporters, including prior altar saves',()=>{
  const g=world();
  addStock(g,'enchantBlank',2);
  addStock(g,'crystal',4);
  assert.ok(!g.knownRecipes.has('R163'));
  const {x,y}=g.workshopSites.find(s=>s.item==='altar');
  Object.assign(g.h,{x,y,grounded:true});
  tick(g,STEP,{press:true,use:true});
  for(let i=0;i<0.75/STEP;i++) tick(g,STEP);
  assert.ok(g.knownRecipes.has('R163'));
  const save=snapshot(g);
  save.knownRecipes=save.knownRecipes.filter(id=>id!=='R163');
  assert.ok(createGame(save).knownRecipes.has('R163'));
  station(g,'enchanting');
  for(const x of [240,288]){
    assert.ok(makeFixture(g,'teleporter'));
    assert.ok(editBlock(g,{x,y:192,material:'teleporter',place:true}));
  }
  assert.equal(stockCount(g,'enchantBlank')+stockCount(g,'crystal'),0);
  const [a,b]=g.decor;
  assert.ok(useFurnishing(g,a,b));
  assert.ok(useFurnishing(g,b,a));
});

test('first ingot reveals four anvil recipes and one pipe batch yields four',()=>{
  const g=world();
  addStock(g,'glass',2);
  addStock(g,'nail',2);
  addStock(g,'iron',1);
  for(const id of ['R164','R165','R166','R167']) assert.ok(g.knownRecipes.has(id));
  addStock(g,'iron',7);
  assert.ok(!makeFixture(g,'pipe'));
  station(g,'anvil');
  for(const item of ['bucket','pipe','pump','tank']){
    assert.ok(makeFixture(g,item),item);
    assert.equal(stockCount(g,item),item==='pipe'?4:1);
  }
  for(const item of ['glass','nail','iron']) assert.equal(stockCount(g,item),0);
});
