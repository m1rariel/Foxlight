import test from 'node:test';
import { approach } from './resident-route.mjs';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { GENERATOR_VERSION } from '../game/generator.js';
import { run, walk, craft } from './material-route.mjs';

const create = () => createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:GENERATOR_VERSION});
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function approachVillage(g) {
  walk(g,-145);
  // Clear the western approach with the starting sword.
  for(let i=0;i<600;i++) run(g,1,{left:g.h.x>-236,slash:true});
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
      approach(g,g.recipeSites.dyer.x);use(g,'dyer');
      assert.ok(!g.knownRecipes.has('R038'));
      approach(g,g.recipeSites.dyer.x+14);use(g,'dyeBush');
      assert.ok(g.newRecipes.has('R038'));
      assert.notEqual(promptFor(g)?.type,'dyeBush');
    }
    function arrows() {
      approach(g,g.recipeSites.villager.x);use(g,'villager');
      assert.ok(!g.knownRecipes.has('R154'));
      approach(g,g.recipeSites.villager.x-10);use(g,'waypost');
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
  approach(g,g.recipeSites.dyer.x+14);use(g,'dyeBush');
  approach(g,g.recipeSites.villager.x-10);use(g,'waypost');
  g=reload(g);
  approach(g,264);
  g.workbenches.push({x:248,y:208});
  craft(g,'R038');craft(g,'R154');
  g=reload(g);
  assert.deepEqual(['paint','sign','plank','berry','coal'].map(k=>stockCount(g,k)),[3,1,0,0,0]);
});

test('missing ladder, pocketed ladder and finished model persist independently of the village',()=>{
  let g=create();
  const ids=['R136','R137','R138','R139','R152','R171'];
  const x=g.recipeSites.abandoned.x;
  walk(g,x+10);use(g,'abandoned');
  assert.ok(ids.every(id=>!g.knownRecipes.has(id)));
  walk(g,x-14);use(g,'modelLadder');
  g=reload(g);
  assert.ok(g.modelLadder);
  assert.ok(ids.every(id=>!g.knownRecipes.has(id)));
  walk(g,x+10);use(g,'abandoned');
  assert.ok(ids.every(id=>g.newRecipes.has(id)));
  g=reload(g);
  assert.ok(!g.modelLadder && !g.knownRecipes.has('R038'));
  assert.ok(ids.every(id=>g.knownRecipes.has(id)));
  use(g,'abandoned');assert.match(g.toast,/снег/);
  g.workbenches.push({x:x-24,y:g.h.y});
  g.stations.push({item:'sawmill',x:x+40,y:g.h.y});
  for(const [item,n] of Object.entries({plank:13,nail:5,glass:2,brick:2}))addStock(g,item,n);
  for(const id of ids)craft(g,id);
  g=reload(g);
  assert.deepEqual(['window','door','ladder','slope','roof','platform','plank','nail','glass','brick']
    .map(k=>stockCount(g,k)),[1,1,3,2,4,4,0,0,0,0]);
});

test('autumn gathering does not cover the dye bush or intercept use',()=>{
  const g=createGame({...snapshot(create()),clock:1728});
  const patch=g.workshopSites.find(s=>s.autumn);
  assert.ok(patch && Math.hypot(patch.x-g.recipeSites.dyer.x,patch.y-g.recipeSites.dyer.y)>=48);
  Object.assign(g.h,{x:g.recipeSites.dyer.x+16,y:g.recipeSites.dyer.y,grounded:true});
  assert.equal(promptFor(g)?.type,'dyeBush');
});

test('a partial set of blueprints never locks the missing plans away',()=>{
  const g=createGame({...snapshot(create()),knownRecipes:['R136','R137','R138','R139','R171'],modelLadder:true});
  const {x,y}=g.recipeSites.abandoned;
  Object.assign(g.h,{x:x+10,y,grounded:true});
  use(g,'abandoned');
  assert.ok(g.newRecipes.has('R152'));
  assert.ok(!g.modelLadder);
});
