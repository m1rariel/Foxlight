import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {blocked} from '../game/terrain.js';
import {slimePose} from '../game/slime-motion.js';
import {drawHound} from '../game/desert-hound.js';

function scene(...offsets) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,biomeAt:()=> 'desert',baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:640,y:208,grounded:true,face:1});
  g.slimes=offsets.map(dx=>creature('hound',640+dx,208,'desert'));
  return g;
}
function run(g,n,input={}) {
  for(let i=0;i<n;i++)tick(g,STEP,input);
}
function until(g,predicate,input={},limit=500) {
  for(let i=0;i<limit && !predicate();i++)tick(g,STEP,input);
  assert.ok(predicate());
}

test('a howl only draws in existing neighbours and a lone hound stays quiet',()=>{
  for(const n of [1,3]) {
    const g=n===1?scene(110):scene(110,380,520),members=g.slimes.slice();
    run(g,2);
    assert.equal(g.sounds.filter(s=>s==='howl').length,n===1?0:1);
    assert.equal(g.slimes.filter(m=>m.perception.engaged).length,n===1?1:2);
    if(n===3) {
      assert.equal(members[1].perception.lastX,750);
      assert.equal(members[1].perception.visible,false);
      run(g,100);
      assert.ok(members[1].x<1020);
      assert.equal(members[2].perception.engaged,false);
    }
    assert.equal(g.slimes.length,n);
    assert.ok(members.every(m=>g.slimes.includes(m)));
  }
});

test('footsteps behind cover start a search but silence ends it without attacks through stone',()=>{
  const g=scene(108),m=g.slimes[0];
  g.map.baseAt=(x,y)=>y>=208 || (x>=688 && x<704)?'stone':null;
  run(g,15);assert.ok(!m.perception.engaged);
  until(g,()=>m.perception.searching,{right:true},35);
  const target=m.perception.lastX;
  run(g,65,{left:true});
  assert.ok(m.x<748 && m.x>=716 && !m.warning && !m.attacking);
  assert.ok(m.perception.lastX<=target);
  run(g,1600);
  assert.ok(!m.perception.engaged && !blocked(g,m.x,m.y,12,17));
  assert.equal(g.h.hp,100);
});

test('pursuit gains on a running hero and a committed leap can be dodged',()=>{
  const chase=scene(-116),pursuer=chase.slimes[0];
  run(chase,110,{right:true});
  assert.ok(chase.h.x-pursuer.x<95);
  for(const dodge of [false,true]) {
    const g=scene(-44),m=g.slimes[0];
    until(g,()=>m.warning);
    let marks=0;drawHound({line:()=>marks++},m,m.x,m.y,g.t);
    assert.ok(marks>0);
    until(g,()=>m.attacking);
    run(g,45,{right:dodge});assert.ok(m.y<208);
    until(g,()=>m.ai.state==='recover',{right:dodge});
    assert.equal(g.h.hp,dodge?100:80);
    const landed=m.x;
    run(g,21);assert.ok(m.x<landed-16);
  }
});

test('a double bite warns twice, allows retreat after the first and ends with recoil',()=>{
  for(const dodge of [false,true]) {
    const g=scene(20),m=g.slimes[0];
    until(g,()=>m.warning);assert.equal(m.ai.houndMove,'bite');
    assert.equal(m.ai.windup,.4);
    until(g,()=>m.attacking);
    assert.equal(g.h.hp,80);
    until(g,()=>m.warning);assert.ok(m.ai.second);
    assert.equal(m.ai.windup,.35);
    until(g,()=>m.ai.state==='recover',{left:dodge});
    assert.equal(g.h.hp,dodge?80:60);
    const x=m.x;run(g,20);assert.ok(m.x>x+15);
  }
});

test('one pack member jumps across to flank and leaves the escape side clear',()=>{
  const g=scene(-40,24,65),m=g.slimes[0];
  run(g,1);assert.equal(m.pack.exit,-1);assert.equal(m.ai.houndMove,'flank');
  run(g,175);assert.ok(m.x>640);
  const escape=scene(28,56,84,112,140);
  run(escape,1);
  assert.equal(escape.slimes[0].pack.exit,-1);
  tick(escape,STEP,{jump:true,left:true});
  run(escape,110,{left:true});
  assert.ok(escape.h.x<535 && escape.h.hp===100);
});

test('a sword kill briefly shortens only nearby hounds’ recovery and never adds a member',()=>{
  const g=scene(35,-44,970),[dead,near,far]=g.slimes;
  dead.hp=1;
  until(g,()=>dead.respawn>0,{slash:true});
  assert.equal(slimePose(dead,g.t).state,'death');
  assert.ok(near.angryUntil>g.t && !far.angryUntil);
  assert.equal(g.slimes.length,3);
  until(g,()=>near.ai.state==='recover');
  const t=g.t;
  until(g,()=>near.ai.state==='idle');
  assert.ok(Math.abs(g.t-t-.6)<STEP+.00001);
  until(g,()=>near.angryUntil<=g.t,{right:true});
  assert.ok(!JSON.stringify(snapshot(g)).includes('angryUntil'));
  until(g,()=>near.ai.state==='recover');
  const normal=g.t;
  until(g,()=>near.ai.state==='idle');
  assert.ok(Math.abs(g.t-normal-1)<STEP+.00001);
});

test('freeze pauses a tell, stun suppresses the bite, and a killed hound cannot strike',()=>{
  const g=scene(24),m=g.slimes[0];
  run(g,10);const time=m.ai.time;m.freeze=.25;
  run(g,20);assert.equal(m.ai.time,time);
  m.freeze=0;m.stun=.45;run(g,20);
  assert.ok(!m.attacking && !m.warning && g.h.hp===100);
  m.hp=1;until(g,()=>m.respawn>0,{slash:true});
  run(g,80);assert.equal(g.h.hp,100);
});
