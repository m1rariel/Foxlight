import test from 'node:test';
import assert from 'node:assert/strict';
import {coinReward,savedTreasure} from '../game/mimic-loot.js';
import {createGame,snapshot,tick,STEP} from '../game/world.js';

for(const [zone,normal,heavy] of [
  ['valley',[1,2],[3,4]],['jungle',[2,3],[4,6]],['mushroom',[3,5],[6,8]],
  ['desert',[4,7],[8,12]],['frost',[6,10],[12,16]],
]) test(zone+' rewards cover both endpoints and scale after rounding',()=>{
  for(const [count,factor] of [1,3,5].entries()) for(const range of [normal,heavy]) {
    const g={combatSeed:42}, seen=new Set();
    for(let i=0;i<128;i++)seen.add(coinReward(g,{zone,modifiers:Array(count)},range===heavy));
    assert.deepEqual(seen,new Set(Array.from({length:range[1]-range[0]+1},(_,i)=>(range[0]+i)*factor)));
  }
});

test('Largest reward survives reload and receives the ring bonus once',()=>{
  const g=createGame();
  g.coinDrops=[{x:g.h.x,y:g.h.y,amount:80,vy:0}];
  const loaded=createGame(snapshot(g));
  loaded.h.greedRing=true;
  tick(loaded,STEP);
  const again=createGame(snapshot(loaded));
  tick(again,STEP);
  assert.equal(again.coins,96);
  assert.deepEqual(again.coinDrops,[]);
  for(const amount of [0,-1,1.5,81,Infinity])assert.deepEqual(savedTreasure({amount}),{});
});

test('#463 · old single coins and partial rewards keep their value through two loads',()=>{
  const base=snapshot(createGame());
  const ordinary=Array.from({length:80},(_,i)=>({amount:i+1}));
  const mimic=Array.from({length:16},(_,i)=>({treasure:'mimicHeart',amount:15+i}));
  for(const reward of [{},...ordinary,...mimic,{coin:false,spark:true},{coin:false,treasure:'greedRing'}]){
    const coinDrops=[{x:256,y:208,...reward}];
    const g=createGame({...base,coinDrops});
    assert.ok(g.used);
    const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.ok(loaded.used);
    assert.deepEqual(snapshot(loaded).coinDrops,coinDrops);
    tick(loaded,STEP,{});
    assert.equal(loaded.coins,reward.coin===false?0:reward.amount??1);
    assert.deepEqual(loaded.coinDrops,[]);
  }
});
