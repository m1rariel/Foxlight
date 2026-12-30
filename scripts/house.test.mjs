import { placement } from '../game/placement.js';
import { hold } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, promptFor, tick, STEP } from '../game/world.js';
import { stockCount, addStock } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';
import { editBlock, horizontal } from '../game/terrain.js';
import { makeFixture } from '../game/craft.js';
import { houseParts } from '../game/house.js';
import { hud } from '../game/ui.js';
import { surface } from '../game/art.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
const build = (g,material,x=288,y=192) => editBlock(g,{x,y,material,place:true});
function setup(spec) {
  const g = createGame(undefined,'fox',spec);
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used = true;
  return g;
}
function use(g) {
  tick(g,STEP,{press:true,use:true});
  for (let i=0;i<65;i++) tick(g,STEP);
}

test('sawmill blueprints are not granted by ingredients or reload',()=>{
  const g=setup();
  g.stations.push({x:248,y:208,item:'sawmill'});
  for(const [item,n] of Object.entries({plank:11,glass:2,nail:4})) addStock(g,item,n);
  const next=reload(g);
  for (const [id,item,count] of [['R136','window',1],['R137','door',1],['R138','ladder',3],['R139','slope',2]]) {
    assert.equal(next.knownRecipes.has(id),false);
    assert.equal(makeFixture(next,item),false);
    next.knownRecipes.add(id);
    assert.ok(makeFixture(next,item));
    assert.equal(stockCount(next,item),count);
  }
  for(const item of ['plank','glass','nail']) assert.equal(stockCount(next,item),0);
});

for (const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('door toggles via E, cannot close on hero and returns one kit from either half v'+(spec?.generatorVersion??1),()=>{
    let g=setup(spec);
    addStock(g,'door',1);
    assert.ok(build(g,'doorBottom'));
    assert.equal(stockCount(g,'door'),0);
    assert.equal(horizontal(g,g.h,320),282);
    g.h.x=280;
    assert.equal(promptFor(g).type,'openDoor');
    use(g);
    g=reload(g);
    assert.equal(at(g,288,176),'openDoorTop');
    assert.equal(at(g,288,192),'openDoorBottom');
    assert.equal(horizontal(g,g.h,320),320);
    g.h.x=296;
    use(g);
    assert.equal(at(g,288,192),'openDoorBottom');
    g.h.x=312; g.h.face=-1;
    assert.equal(horizontal(g,g.h,264),264);
    assert.equal(promptFor(g).type,'closeDoor');
    use(g);
    assert.equal(horizontal(g,g.h,264),310);
    for (const y of [176,192]) {
      assert.ok(editBlock(g,{x:288,y}));
      assert.equal(stockCount(g,'door'),1);
      for (const top of [176,192]) assert.equal(at(g,288,top),null);
      if(y===176) assert.ok(build(g,'doorBottom'));
    }
  });

  test('construction selection, saved orientation and exact refund v'+(spec?.generatorVersion??1),()=>{
    for(const [part,item] of Object.entries(houseParts)) {
      let g=setup(spec);
      addStock(g,item,1);
      hold(g,item);
      const app={mode:'play',px:-1,py:-1};
      hud(surface(512,288),g,0,app);
      if(item==='slope') { assert.ok(app.hits.some(h=>h.id===part)); app.slope=part; }
      assert.equal(placement(item,app).material,part);
      assert.ok(build(g,part));
      assert.equal(build(g,part),null);
      g=reload(g);
      assert.equal(at(g,288,192),part);
      assert.ok(editBlock(g,{x:288,y:192}));
      assert.equal(stockCount(g,item),1);
      assert.equal(g.professions.mining.xp,0);
    }
  });
}

test('door refuses an occupied upper cell and cannot be placed as a detached half',()=>{
  const g=setup();
  addStock(g,'door',1);
  addStock(g,'stone',1);
  assert.ok(build(g,'stone',288,176));
  for(const part of ['doorBottom','doorTop','openDoorBottom','openDoorTop']) assert.equal(build(g,part),null);
  assert.equal(at(g,288,192),null);
  assert.equal(stockCount(g,'door'),1);
});
