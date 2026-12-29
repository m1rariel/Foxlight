import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { GENERATOR_VERSION } from '../game/generator.js';
import { run, walk, craft } from './village-route.mjs';

const create = () => createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:GENERATOR_VERSION});
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function approachVillage(g) {
  walk(g,-96);
  // Clear the western approach with the starting sword.
  for(let i=0;i<900;i++) run(g,1,{left:g.h.x>-231,slash:true,aim:-260});
  run(g,90);
}
function use(g,type) {
  const target=promptFor(g);
  assert.equal(target?.type,type);
  assert.ok(target.label);
  run(g,1,{press:true,use:true});
  run(g,90);
}

test('walk from home to the two discoveries, in either order, without handing over supplies',()=>{
  for(const westFirst of [false,true]) {
    let g=create();
    approachVillage(g);
    function dye() {
      walk(g,-250);use(g,'dyer');
      assert.ok(!g.knownRecipes.has('R038'));
      walk(g,-236);use(g,'dyeBush');
      assert.ok(g.newRecipes.has('R038'));
      assert.notEqual(promptFor(g)?.type,'dyeBush');
    }
    function arrows() {
      walk(g,-184);use(g,'villager');
      assert.ok(!g.knownRecipes.has('R154'));
      walk(g,-194);use(g,'waypost');
      assert.ok(g.newRecipes.has('R154'));
      assert.notEqual(promptFor(g)?.type,'waypost');
    }
    for(const step of westFirst?[dye,arrows]:[arrows,dye]) {step();g=reload(g);}
    for(const id of ['R038','R154']) assert.ok(g.knownRecipes.has(id));
    assert.equal(stockCount(g,'berry')+stockCount(g,'plank'),0);
    assert.ok(!g.knownRecipes.has('R136'));
  }
});

test('dye and sign require their ingredients at a bench and survive reloading',()=>{
  let g=create();
  approachVillage(g);
  addStock(g,'plank',2); addStock(g,'berry',2); addStock(g,'coal',2);
  walk(g,-236);use(g,'dyeBush');
  walk(g,-194);use(g,'waypost');
  g=reload(g);
  walk(g,264);
  g.workbenches.push({x:248,y:208});
  craft(g,'R038');craft(g,'R154');
  g=reload(g);
  assert.deepEqual(['paint','sign','plank','berry','coal'].map(k=>stockCount(g,k)),[3,1,0,0,0]);
});
