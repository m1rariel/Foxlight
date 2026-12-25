import test from 'node:test';
import assert from 'node:assert/strict';
import { tickMob, mobStats, mobPose } from '../game/mob-ai.js';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { createGrid } from '../game/grid.js';
import { blocked } from '../game/terrain.js';
import { creature } from '../game/encounters.js';
import { updateMobPerception } from '../game/mob-perception.js';
import { jungleAirContact, drawJungleAir } from '../game/jungle-air.js';
import { slimePose } from '../game/slime-motion.js';
import { renderer } from '../game/render.js';

const dt=1/120;
function scene(id='heron',x=500,y=144) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null},h:{x:540,y:208,hp:100,shadow:0,face:1,grounded:true}};
  const s=mobStats[id],m={id,x,y,home:x,homeY:y,hp:s.hp,maxHp:s.hp,respawn:0,hurt:0,dir:1,phase:0,vy:0};
  g.slimes=[m];return {g,m};
}
function advance(g,m,n=1) {
  let hits=0;
  for(let i=0;i<n;i++) {
    g.t+=dt;
    if(tickMob(g,m,dt)) {hits++;m.didHit=true;}
    assert.ok(!blocked(g,m.x,m.y,12,17),m.id);
  }
  return hits;
}
function until(g,m,predicate,max=3000) {
  for(let i=0;i<max;i++) {advance(g,m);if(predicate())return;}
  assert.fail(`${m.id}: ${m.ai?.state}/${m.ai?.jungleMove}, ${m.x},${m.y}`);
}
function inputScene(id='heron',x=620,y=144) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,x,y,'jungle');g.slimes=[m];
  Object.assign(g.h,{x:x+40,y:208,grounded:true,face:-1});
  return {g,m,h:g.h};
}

test('heron leads observed running, locks its dive at the tell, and cannot retarget a reversal',()=>{
  const {g,m}=scene();g.h.x=565;
  for(let i=0;i<600 && !m.warning;i++) {g.h.x+=.15;advance(g,m);}
  assert.ok(m.warning);assert.equal(m.ai.jungleMove,'dive');
  assert.ok(m.ai.targetX>g.h.x);
  const target=m.ai.targetX;g.h.x=m.x-70;
  until(g,m,()=>m.attacking);
  assert.equal(m.ai.targetX,target);assert.ok(m.ai.vx>0 && m.ai.vy>0);
  assert.equal(advance(g,m,90),0);
  assert.equal(m.ai.state,'recover');assert.equal(m.ai.jungleStuck,true);
  const at=[m.x,m.y];advance(g,m,30);assert.deepEqual([m.x,m.y],at);
});

test('heron has a grounded lunge and takes off when crowded',()=>{
  const low=scene('heron',500,208);
  until(low.g,low.m,()=>low.m.warning);
  assert.equal(low.m.ai.jungleMove,'lunge');
  until(low.g,low.m,()=>low.m.attacking);
  assert.equal(low.m.ai.vy,0);assert.ok(low.m.ai.vx>0);
  assert.equal(advance(low.g,low.m,40),1);
  const close=scene('heron',525,208);
  advance(close.g,close.m,15);
  assert.ok(close.m.x<525 && close.m.y<200);
  assert.equal(close.m.warning,false);
});

test('dragonfly alternates direct rush, separately warned angled follow-up and local flash',()=>{
  const {g,m}=scene('dragonfly',500,160),moves=[];
  let active=false;
  for(let i=0;i<2400 && moves.length<4;i++) {
    advance(g,m);
    if(m.attacking && !active) moves.push(m.ai.jungleMove);
    active=m.attacking;
  }
  assert.deepEqual(moves,['dash','dash','angle','flash']);
  assert.equal(jungleAirContact(g,m),false);
  advance(g,m);
  assert.ok(g.h.conditions?.blind);
});

test('dragonfly warning freezes before every committed straight segment',()=>{
  const {g,m}=scene('dragonfly',500,160);
  m.ai={state:'idle',time:0,jungleCycle:1};
  for(const kind of ['dash','angle']) {
    until(g,m,()=>m.warning && m.ai.jungleMove===kind);
    const at=[m.x,m.y],target=[m.ai.targetX,m.ai.targetY];
    advance(g,m,12);assert.deepEqual([m.x,m.y],at);
    until(g,m,()=>m.attacking);
    assert.deepEqual([m.ai.targetX,m.ai.targetY],target);
    const velocity=[m.ai.vx,m.ai.vy];g.h.x+=4;
    advance(g,m,3);assert.deepEqual([m.ai.vx,m.ai.vy],velocity);
  }
});

