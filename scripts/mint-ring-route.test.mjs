import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,STEP,tick,beds,promptFor,ready} from '../game/world.js';
import {addStock,removeStock,stockCount} from '../game/inventory.js';
import {editPack,selectSlot} from '../game/pack-controls.js';
import {makeFixture} from '../game/craft.js';
import {placeStation} from '../game/chest-placement.js';
import {healthLimit,staminaLimit,restoreVitals,tickSoup,recoverStamina} from '../game/vitals.js';
const world=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function stand(g,x,y=g.map.ground(x)){
  Object.assign(g.h,{x,y,vx:0,vy:0,grounded:true});
}
function run(g,n){for(let i=0;i<n;i++)tick(g,STEP);}
function use(g){
  tick(g,STEP,{use:true,press:true});
  run(g,65);
}
function select(g,item,app){
  const i=g.pack.cells.findIndex(c=>c?.item===item);
  assert.ok(i>=0);
  editPack(g,app,'cell:'+i);
  assert.equal(app.packSelection.item,item);
}
test('bank to mint, 12 seconds across a reload, harvest once and retain valley beacon crop',()=>{
  let g=world();
  const site=g.workshopSites.find(p=>p.item==='mintSeeds');
  stand(g,site.x,site.y);
  use(g);
  const app={};
  select(g,'mintSeeds',app);
  assert.ok(editPack(g,app,'slot7'));
  assert.ok(selectSlot(g,app,7));
  stand(g,beds[0]);
  assert.equal(promptFor(g).label,'Посадить мяту');
  use(g);
  assert.equal(stockCount(g,'mintSeeds'),0);
  assert.equal(g.cropKinds[0],'mint');
  run(g,1200);
  g=reload(g);
  assert.equal(g.cropKinds[0],'mint');
  assert.ok(g.crops[0]>9 && g.crops[0]<12);
  assert.equal(promptFor(g).type,'growing');
  run(g,Math.round((12-g.crops[0])/STEP)-1);
  assert.equal(promptFor(g).type,'growing');
  tick(g,STEP);
  assert.equal(promptFor(g).type,'pick');
  for(const id of ['wood','stone','spark'])addStock(g,id,1);
  const fruit=g.fruit;
  use(g);
  assert.equal(stockCount(g,'mint'),1);
  assert.equal(g.fruit,fruit);
  assert.equal(ready(g),false);
  use(g);
  assert.equal(g.cropKinds[0],'crop');
  assert.equal(stockCount(g,'mint'),1);
  run(g,1080);
  use(g);
  assert.ok(ready(g));
  assert.equal(stockCount(g,'mint'),1);
  assert.equal(stockCount(g,'crop'),1);
  assert.equal(g.professions.harvested.length,2);
});
test('full pack retains ripe mint, including across a reload',()=>{
  let g=world();
  stand(g,beds[1]);
  g.cropKinds[1]='mint';g.crops[1]=12;
  g.pack.cells=g.pack.cells.map(c=>c??{item:'stone',count:1});
  use(g);
  assert.equal(g.crops[1],12);
  g=reload(g);
  assert.equal(promptFor(g).type,'pick');
  removeStock(g,'stone',1);
  use(g);
  assert.equal(stockCount(g,'mint'),1);
  assert.equal(g.crops[1],-1);
});
test('craft bronze, install the jeweler, wear both rings and restore limits from owned stock',()=>{
  let g=world();
  g.used=true;
  stand(g,264,208);
  g.workbenches.push({x:280,y:208});
  g.stations.push({x:232,y:208,item:'furnace'});
  assert.ok(!g.knownRecipes.has('R009'));
  for(const [id,n] of Object.entries({plank:4,iron:2,silver:3,copper:4,tin:1,wood:1}))addStock(g,id,n);
  assert.ok(makeFixture(g,'bronze'));
  assert.equal(stockCount(g,'bronze'),3);
  assert.ok(makeFixture(g,'jeweler'));
  assert.ok(!makeFixture(g,'heartRing'));
  g.h.face=-1;
  assert.ok(placeStation(g,'jeweler'));
  for(const [item,slot] of [['heartRing','ring1'],['trailRing','ring2']]){
    assert.ok(makeFixture(g,item));
    const app={packFilter:'equipment'};
    select(g,item,app);
    assert.ok(editPack(g,app,'wear:'+slot));
  }
  for(const item of ['plank','iron','silver','copper','tin','wood'])assert.equal(stockCount(g,item),0);
  assert.equal(stockCount(g,'bronze'),2);
  g.h.soupTime=1;
  restoreVitals(g.h);
  g=reload(g);
  assert.equal(g.h.hp,115);
  assert.equal(g.h.stamina,10);
  tickSoup(g.h,1);
  assert.equal(g.h.hp,105);
  g.h.stamina=4;
  recoverStamina(g.h,5);
  assert.equal(g.h.stamina,10);
  removeStock(g,'heartRing',1);
  assert.equal(g.h.hp,100);
  assert.equal(g.gear.ring1,undefined);
  assert.equal(staminaLimit(g.h),10);
  removeStock(g,'trailRing',1);
  assert.equal(g.h.stamina,5);
  assert.equal(healthLimit(g.h),100);
});
