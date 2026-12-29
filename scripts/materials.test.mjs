import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { materialAt, place } from '../game/grid.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editBlock } from '../game/terrain.js';
import { tickMaterials, loadMaterials } from '../game/materials.js';
import { flow, wet } from '../game/water.js';

function setup() {
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used=true;
  return g;
}
const at=(g,x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt);
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function put(g,x,y,material) {
  assert.equal(addStock(g,material,1),1);
  assert.ok(editBlock(g,{x,y,material,place:true}));
}

for (const item of ['sand','gravel']) test(item+' falls one cell per step and preserves the adjacent wall and background',()=>{
  let g=setup();
  put(g,288,192,'stone');
  put(g,288,176,item);
  put(g,288,160,item);
  put(g,272,176,'dirt');
  g.h.x=328;
  addStock(g,'stone',1);
  assert.ok(editBlock(g,{x:288,y:176,material:'stone',place:true,layer:'back'}));
  tickMaterials(g,.1);
  assert.equal(at(g,288,160),item);
  assert.ok(editBlock(g,{x:288,y:192}));
  g=reload(g);
  tickMaterials(g,.1);
  assert.equal(at(g,288,192),item);
  assert.equal(at(g,288,176),item);
  assert.equal(at(g,288,160),null);
  assert.equal(at(g,272,176),'dirt');
  assert.equal(materialAt(g.grid,288,176,'back',g.map.baseAt),'stone');
  assert.equal(stockCount(g,item),0);
  assert.ok(editBlock(g,{x:288,y:176}));
  assert.equal(stockCount(g,item),1);
  assert.equal(g.professions.mining.xp,0);
});

test('loose material waits for the hero to leave its path',()=>{
  const g=setup();
  put(g,288,160,'sand');
  g.h.x=296;
  tickMaterials(g,.1);
  assert.equal(at(g,288,160),'sand');
  g.h.x=264;
  tickMaterials(g,.1);
  assert.equal(at(g,288,176),'sand');
});

for (const item of ['ice','snow']) test(item+' melts into one unit of flowing and persistent water, away from heat it stays solid',()=>{
  const g=setup();
  const initial=g.water.cells.size;
  put(g,288,176,item);
  put(g,240,176,item);
  tickMaterials(g,.1);
  assert.equal(at(g,240,176),item);
  assert.equal(at(g,288,176),null);
  assert.ok(wet(g,288,176));
  flow(g,.1);
  assert.ok(wet(g,288,192));
  assert.equal(reload(g).water.cells.size,initial+1);
});

test('wood burns on contact with the campfire, never spreads to the adjacent building and can be removed',()=>{
  const g=setup();
  put(g,288,192,'wood');
  put(g,272,192,'wood');
  tickMaterials(g,.1);
  assert.deepEqual([...g.materials.burning.keys()],['288,192']);
  g.h.x=328;
  assert.ok(editBlock(g,{x:288,y:192}));
  assert.equal(g.materials.burning.size,0);
  assert.equal(stockCount(g,'wood'),1);
});

test('same initial speed and released keys result in a longer slide on ice than dirt',()=>{
  function stopDistance(item) {
    const g=setup();
    for(let x=224;x<416;x+=16) assert.ok(place(g.grid,x,192,item,'front',g.map.baseAt).ok);
    g.fires=[];
    loadMaterials(g);
    Object.assign(g.h,{y:192,vx:108});
    for(let i=0;i<90;i++) tick(g,STEP);
    assert.equal(g.h.vx,0);
    return g.h.x-264;
  }
  assert.ok(stopDistance('ice')>stopDistance('dirt')+15);
});

test('legacy valley stays dry until the first melt and reloads only the actual meltwater',()=>{
  const g=createGame();
  g.used=true;
  Object.assign(g.h,{x:264,y:208});
  assert.equal(g.water,undefined);
  put(g,288,176,'ice');
  tickMaterials(g,.1);
  assert.ok(wet(g,288,176));
  assert.equal(reload(g).water.cells.size,1);
});
