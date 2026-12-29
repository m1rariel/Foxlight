import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { expand, put } from '../game/backpack.js';
import { addStock, removeStock, stockCount, stockRoom } from '../game/inventory.js';

function win(g=createGame({...snapshot(createGame()),x:315,bag:[999,999,999,999]})) {
  for (let i=0;i<220;i++) tick(g,STEP,{attack:true,press:i===0});
  assert.equal(g.slimes.filter(m=>m.respawn>0).length,1);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coins,0);
  return g;
}

function approach(g) {
  // A continuing combo slows movement. Assert pickup at the actual radius.
  const {x,amount}=g.coinDrops[0];
  assert.ok(amount===1 || amount===2);
  for (let i=0;i<65 && Math.abs(g.h.x-x)>18;i++) {
    assert.equal(g.coins,0);
    tick(g,STEP,{right:true});
  }
  assert.ok(Math.abs(g.h.x-x)<=18);
  assert.equal(g.coins,amount);
}

test('A defeated slime leaves one bundle until approached, across saves before and after pickup',()=>{
  const save = snapshot(win());
  const g = createGame(save);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coins,0);
  approach(g);
  assert.deepEqual(g.coinDrops,[]);
  assert.equal(stockCount(g,'spark'),1000);
  assert.equal(save.coinDrops.length,1);
  const loaded = createGame(snapshot(g));
  for (let i=0;i<120;i++) tick(loaded,STEP,{left:true});
  assert.equal(loaded.coins,save.coinDrops[0].amount);
  assert.deepEqual(loaded.coinDrops,[]);
});

for (const capacity of [30,60]) test('Coin pickup with all '+capacity+' cells occupied leaves them intact',()=>{
  const g = win();
  // The current catalogue is smaller than the pack. Fill spare cells at the model boundary.
  if (capacity===60) g.pack=expand(g.pack);
  g.pack.cells.forEach((stack,i)=>{
    if (!stack) g.pack=put(g.pack,i,{item:'stone',count:1});
  });
  const before=structuredClone(g.pack);
  assert.equal(before.cells.filter(Boolean).length,capacity);
  approach(g);
  assert.deepEqual(g.coinDrops,[]);
  assert.deepEqual(g.pack,before);
});

test('A slime spark waits through reload after the coin is picked up with full storage',()=>{
  let g=createGame({...snapshot(createGame()),x:315});
  addStock(g,'spark',999);
  addStock(g,'stone',stockRoom(g,'stone'));
  win(g);
  assert.equal(g.coinDrops[0].spark,true);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const reward=g.coinDrops[0].amount;
  approach(g);
  assert.equal(stockCount(g,'spark'),999);
  assert.equal(g.coinDrops.length,1);
  assert.equal(g.coinDrops[0].coin,false);
  assert.equal(g.coinDrops[0].spark,true);

  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const [drop]=g.coinDrops;
  assert.equal(drop.coin,false);
  assert.equal(drop.spark,true);
  removeStock(g,'stone',999);
  Object.assign(g.h,{x:drop.x,y:drop.y});
  tick(g,STEP);
  assert.equal(g.coins,reward);
  assert.equal(stockCount(g,'spark'),1000);
  assert.deepEqual(g.coinDrops,[]);
});

test('Old and malformed wallet data cannot grant coins or invalid drops',()=>{
  const old=snapshot(createGame());
  assert.equal(old.coins,undefined);
  assert.equal(old.coinDrops,undefined);
  for (const coins of [-1,1.1,'2',Infinity,2**53]) {
    const g=createGame({...old,coins,coinDrops:[null,{}, {x:0,y:Infinity},{x:1e10,y:208}]});
    assert.equal(g.coins,0);
    assert.deepEqual(g.coinDrops,[]);
  }
});
