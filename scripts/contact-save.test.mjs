import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, snapshot, STEP, tick} from '../game/world.js';
import {presets} from '../game/difficulty.js';
import {session} from '../game/session.js';

const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));
function standing(type,seed=42) {
  const g=createGame(undefined,'fox',{seed,size:'small',generatorVersion:9},presets[3]);
  const [x,y]=[...g.water.cells.values()].find(p=>p[2]===type);
  Object.assign(g.h,{x:x+8,y:y+16,hp:type==='lava'?10:90});
  g.used=true;
  tick(g,STEP);
  return g;
}

for(const type of ['lava','honey'])test(type+' keeps its pulse through repeated saves on natural terrain',()=>{
  for(const seed of [0,1,42,137,999999]) {
    const g=standing(type,seed);
    let next=createGame(saved(g));
    for(let i=1;i<=60;i++) {
      if(i===59 || i===60)next=createGame(saved(next));
      tick(g,STEP);
      tick(next,STEP);
      assert.equal(next.h.hp,g.h.hp,type+' seed '+seed+' step '+i);
      assert.equal(!!next.fallen,!!g.fallen);
    }
    assert.equal(g.h.hp,type==='lava'?0:91);
  }
});

test('hardcore session survives reopening after a lava hit until the next real pulse',()=>{
  const key='foxlight.world.v2', files=new Map([[key,JSON.stringify(saved(standing('lava')))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}},draw:()=>({})});
  play.frame(0);
  play.frame(9);
  play.save();
  assert.equal(play.status().mode,'play');
  assert.equal(JSON.parse(files.get(key)).hp,5);
  for(let i=1;i<=7;i++)play.frame(9+80*i);
  assert.equal(play.status().mode,'death');
  assert.equal(JSON.parse(files.get(key)).fallen,true);
});

test('stale, malformed and legacy fluid state cannot defer a fresh lava hit',()=>{
  const source=saved(standing('lava'));
  for(const patch of [{contactType:'honey'},{contactDelay:0},{contactDelay:.51},{contactDelay:'0.3'},
    {contactDelay:undefined,contactType:undefined}]) {
    const g=createGame({...source,...patch});
    assert.ok(g.used);
    tick(g,STEP);
    assert.ok(g.fallen);
    assert.equal(snapshot(g).contactType,undefined);
  }
});
