import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {solid,editBlock} from '../game/terrain.js';
import {wet,flow} from '../game/water.js';
import {addStock} from '../game/inventory.js';

const world=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
test('v7 lake drains through excavated floor, stops at solid rock and persists',()=>{
  const g=world(),n=g.water.cells.size;
  Object.assign(g.h,{x:2152,y:208});
  assert.ok(wet(g,2152,192));
  flow(g,.1);assert.ok(g.water.settled);
  addStock(g,'dirt',1);
  assert.equal(editBlock(g,{x:2128,y:192,material:'dirt',place:true}),null);
  for(const [x,y] of [[2144,208],[2144,224],[2160,224]]) {
    assert.ok(editBlock(g,{x,y}),String(x));
    assert.ok(!wet(g,x,y));
    for(let frame=0;frame<100;frame++)tick(g,STEP,{});
    assert.ok(wet(g,x,y));
  }
  for(let i=0;i<120;i++)flow(g,.1);
  assert.ok(g.water.settled);
  assert.equal(g.water.cells.size,n);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  for(const h of [g,loaded]) {
    for(const [x,y] of [[2144,208],[2144,224],[2160,224]]) {
      assert.ok(!solid(h,x,y));assert.ok(wet(h,x,y));
    }
    assert.ok(solid(h,2176,224));assert.ok(!wet(h,2176,224));
    assert.equal(h.water.cells.size,n);
  }
});
test('swim up through a natural basin and walk out at full speed',()=>{
  const g=world();
  Object.assign(g.h,{x:2152,y:208,grounded:false});
  tick(g,STEP,{jump:true,right:true});
  assert.ok(g.h.vy<0);
  for(let i=1;i<=480;i++) {
    tick(g,STEP,{right:true,jump:i%58===0 && g.h.x<2370});
    if(i===16)assert.ok(g.h.vx>0 && g.h.vx<100);
    if(g.h.x>=2380 && g.h.grounded)break;
  }
  assert.ok(g.h.x>=2380,JSON.stringify([g.h.x,g.h.y,g.h.hp]));
  assert.ok(!wet(g,g.h.x,g.h.y-6));assert.ok(g.h.grounded);
  assert.equal(g.h.vx,140);
});
test('old maps stay dry and an emptied lake does not refill on reload',()=>{
  assert.equal(createGame().water,undefined);
  const save=snapshot(world());save.water=[];
  assert.equal(createGame(save).water.cells.size,0);
});

test('#427 · the full fluid capacity round-trips and an extra cell rejects the save',()=>{
  const g=world(),save=snapshot(g);
  save.water=Array.from({length:4096},(_,i)=>[g.map.west+i%512*16,g.map.top+Math.floor(i/512)*16]);
  const loaded=createGame(save);
  assert.equal(loaded.used,true);
  assert.deepEqual(snapshot(loaded).water,save.water);
  save.water.push([g.map.west,g.map.top+128]);
  assert.equal(createGame(save).used,false);
});

test('#456 · restored liquids are independent, ordered and never partially applied',()=>{
  const save=snapshot(createGame());
  save.water=[[304,144,'dew'],[240,144,'water'],[272,144,'poison'],[256,144,'lava'],[288,144,'honey']];
  const loaded=createGame(save);
  assert.ok(loaded.used);
  save.water[0][0]=320;
  save.water[1][2]='honey';
  assert.deepEqual(snapshot(loaded).water,[[304,144,'dew'],[240,144],[272,144,'poison'],[256,144,'lava'],[288,144,'honey']]);
  save.water.push([256,144]);
  const invalid=createGame(save);
  assert.equal(invalid.used,false);
  assert.equal(invalid.water,undefined);
  assert.deepEqual(snapshot(createGame({...save,water:[]})).water,[]);
  delete save.water;
  assert.equal(createGame(save).water,undefined);
});
