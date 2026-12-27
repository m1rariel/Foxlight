import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {makeFixture} from '../game/craft.js';
import {addStock,stockCount} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {healthLimit,savedHealth} from '../game/vitals.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function cook(g,item) {
  const potion=item==='healingPotion';
  g.knownRecipes.add(potion?'R124':'R129');
  g.stations.push({x:potion?280:232,y:208,item:potion?'alchemy':'kitchen'});
  for(const [id,count] of Object.entries(potion?{berry:4,vial:2}:{crop:4}))addStock(g,id,count);
  for(let i=0;i<2;i++)assert.ok(makeFixture(g,item));
  assert.equal(stockCount(g,item),2);
}
function use(g,item) {
  const app={};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  const ok=editPack(g,app,'consume');
  if(ok)assert.equal(editPack(g,app,'consume'),false);
  return ok;
}
for(const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('R124 heals once, rejects full health and persists v'+(spec?.generatorVersion??1),()=>{
    let g=createGame(undefined,'fox',spec);
    cook(g,'healingPotion');
    assert.equal(use(g,'healingPotion'),false);
    g.h.hp=74;
    assert.ok(use(g,'healingPotion'));
    g=reload(g);
    assert.equal(g.h.hp,94);assert.equal(stockCount(g,'healingPotion'),1);
    assert.ok(use(g,'healingPotion'));
    assert.equal(g.h.hp,100);assert.equal(stockCount(reload(g),'healingPotion'),0);
  });
  test('R129 only raises cap, persists remaining time, expires at 180s v'+(spec?.generatorVersion??1),()=>{
    let g=createGame(undefined,'fox',spec);
    cook(g,'soup');cook(g,'healingPotion');
    assert.ok(use(g,'soup'));assert.equal(use(g,'soup'),false);
    assert.equal(healthLimit(g.h),110);assert.equal(g.h.hp,100);
    assert.ok(use(g,'healingPotion'));
    for(let i=0;i<60/STEP;i++)tick(g,STEP,{});
    g=reload(g);assert.equal(g.h.hp,110);
    assert.equal(stockCount(g,'soup'),1);assert.ok(Math.abs(g.h.soupTime-120)<1e-6);
    for(let i=1;i<120/STEP;i++)tick(g,STEP,{});
    assert.equal(healthLimit(g.h),110);
    tick(g,STEP,{});
    assert.equal(healthLimit(g.h),100);assert.equal(g.h.hp,100);
    assert.equal(reload(g).h.soupTime,undefined);
  });
}
test('invalid bonus cannot authorize excess health',()=>{
  for(const soupTime of [-1,0,181,Infinity,'180'])assert.equal(savedHealth({hp:110,hpUnit:'hp',soupTime}),null);
});

test('rest restores the active cap without clearing or restarting the meal timer',()=>{
  const g=createGame();
  cook(g,'soup');assert.ok(use(g,'soup'));
  Object.assign(g.h,{x:109,y:g.map.ground(109),grounded:true,hp:50});
  for(let i=0;i<90;i++)tick(g,STEP,{press:i===0,use:true});
  assert.equal(g.h.hp,110);
  assert.ok(Math.abs(g.h.soupTime-(180-90*STEP))<1e-7);
});
