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
