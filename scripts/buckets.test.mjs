import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { bucketAt, bucketOf } from '../game/buckets.js';
import { loadWater, fluidAt, fluidTypes } from '../game/water.js';
import { editBlock } from '../game/terrain.js';
import { session } from '../game/session.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function setup(type) {
  const g=createGame();
  g.used=true;
  Object.assign(g.h,{x:264,y:208});
  addStock(g,'bucket',1);
  loadWater(g,{water:[[288,192,type]]});
  return g;
}

for(const type of fluidTypes) test('one '+type+' bucket survives reload and pours exactly once',()=>{
  const g=setup(type);
  const full=bucketOf(type);
  assert.equal(bucketAt(g,288,192,'bucket'),full);
  assert.equal(fluidAt(g,288,192),null);
  assert.equal(stockCount(g,full),1);
  assert.equal(stockCount(g,'bucket'),0);
  const next=reload(g);
  assert.equal(bucketAt(next,480,192,full),false);
  assert.equal(bucketAt(next,288,208,full),false);
  assert.equal(bucketAt(next,240,192,full),'bucket');
  assert.equal(bucketAt(next,288,192,full),false);
  assert.equal(stockCount(next,'bucket'),1);
  assert.equal(fluidAt(reload(next),240,192),type);
});

test('a stack that cannot split refuses a fill without losing a bucket or liquid',()=>{
  const g=setup('dew');
  addStock(g,'bucket',1);
  for (let i=0;i<g.pack.cells.length;i++) g.pack.cells[i]??={item:'wood',count:999};
  const before=snapshot(g);
  assert.equal(bucketAt(g,288,192,'bucket'),false);
  assert.deepEqual(snapshot(g),before);
});

function line() {
  const g=setup('honey');
  for(const [x,material] of [[224,'tank'],[240,'pipe'],[256,'pump'],[272,'tank']]) {
    addStock(g,material,1);
    assert.ok(editBlock(g,{x,y:192,material,place:true}));
  }
  assert.equal(bucketAt(g,288,192,'bucket'),'honeyBucket');
  assert.equal(bucketAt(g,224,192,'honeyBucket'),'bucket');
  assert.equal(editBlock(g,{x:224,y:192}),null);
  return g;
}

test('source, route and partial pump cycle persist and a break stops the transfer',()=>{
  const g=line();
  g.decor[2].enabled=true;
  const wait=(world,n)=>{for(let i=0;i<n;i++)tick(world,STEP);};
  wait(g,60);
  let next=reload(g);
  assert.ok(Math.abs(next.decor[2].elapsed-.5)<1e-8);
  wait(next,60);
  next=reload(next);
  assert.equal(next.decor[0].amount,0);
  assert.equal(next.decor[3].amount,1);
  assert.equal(next.decor[3].liquid,'honey');
  next.decor[2].reverse=true;
  assert.ok(editBlock(next,{x:240,y:192}));
  wait(next,180);
  assert.equal(next.decor.at(-1).amount,1);
  assert.equal(bucketAt(next,272,192,'bucket'),'honeyBucket');
  assert.equal(stockCount(next,'honeyBucket'),1);
  assert.equal(next.decor.at(-1).amount,0);
});

test('game pointer selects a bucket, fills it and uses the same shortcut to empty it',()=>{
  const g=setup('water');
  const files=new Map([['foxlight.valley.v1',JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>play.frame(now+=50,512,288);
  const click=(x,y,right=false)=>{play.pointerDown(1,x,y,right,false);play.release(1);frame();};
  const read=()=>{play.save();return createGame(JSON.parse(files.get('foxlight.valley.v1')));};
  frame();play.keyDown('Digit2');frame();
  for (const id of ['plumbing-list','plumbing:bucket']) {
    const hit=play.point(18,id==='plumbing-list'?148:168);
    assert.equal(hit?.id,id);
    click(hit.x+3,hit.y+3);
  }
  click(296-Math.round(read().cam),200,true);
  assert.equal(stockCount(read(),'waterBucket'),1);
  click(248-Math.round(read().cam),200,true);
  assert.equal(fluidAt(read(),240,192),'water');
});
