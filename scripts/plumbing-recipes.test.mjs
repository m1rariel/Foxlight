import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';

const world=()=>createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:8});
function station(g,item) {
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.stations.push({item,x:232,y:208});
}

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
