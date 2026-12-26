import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { mobStats } from '../game/mob-ai.js';
import { poiseLimit, strikePoise, tickPoise, stunHero, tickStun } from '../game/poise.js';

function scene(id,gap=40) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
  const m=creature(id,500,208,'valley');
  g.slimes=[m];
  Object.assign(g.h,{x:500-gap,y:208,face:1});
  return {g,h:g.h,m};
}

test('Poise depends on the species tier, never remaining HP; elite profiles tested in isolation',()=>{
  for(const [id,elite,n] of [['wasp',false,1],['slime',false,2],['stump',false,3],
    ['golem',false,5],['boar',false,6],['stump',true,7],['golem',true,10],['mimic',false,10]]) {
    const m={id,elite,hp:1,warning:true};
    assert.equal(poiseLimit(m,mobStats[id]),n,id);
    for(let i=1;i<=n;i++)assert.equal(strikePoise(m,mobStats[id]),i===n,id);
    assert.equal(m.stun,.5);
    assert.equal(m.poiseDamage,0);
  }
});

test('Recovery waits two seconds after the latest hit then restores one point per second',()=>{
  const m={hp:4,hitAt:0};
  const s=mobStats.stump;
  strikePoise(m,s);
  tickPoise(m,1.9,1.9);
  m.hitAt=1.9;
  strikePoise(m,s);
  tickPoise(m,2,3.9);
  assert.equal(m.poiseDamage,2);
  tickPoise(m,.5,4.4);
  assert.equal(m.poiseDamage,1.5);
  tickPoise(m,2,6.4);
  assert.equal(m.poiseDamage,0);
});

test('No accumulation for half a second of stun plus exactly one second of protection',()=>{
  for(const hz of [60,120]) {
    const m={hp:2,id:'wasp'};
    const s=mobStats.wasp;
    assert.ok(strikePoise(m,s));
    for(let i=1;i<=1.5*hz;i++){
      tickPoise(m,1/hz,i/hz);
      assert.equal(m.stun>0,i<hz/2);
      assert.equal(strikePoise(m,s),i===1.5*hz);
      assert.equal(m.poiseDamage,0);
    }
  }
});

test('Sword breaks a living slime on hit two; body is safe for 60 simulation steps only',()=>{
  const {g,h,m}=scene('slime');
  for(let i=0;i<120 && !m.stun;i++)tick(g,STEP,{slash:true});
  assert.equal(m.hp,1);
  assert.equal(m.stun,.5);
  h.x=m.x;
  while(g.stop>0)tick(g,STEP);
  for(let i=1;i<60;i++) {
    tick(g,STEP);
    assert.ok(m.stun>0 && !m.attacking && !m.warning);
    assert.equal(h.hp,100);
  }
  tick(g,STEP);
  assert.equal(m.stun,0);
  assert.equal(h.hp,90);
  assert.equal(h.stun,0);
});

test('Held sword interrupts ball preparation but a charging boar strikes through three swings',()=>{
  for(const id of ['scarab','boar']){
    const {g,m,h}=scene(id);
    for(let i=0;i<22;i++)tick(g,STEP,{slash:true});
    assert.equal(m.hp,4);
    assert.equal(m.ai.state,id==='scarab'?'recover':'warning');
    if(id==='boar'){
      for(let i=0;i<200 && h.hp===100;i++)tick(g,STEP,{slash:true});
      assert.equal(m.hp,1); // The third swing rounds 3.6 cumulative damage to four.
      assert.equal(h.hp,60);
      assert.equal(h.stun,.4);
    }
  }
});

test('Only four attacks stun, never contact. Input resumes on step 48 and immunity ends 360 steps later',()=>{
  for(const id of ['boar','ibex','golem','doll','crab','stump']) {
    const {g,h,m}=scene(id,id==='golem'?40:28);
    for(let i=0;i<220 && h.hp===100;i++)tick(g,STEP);
    assert.ok(m.didHit,id);
    if(id==='crab'||id==='stump'){assert.equal(h.stun,0);continue;}
    assert.equal(h.stun,.4,id);
    const stamina=h.stamina;
    for(let i=1;i<48;i++){
      tick(g,STEP,{dash:true,jump:true,slash:true,right:true});
      assert.ok(h.stun>0 && !h.dash && !h.action && !h.vx && !h.buffer);
      assert.equal(h.stamina,stamina);
    }
    tick(g,STEP,{dash:true});
    assert.ok(h.dash>0 && !h.stun);
    for(let i=1;i<=360;i++){
      tickStun(h,STEP);
      stunHero(h,mobStats[id]);
      assert.equal(h.stun>0,i===360);
    }
    const touch=scene(id,8);
    tick(touch.g,STEP);
    assert.ok(touch.h.hp<100 && !touch.h.stun);
  }
});

test('An unmodified golem retaliates before the fifth sword hit breaks its poise',()=>{
  const {g,h,m}=scene('golem',35);
  // Space ordinary non-critical attacks beyond the combo but within poise decay.
  g.combatSeed=1;
  let started=-200;
  const hp=[];
  for(let i=0;i<1100 && !m.stun;i++){
    const before=m.hp;
    const action=h.action;
    tick(g,STEP,{slash:i-started>=200,right:h.x<m.x-35});
    if(!action && h.action)started=i;
    if(m.hp!==before)hp.push([m.hp,h.hp]);
  }
  assert.deepEqual(hp,[[5,100],[4,60],[3,60],[2,60],[1,60]]);
  assert.equal(m.stun,.5);
  assert.ok(!m.warning && !m.attacking);
});