test('flash reveals only a local visible snapshot to living neighbours',()=>{
  const {g,m}=scene('dragonfly',500,160);
  m.ai={state:'idle',time:0,jungleCycle:2};
  const ally={id:'frog',x:590,y:208,home:590,hp:3};
  const distant={...ally,x:900,home:900},dead={...ally,hp:0};
  g.slimes.push(ally,distant,dead);
  until(g,m,()=>m.attacking);advance(g,m);
  assert.ok(g.h.conditions?.blind);assert.equal(ally.heard.x,g.h.x);
  assert.equal(distant.heard,undefined);assert.equal(dead.heard,undefined);
  const revealed=g.h.x;g.h.x+=25;g.h.shadow=5;
  const sense=updateMobPerception(g,ally,dt);
  assert.equal(sense.visible,false);assert.equal(sense.engaged,true);
  assert.equal(sense.targetX,revealed);
  const time=g.h.conditions.blind.remaining;
  advance(g,m,20);assert.equal(g.h.conditions.blind.remaining,time);
});

test('flash cannot affect the hero or relay a position through newly placed cover or outside its radius',()=>{
  for(const mode of ['cover','far','safe','noclip','hidden']) {
    const {g,m}=scene('dragonfly',500,160);
    m.ai={state:'idle',time:0,jungleCycle:2};
    const ally={id:'frog',x:570,y:208,hp:3};g.slimes.push(ally);
    until(g,m,()=>m.attacking);
    if(mode==='cover') g.map.baseAt=(x,y)=>y>=208 || x>=512 && x<528?'stone':null;
    if(mode==='far') g.h.x=650;
    if(mode==='safe') g.h.x=250;
    if(mode==='noclip') g.noclip=true;
    if(mode==='hidden') g.h.shadow=5;
    advance(g,m,10);
    if(mode!=='hidden') assert.equal(g.h.conditions,undefined,mode);
    assert.equal(ally.heard,undefined,mode);
  }
});

test('air warnings cancel on concealment and terrain stops committed attacks',()=>{
  for(const id of ['heron','dragonfly']) {
    const {g,m}=scene(id,500,id==='heron'?144:160);
    until(g,m,()=>m.warning);g.h.shadow=5;
    assert.equal(advance(g,m,100),0);assert.equal(m.attacking,false);
    const wall=scene(id,500,id==='heron'?144:160);
    until(wall.g,wall.m,()=>wall.m.attacking);
    const edge=Math.ceil((wall.m.x+14)/16)*16;
    wall.g.map.baseAt=(x,y)=>y>=208 || x>=edge && x<edge+16?'stone':null;
    assert.equal(advance(wall.g,wall.m,90),0);
    assert.ok(wall.m.x<=edge-12+.001);
  }
});

test('shared freeze, damage interruption and stun suppress both flyers; tells and stuck beak remain readable',()=>{
  for(const id of ['heron','dragonfly']) {
    const {g,m}=scene(id,500,id==='heron'?144:160);
    until(g,m,()=>m.warning);
    let lines=0;const b={line:()=>lines++};
    drawJungleAir(b,m,m.x,m.y,0,g);assert.ok(lines>0);
    const time=m.ai.time;m.freeze=.3;advance(g,m,12);assert.equal(m.ai.time,time);
    m.freeze=0;m.stun=.4;assert.equal(advance(g,m,12),0);assert.equal(m.warning,false);
    m.stun=0;m.hurt=.2;advance(g,m);assert.equal(m.ai.state,'recover');
    lines=0;m.hp=0;drawJungleAir(b,m,m.x,m.y,0,g);assert.equal(lines,0);
  }
});

test('actual left input reverses a running hero after the dive tell and opens a retaliation window',()=>{
  const {g,m,h}=inputScene();
  const original=JSON.stringify(snapshot(g).grid);
  // Establish observed rightward movement before the bird enters attack range.
  h.x=655;
  for(let i=0;i<500 && !m.warning;i++) tick(g,STEP,{right:true});
  assert.ok(m.warning);const target=m.ai.targetX;
  let launched=false;
  for(let i=0;i<250;i++) {
    tick(g,STEP,{left:true});
    launched ||= m.attacking;
    if(m.ai?.state==='recover') break;
  }
  assert.ok(launched);assert.equal(m.ai.targetX,target);assert.equal(h.hp,100);
  assert.equal(m.ai.jungleStuck,true);
  assert.equal(JSON.stringify(snapshot(g).grid),original);
});

test('a naturally missed dive lands before the heron warns and performs its grounded lunge',()=>{
  const {g,m,h}=inputScene();h.x=655;
  const moves=[];let warning=false;
  for(let i=0;i<650 && moves.length<2;i++) {
    tick(g,STEP,{right:i<30});
    if(m.warning && !warning) moves.push(m.ai.jungleMove);
    warning=m.warning;
  }
  assert.deepEqual(moves,['dive','lunge']);assert.equal(m.y,208);assert.equal(h.hp,100);
  for(let i=0;i<180 && !m.attacking;i++) tick(g,STEP);
  assert.equal(m.attacking,true);assert.equal(m.ai.vy,0);
});

