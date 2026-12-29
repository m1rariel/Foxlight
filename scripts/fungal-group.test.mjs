import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { blocked } from '../game/terrain.js';

// Isolated encounter geometry; all movement, evasion and retaliation after
// placement use ordinary simulation input with the real group coordinator.
function group(members,ceiling=false) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,biomeAt:()=> 'mushroom',
    baseAt:(_,y)=>y>=208 || ceiling&&y<144?'stone':null};
  g.slimes=members.map(([id,x,y])=>creature(id,x,y,'mushroom'));
  Object.assign(g.h,{x:620,y:208,grounded:true,face:-1});
  const warnings=new Set(),attacks=new Set();
  let simultaneous=false;
  function step(input={}) {
    tick(g,STEP,input);
    for(const m of g.slimes) {
      if(m.warning)warnings.add(m.id);
      if(m.attacking)attacks.add(m.id);
      if(m.hp>0 && m.respawn<=0)assert.equal(blocked(g,m.x,m.y,12,17),false,m.id);
    }
    simultaneous ||= g.slimes.every(m=>m.warning||m.attacking);
    assert.ok(g.h.hp>0 && !g.respawn,'A joint encounter must retain a living escape');
  }
  function until(predicate,input={},limit=1500) {
    for(let i=0;i<limit;i++){step(typeof input==='function'?input(i):input);if(predicate())return;}
    assert.fail(JSON.stringify({hero:{x:g.h.x,y:g.h.y,hp:g.h.hp},
      mobs:g.slimes.map(m=>({id:m.id,x:m.x,y:m.y,state:m.ai?.state,move:m.ai?.canopyMove??m.ai?.moleMove??m.ai?.mantisMove}))}));
  }
  return {g,step,until,warnings,attacks,simultaneous:()=>simultaneous};
}

test('ceiling snail and mantis signal together; dash and running exit both committed attacks',()=>{
  const q=group([['snail',620,161],['mantis',656,208]],true);
  const [snail,mantis]=q.g.slimes,grid=JSON.stringify(snapshot(q.g).grid);
  q.until(()=>snail.warning&&mantis.warning);
  assert.equal(snail.ai.canopyMove,'drop');assert.ok(q.simultaneous());
  q.until(()=>mantis.attacking);
  q.step({dash:true,left:true});
  q.until(()=>q.attacks.has('snail')&&q.attacks.has('mantis')&&q.g.h.x<540,{left:true});
  assert.equal(q.g.h.hp,100);
  assert.equal(q.g.h.stamina,4);
  assert.ok(q.g.h.x<Math.min(snail.x,mantis.x)-48);
  assert.equal(JSON.stringify(snapshot(q.g).grid),grid);
  assert.deepEqual([...q.warnings].sort(),['mantis','snail']);
});

test('jelly discharge and mole claws leave a real exit and a sword response during discharge recovery',()=>{
  const q=group([['jelly',620,176],['mole',646,208]]);
  const [jelly,mole]=q.g.slimes,grid=JSON.stringify(snapshot(q.g).grid);
  jelly.ai={state:'idle',time:0,canopyCycle:3};
  q.until(()=>jelly.warning&&mole.warning);
  assert.equal(jelly.ai.canopyMove,'pulse');assert.ok(q.simultaneous());
  q.until(()=>jelly.ai.state==='recover',i=>({left:q.g.h.x>562}));
  assert.equal(q.g.h.hp,100);
  assert.ok(q.attacks.has('jelly')&&q.attacks.has('mole'));
  assert.ok(q.g.h.x<jelly.x-44);
  const hp=jelly.hp;
  q.until(()=>jelly.hp<hp,()=>({right:q.g.h.x<jelly.x-28,slash:true}),150);
  assert.equal(jelly.ai.state,'recover');
  assert.ok(q.g.h.hp>0);
  assert.equal(JSON.stringify(snapshot(q.g).grid),grid);
});
