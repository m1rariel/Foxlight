import test from 'node:test';
import assert from 'node:assert/strict';
import {presets,rulesFor,changeRule} from '../game/difficulty.js';
import {createGame,tick,STEP,snapshot} from '../game/world.js';
import {session} from '../game/session.js';
import {addStock,stockCount} from '../game/inventory.js';
import {durability,selectedBow} from '../game/bow.js';
import {repairBow} from '../game/craft.js';
import {deposit,take} from '../game/chest-transfer.js';
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const spec={size:'small',seed:42,generatorVersion:9};

test('defaults, saved independent choices and validation',()=>{
  assert.deepEqual(createGame().rules,presets[1]);
  assert.equal(snapshot(createGame()).rules,undefined);
  assert.deepEqual(rulesFor({hp:-1,mode:12,items:3,special:42,coins:45}),presets[1]);
  for(const key of ['hp','damage','wear','coins','items','permanent','special']){
    const rules=changeRule(presets[2],key);
    assert.deepEqual(Object.keys(rules).filter(k=>rules[k]!==presets[2][k]),[key]);
    assert.deepEqual(reload(createGame(undefined,'fox',spec,rules)).rules,rules);
  }
});
for(const [i,shots] of [200,100,80,67].entries())test('mode '+i+' contact, shot cost, persistence and repair',()=>{
  let g=createGame(undefined,'fox',undefined,presets[i]);
  assert.equal(g.rules.special,i>=2);
  const m=g.slimes[2];
  assert.equal(m.hp,[23,30,45,54][i]);
  Object.assign(g.h,{x:m.x,y:m.y,grounded:true});
  tick(g,STEP);
  assert.equal(g.h.hp,100-[3,6,9,12][i]);
  g.slimes=[];
  Object.assign(g.h,{x:168,y:208,grounded:true,vx:0,vy:0,knock:0});
  addStock(g,'bow',1);addStock(g,'arrow',shots+1);
  const shoot=()=>tick(g,STEP,{cast:{kind:'arrow',x:175,y:20}});
  shoot();
  const left=100-presets[i].wear/100;
  assert.equal(durability(selectedBow(g)),left);
  const chest={id:1,x:152,y:208,slots:Array(40).fill(null)};
  g.chests.push(chest);
  assert.equal(deposit(g,chest,'bow'),1);
  g=reload(g);
  assert.equal(take(g,g.chests[0],0),1);
  assert.equal(durability(selectedBow(g)),left);
  for(let j=1;j<shots;j++)shoot();
  assert.equal(durability(selectedBow(g)),0);
  shoot();
  assert.equal(stockCount(g,'arrow'),1);
  g.workbenches.push({x:g.h.x,y:g.h.y});
  addStock(g,'plank',1);addStock(g,'fiber',1);
  assert.ok(repairBow(g,g.pack.cells.findIndex(c=>c?.item==='bow')));
  assert.equal(durability(selectedBow(g)),100);
});
for(const worlds of [false,true])test('session edits difficulty before creation, worlds='+worlds,()=>{
  const files=new Map();
  const p=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let t=1;
  function click(id){
    p.frame(t+=16,512,288);
    for(let y=2;y<288;y+=5)for(let x=2;x<512;x+=5)if(p.point(x,y)?.id===id){
      p.pointerDown(0,x,y,false,false);p.release(0);return;
    }
    assert.fail(id);
  }
  if(worlds)click('worlds');
  click('difficulty');click('preset-3');click('rule-damage');click('rule-special');
  assert.ok(!files.has('foxlight.world.v2'));
  click('difficulty-close');click(worlds?'world-create':'create-confirm');
  assert.equal(p.status().mode,'play');
  const saved=JSON.parse(files.get('foxlight.world.v2'));
  const expected={...presets[3],damage:50,special:false};
  assert.deepEqual(saved.rules,expected);
  assert.deepEqual(createGame(saved).rules,expected);
});
