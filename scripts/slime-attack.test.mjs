import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, STEP, hop, snapshot} from '../game/world.js';
import {slimePose} from '../game/slime-motion.js';
import {drawCreature} from '../game/creature-art.js';
import {Screen} from '../game/art.js';

function setup(x=354) {
  const g=createGame(), m=g.slimes[2];
  Object.assign(m,{phase:0,grounded:true,y:208,vy:0});
  Object.assign(g.h,{x,y:208});
  return {g,m};
}
function run(g,n) {
  for(let i=0;i<n;i++) tick(g,STEP);
}

test('Contact is harmless during idle and warning, then hits once even without immunity',()=>{
  const {g,m}=setup();
  assert.equal(slimePose(m,0).state,'idle');
  run(g,60);
  assert.equal(slimePose(m,g.t).state,'tell');
  assert.equal(g.h.hp,100);
  while(m.phase+STEP<=0.9) tick(g,STEP);
  assert.equal(g.h.hp,100);
  tick(g,STEP);
  assert.equal(slimePose(m,g.t).state,'attack');
  assert.ok(m.attacking && !m.grounded);
  assert.equal(g.h.hp,80);
  Object.assign(g.h,{inv:0,knock:0,hurt:0,vx:0,vy:0,y:208});
  run(g,70);
  assert.ok(m.grounded && !m.attacking);
  assert.equal(g.h.hp,80);
});

test('A peaceful hop cannot turn into an attack mid-air',()=>{
  const {g,m}=setup(256);
  run(g,130);
  assert.equal(slimePose(m,g.t).state,'move');
  assert.ok(!m.grounded);
  g.h.x=m.x;
  run(g,65);
  assert.equal(g.h.hp,100);
});

test('A late collision before landing hits, contact after landing does not',()=>{
  for(const steps of [167,176]) {
    const {g,m}=setup(434);
    run(g,steps);
    assert.equal(g.h.hp,100);
    assert.equal(m.grounded,steps===176);
    Object.assign(g.h,{x:m.x,y:208});
    tick(g,STEP);
    assert.equal(g.h.hp,steps===167?80:100);
  }
});

test('Attack tracks physical feet at apex, hit pose and landing without a second ascent',()=>{
  const {g,m}=setup(434);
  const seen=new Set();
  for(let i=0;i<196;i++){
    tick(g,STEP);
    const pose=slimePose(m,g.t);
    if(pose.state!=='attack') continue;
    const b=new Screen(96,288), y=m.y-hop(m);
    const {index}=drawCreature(b,'slime',pose.state,pose.seconds,48,y,1,true);
    seen.add(index);
    const bottom=Math.floor(b.data.findLastIndex(Boolean)/96);
    assert.ok(Math.abs(bottom-y)<=2,[index,bottom,y].join(' '));
    if(index===5) assert.ok(y>=189.99 && y<=192);
  }
  assert.equal(seen.size,12);
});

test('Damage and death are local to the hit slime and reload skips the death replay',()=>{
  const {g,m}=setup(315);
  tick(g,STEP,{slash:true,press:true});
  run(g,25);
  assert.equal(slimePose(m,g.t).state,'hurt');
  for(let i=0;i<400 && !m.respawn;i++) tick(g,STEP,{attack:true});
  assert.equal(slimePose(m,g.t)?.state,'death');
  const next=createGame(snapshot(g));
  assert.ok(next.used);
  assert.equal(slimePose(next.slimes[2],next.t),null);
  run(g,108);
  assert.equal(slimePose(m,g.t),null);
});