test('normal input and terrain permit the second angled rush without injecting an AI state',()=>{
  const {g,m,h}=inputScene('dragonfly',620,160),draw=renderer();
  let angle=false;
  for(let i=0;i<900 && !angle;i++) {
    tick(g,STEP,{left:h.x>m.x+45,right:h.x<m.x+35});
    if(m.warning || m.attacking) draw(g,{mode:'play',px:-1,py:-1});
    angle=m.attacking && m.ai.jungleMove==='angle';
  }
  assert.ok(angle);assert.ok(m.ai.vy<0);assert.ok(h.hp>0);
});

test('actual dash input protects the hero during a committed rush',()=>{
  const {g,m,h}=inputScene('dragonfly',620,160);
  for(let i=0;i<600 && !m.warning;i++)tick(g,STEP);
  while(m.warning && m.ai.time<m.ai.windup-.04)tick(g,STEP);
  tick(g,STEP,{dash:true});assert.ok(h.dash>0);
  for(let i=0;i<100 && m.ai.state!=='recover';i++)tick(g,STEP);
  assert.equal(h.hp,100);
});

test('actual movement input evades the rush while standing still takes damage',()=>{
  for(const evade of [false,true]) {
    const {g,m,h}=inputScene('dragonfly',620,160);
    for(let i=0;i<600 && !m.warning;i++) tick(g,STEP);
    assert.ok(m.warning);
    for(let i=0;i<160 && m.ai.state!=='recover';i++) tick(g,STEP,{right:evade});
    assert.equal(h.hp===100,evade);
  }
});

test('the naturally reached grounded lunge and angled follow-up each hit or can be evaded with movement input',()=>{
  for(const id of ['heron','dragonfly']) for(const evade of [false,true]) {
    const {g,m,h}=inputScene(id,620,id==='heron'?144:160);
    if(id==='heron')h.x=655;
    const kind=id==='heron'?'lunge':'angle';
    for(let i=0;i<1000 && !(m.warning && m.ai.jungleMove===kind);i++) {
      tick(g,STEP,id==='heron'?{right:i<30}:{left:h.x>m.x+45,right:h.x<m.x+35});
    }
    assert.ok(m.warning && m.ai.jungleMove===kind,kind);
    const hp=h.hp;
    for(let i=0;i<200 && m.ai.state!=='recover';i++)tick(g,STEP,{right:evade});
    assert.equal(h.hp===hp,evade,kind);
  }
});

test('local flash leaves the escape route usable with actual movement input and survives save/load',()=>{
  const {g,m,h}=inputScene('dragonfly',620,160);
  m.ai={state:'idle',time:0,jungleCycle:2};
  for(let i=0;i<600 && !h.conditions?.blind;i++) tick(g,STEP);
  assert.ok(h.conditions?.blind);
  const saved=snapshot(g),restored=createGame(saved);
  assert.ok(restored.h.conditions?.blind);
  const x=h.x;
  for(let i=0;i<24;i++) tick(g,STEP,{right:true});
  assert.ok(h.x>x+15);assert.equal(h.hp,100);
});

test('actual sword input stuns fragile flyers and their death clip ends without an active hit',()=>{
  for(const id of ['heron','dragonfly']) {
    const {g,m,h}=inputScene(id,620,208);h.x=646;h.face=-1;
    for(let i=0;i<180 && !(m.stun>0);i++) tick(g,STEP,{slash:true});
    assert.ok(m.stun>0,id);assert.equal(m.attacking,false);
    for(let i=0;i<600 && !m.respawn;i++) tick(g,STEP,{left:m.x<h.x-25,right:m.x>h.x+25,slash:true});
    assert.ok(m.respawn>0,id);assert.equal(slimePose(m,g.t)?.state,'death');
    const hp=h.hp;for(let i=0;i<110;i++)tick(g,STEP);
    assert.equal(slimePose(m,g.t),null);assert.equal(h.hp,hp);
  }
});

test('flight stride follows measured distance rather than elapsed idle time',()=>{
  const {g,m}=scene('dragonfly',500,160);g.h.x=650;
  advance(g,m);const at=[m.x,m.y],pose=mobPose(m,0).seconds;
  advance(g,m,12);
  const distance=Math.hypot(m.x-at[0],m.y-at[1]);
  assert.ok(Math.abs(distance-1.08*140*.1)<.01);
  assert.ok(mobPose(m,0).seconds>pose);
});
