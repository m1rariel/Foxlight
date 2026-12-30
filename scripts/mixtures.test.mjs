import { hold } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot} from '../game/world.js';
import {flow,loadWater} from '../game/water.js';
import {materialAt,place} from '../game/grid.js';
import {editBlock} from '../game/terrain.js';
import {bucketAt,bucketOf} from '../game/buckets.js';
import {addStock,stockCount} from '../game/inventory.js';

function scene(water) {
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:8});
  g.used=true;
  Object.assign(g.h,{x:264,y:208});
  loadWater(g,{water});
  return g;
}
const tile=(g,x,y=192)=>materialAt(g.grid,x,y,'front',g.map.baseAt);
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
for(const [a,b,product] of [['water','lava','obsidian'],['water','honey','amberBlock'],
  ['lava','dew','astralGlass'],['poison','honey','healingResin']]){
  test(product+' forms in both orders, persists and is recovered once',()=>{
    for(const [first,last] of [[a,b],[b,a]]){
      let g=scene([[240,192,first],[288,192,last]]);
      addStock(g,'bucket',1);
      assert.equal(bucketAt(g,240,192,'bucket'),bucketOf(first));
      assert.equal(bucketAt(g,272,192,bucketOf(first)),'bucket');
      flow(g,.1);
      assert.equal(g.water.cells.size,0);
      assert.equal(tile(g,288),product);
      g=reload(g);
      assert.equal(tile(g,288),product);
      assert.ok(editBlock(g,{x:288,y:192}));
      assert.equal(stockCount(g,product),1);
      assert.ok(editBlock(g,{x:272,y:192,place:true,material:product}));
      assert.equal(stockCount(g,product),0);
      assert.equal(tile(reload(g),272),product);
    }
  });
}
test('#428 · a bucket wakes a settled pool and enables reactions on the next step',()=>{
  const g=scene([[288,176],[304,176]]);
  flow(g,.1);
  assert.deepEqual(snapshot(g).water,[[288,192],[304,192]]);
  flow(g,.1);
  assert.ok(g.water.settled);
  addStock(g,'lavaBucket',1);
  assert.equal(bucketAt(g,272,192,'lavaBucket'),'bucket');
  assert.equal(g.water.settled,false);
  flow(g,.1);
  assert.equal(tile(g,288),'obsidian');
  assert.deepEqual(snapshot(g).water,[[304,192]]);
});
test('a solid wall prevents mixing, falling liquids react on contact, unrelated liquids remain',()=>{
  const g=scene([[240,192],[272,192,'lava']]);
  place(g.grid,256,192,'stone','front',g.map.baseAt);
  for(let i=0;i<10;i++)flow(g,.1);
  assert.equal(g.water.cells.size,2);
  assert.equal(tile(g,256),'stone');
  const falling=scene([[272,176,'lava'],[288,192]]);
  flow(falling,.1);
  assert.equal(tile(falling,288),'obsidian');
  assert.equal(falling.water.cells.size,0);
  const inert=scene([[272,192,'poison'],[288,192]]);
  flow(inert,.1);
  assert.equal(inert.water.cells.size,2);
});
test('a junction never consumes a unit twice and solidification cannot trap the player',()=>{
  const g=scene([[240,192,'lava'],[256,192],[272,192,'honey']]);
  flow(g,.1);
  assert.equal(g.water.cells.size,1);
  assert.equal(tile(g,240),'obsidian');
  assert.equal(tile(g,256),null);
  const under=scene([[256,176],[256,192,'lava']]);
  for(const x of [240,272])place(under.grid,x,192,"stone","front",under.map.baseAt);
  flow(under,.1);
  assert.equal(under.water.cells.size,2);
  under.h.x=232;
  flow(under,.1);
  assert.equal(under.water.cells.size,0);
  assert.equal(tile(under,256),'obsidian');
});

import { houseParts } from '../game/house.js';
import { buildingMaterials } from '../game/materials.js';
import { hud } from '../game/ui.js';
import { surface } from '../game/art.js';

test('all construction items work on the belt at minimum resolution',()=>{
  const g=scene([]);
  g.h.tool=1;
  for(const item of new Set([...Object.values(houseParts),...buildingMaterials])) assert.ok(addStock(g,item,1),item);
  const app={mode:'play',px:-1,py:-1,viewTop:0};
  hud(surface(512,288),g,0,app);
  const slots=app.hits.filter(h=>h.id.startsWith('slot'));
  assert.ok(slots.length>0);
  for(const item of [...Object.values(houseParts),...buildingMaterials]){
    hold(g,item);
    hud(surface(512,288),g,0,app);
    assert.ok(app.hits.every(h=>!h.id.startsWith('block-')));
    assert.ok(app.hits.some(h=>h.id==='slot9' && h.x+h.w<=512));
  }
});
