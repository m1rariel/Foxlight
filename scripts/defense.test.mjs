import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { defend, updateGuard } from '../game/defense.js';
import { mobStats } from '../game/mob-ai.js';

function scene(stamina=5){
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true,stamina});
  g.slimes=[];
  return g;
}
const guard={guard:true};
function touch(g,dir=1,jump=false){
  const m=creature('slime',g.h.x+dir*8,208,'valley');
  if(jump)m.phase=.9;
  g.slimes.push(m);
  return m;
}
test('frontal contact spends two, exhausted guard drains the remainder, rear hits bypass guard',()=>{
  for(const n of [5,2,1,0]) for(const dir of [1,-1]){
    const g=scene(n);
    touch(g,dir);
    tick(g,STEP,guard);
    assert.equal(g.h.hp,dir===1&&n>=2?97:90);
    assert.equal(g.h.stamina,dir===1?Math.max(0,n-2):n);
    assert.equal(g.h.parryFlash,0);
  }
});
test('an explicit strike parries on contact, no free immunity against another source',()=>{
  const g=scene(),m=touch(g,1,true);
  tick(g,STEP,guard);
  assert.equal(g.h.hp,100);
  assert.equal(g.h.stamina,3);
  assert.ok(m.stun>0 && g.h.parryFlash>0 && g.sounds.includes('parry'));
  assert.equal(g.stop,0);
  touch(g,-1);
  tick(g,STEP,guard);
  assert.equal(g.h.hp,90);
});
test('press window does not refresh while held, late input never refunds a hit',()=>{
  for(const n of [21,22]){
    const g=scene();
    for(let i=0;i<n;i++)tick(g,STEP,guard);
    touch(g,1,true);
    tick(g,STEP,guard);
    assert.equal(g.h.hp,n===21?100:94);
  }
  const g=scene();
  touch(g,1,true);
  tick(g,STEP);
  tick(g,STEP,guard);
  assert.equal(g.h.hp,80);
});
test('projectile callback and area attacks can be blocked but never parried',()=>{
  for(const id of [null,'puffball','golem']) {
    const g=scene();
    updateGuard(g.h,guard,STEP);
    assert.equal(defend(g,id && {id},mobStats[id],true,-8,20),6);
    assert.equal(g.h.stamina,3);
    assert.equal(g.h.parryFlash,0);
    assert.ok(!g.sounds.includes('parry'));
  }
});
test('guard slows movement and pauses recovery until released, reload releases held input',()=>{
  const g=scene(3),free=scene();
  for(let i=0;i<180;i++){
    tick(g,STEP,{guard:true,right:true});
    tick(free,STEP,{right:true});
  }
  assert.ok(g.h.x>500 && g.h.x<free.h.x);
  assert.equal(g.h.stamina,3);
  assert.ok(!createGame(snapshot(g)).h.guarding);
  for(let i=0;i<180;i++)tick(g,STEP);
  assert.ok(g.h.stamina>3);
});
test('only ordinary sword recovery can be cancelled with guard',()=>{
  for(const [t,heavy,allowed] of [[.05,false,false],[.21,false,false],[.27,true,false],[.27,false,true]]){
    const g=scene();
    g.h.action={tool:0,t,heavy};
    tick(g,STEP,guard);
    assert.equal(g.h.guarding,allowed);
    assert.equal(!g.h.action,allowed);
  }
});

test('the 180 ms endpoint counts, a later strike is blocked instead',()=>{
  for(const delay of [.179999,.18,.180001]){
    const g=scene();
    updateGuard(g.h,guard,STEP);
    updateGuard(g.h,guard,delay);
    const m=creature('boar',520,208,'valley');
    assert.equal(defend(g,m,mobStats.boar,true,-20,40),delay<=.18?0:12);
    assert.equal(m.poiseDamage||0,delay<=.18?3:0);
  }
});

test('a grab or an area attack from a melee species cannot be parried',()=>{
  for(const [id,ai] of [['mimic',{move:'grab',mimicMove:'tongue'}],
    ['crab',{move:'grab'}],['frog',{move:'splash'}],['jelly',{canopyMove:'pulse'}]]) {
    const g=scene();
    updateGuard(g.h,guard,STEP);
    assert.equal(defend(g,{id,ai},mobStats[id],true,-8,20),6,id);
    assert.equal(g.h.stamina,3);
    assert.equal(g.h.parryFlash,0);
    assert.ok(!g.sounds.includes('parry'));
  }
  const g=scene();
  g.h.grab={mob:{id:'crab'}};
  updateGuard(g.h,guard,STEP);
  assert.equal(g.h.guarding,false);
});
