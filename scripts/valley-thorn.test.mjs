import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot, hop } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { shellDamage } from '../game/mob-tactics.js';
import { blocked } from '../game/terrain.js';

function scene(id,gap) {
  const g=createGame(), h=g.h;
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,500,208,'valley');
  g.slimes=[m];
  Object.assign(h,{x:500+gap,y:208,grounded:true,face:-1});
  const run=(n=1,input={})=>{
    for(let i=0;i<n;i++){
      tick(g,STEP,input);
      assert.ok(!blocked(g,m.x,m.y-hop(m),12,17));
    }
  };
  function until(pred,input={},limit=420) {
    for(let i=0;i<limit;i++) {
      if(pred())return i;
      run(1,input);
    }
    assert.fail(JSON.stringify([g.t,m.x,h.x,m.phase,m.ai?.state,m.ai?.move,h.hp]));
  }
  return {g,m,h,run,until};
}

test('A slime commits to the lead on takeoff, misses a runner and flattens on landing',()=>{
  const {m,h,run,until}=scene('slime',30);
  until(()=>m.warning && m.phase>.8);
  until(()=>m.attacking,{right:true});
  const speed=m.hopVx, start=m.x;
  assert.ok(speed*.54>h.x-start+10);
  run(20,{right:true});
  assert.equal(m.hopVx,speed);
  until(()=>m.splat>0,{right:true});
  assert.ok(m.grounded && !m.attacking && !m.warning && !m.didHit);
  assert.equal(h.hp,100);
  assert.ok(Math.abs(m.x-start-speed*.54)<2);
  run(22);
  assert.ok(m.splat>0 && !m.warning);
});

test('Close jump is vertical, an injured slime shortens its tell without speeding up flight',()=>{
  const times=[];
  for(const fraction of [1,2/3]) {
    const {h,m,until}=scene('slime',15);
    m.hp=m.maxHp*fraction;h.inv=2;
    const start=until(()=>m.attacking);
    const air=until(()=>m.splat>0);
    assert.equal(m.x,500);assert.equal(m.hopVx,0);
    times.push({start,air});
  }
  assert.ok(times[1].start<times[0].start);
  assert.ok(Math.abs(times[0].air-times[1].air)<=1);
});

test('Slime and hedgehog land one full hit, and jumping clears a bite',()=>{
  for(const [id,gap] of [['slime',44],['hedgehog',28],['hedgehog',46]]) {
    const {h,m,until}=scene(id,gap);
    until(()=>m.warning);
    until(()=>h.hp<100);
    assert.equal(h.hp,88);assert.ok(m.didHit);
  }
  const {h,m,until}=scene('hedgehog',28);
  until(()=>m.warning && m.ai.time>.48);
  assert.equal(m.ai.move,'bite');
  until(()=>m.ai.state==='recover',{jump:true});
  assert.equal(h.hp,100);
});

test('A dodged roll crashes into rock and opens a half-second counterattack',()=>{
  const {g,h,m,run,until}=scene('hedgehog',38);
  g.map.baseAt=(x,y)=>y>=208||x>=576?'stone':null;
  until(()=>m.warning && m.ai.time>.54);
  assert.equal(m.ai.move,'roll');
  until(()=>m.stun>0,{jump:true});
  assert.equal(m.stun,.5);assert.equal(h.hp,100);
  assert.ok(m.x<=564 && !m.attacking && !m.warning);
  run(59);assert.ok(m.stun>0);
  run();assert.equal(m.stun,0);
});

test('A roll reversal has its own warning and a locked direction',()=>{
  const {m,h,run,until}=scene('hedgehog',33);
  until(()=>m.warning && m.ai.time>.54);
  until(()=>m.attacking,{jump:true});
  assert.equal(m.dir,1);
  until(()=>m.warning && m.ai.repeat);
  assert.equal(m.dir,-1);assert.ok(!m.attacking);
  assert.equal(h.hp,100);
  run(40);assert.ok(m.warning);
  until(()=>m.attacking);
  until(()=>m.didHit);
  assert.equal(h.hp,88);
  until(()=>m.ai.state==='recover');
});

test('Sword flurry closes the spines, opening restores full damage, fractions persist',()=>{
  const {m,until}=scene('hedgehog',34);
  until(()=>m.ai?.state==='shell',{attack:true,press:true});
  assert.equal(m.hp,m.maxHp-10);
  assert.equal(shellDamage(m,10),3);
  until(()=>m.ai.state==='opening');
  assert.equal(shellDamage(m,1),1);
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:222});
  const tutorial=g.slimes[0];
  assert.ok(tutorial.tutorial && tutorial.elite===false);
  const other=creature('hedgehog',tutorial.x+32,g.map.ground(tutorial.x+32),'valley');
  other.ai={state:'shell'};
  assert.equal(shellDamage(other,3),0);
  g.slimes.push(other);
  const restored=createGame(snapshot(g));
  assert.equal(restored.slimes.find(m=>m.tutorial).elite,false);
  const saved=restored.slimes.find(m=>m.id==='hedgehog');
  assert.equal(saved.shellRemainder,90);
  assert.ok(!saved.ai);
});
