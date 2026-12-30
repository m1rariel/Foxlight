import test from 'node:test';
import assert from 'node:assert/strict';
import { tickMob } from '../game/mob-ai.js';
import { health } from '../game/encounters.js';
import { createGrid } from '../game/grid.js';
import { coordinatePack } from '../game/mob-pack.js';
import { blocked } from '../game/terrain.js';
import { airContact,drawAir } from '../game/valley-air.js';

const dt=1/120;
function scene(id='wasp',x=500,y=160) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null},h:{x:540,y:208,hp:100,shadow:0,face:1,grounded:true}};
  const hp=health(id),m={id,x,y,home:x,homeY:y,hp,maxHp:hp,respawn:0,hurt:0,dir:1,phase:0,vy:0};
  g.slimes=[m]; return {g,m};
}
function advance(g,m,n=1) {
  let hits=0;
  for(let i=0;i<n;i++) {
    g.t+=dt;
    if(tickMob(g,m,dt)) {hits++;m.didHit=true;}
    assert.ok(!blocked(g,m.x,m.y,12,17));
  }
  return hits;
}
function until(g,m,predicate,max=1800) {
  for(let i=0;i<max;i++) {advance(g,m);if(predicate())return;}
  assert.fail(`${m.id}: state ${m.ai?.state}, move ${m.ai?.airMove}, x ${m.x}, y ${m.y}`);
}
test('wasp cycles diagonal sting, horizontal rush and harmless false approach with tells',()=>{
  const {g,m}=scene();
  for(const kind of ['sting','dash','feint']) {
    until(g,m,()=>m.warning && m.ai.airMove===kind);
    const target=[m.ai.targetX,m.ai.targetY];
    until(g,m,()=>m.attacking);
    assert.deepEqual([m.ai.targetX,m.ai.targetY],target);
    if(kind==='sting') assert.ok(m.ai.vy>0);
    if(kind==='dash') assert.equal(m.ai.vy,0);
    if(kind==='feint') assert.equal(airContact(g,m),false);
    until(g,m,()=>m.ai.state==='recover');
    until(g,m,()=>m.ai.state==='idle');
  }
});
test('two wasps reserve alternating attacks from different sides',()=>{
  const {g,m}=scene();
  const other={...m,x:580,home:580,dir:-1};g.slimes.push(other);
  const launches=[],sides=[];let last=null;
  for(let i=0;i<1800 && launches.length<4;i++) {
    g.t+=dt; coordinatePack(g,false,dt);
    for(const w of g.slimes) tickMob(g,w,dt);
    assert.ok(g.slimes.filter(w=>w.warning||w.attacking).length<=1);
    const active=g.slimes.find(w=>w.warning);
    if(active && active!==last) {launches.push(active);sides.push(Math.sign(active.x-g.h.x));last=active;}
    if(!active && !g.slimes.some(w=>w.attacking))last=null;
  }
  assert.ok(launches.length>=4);
  assert.notEqual(launches[0],launches[1]);assert.notEqual(launches[1],launches[2]);
  assert.notEqual(sides[0],sides[1]);
});
test('magpie low pass can be jumped, then climbs and dives at the observed target',()=>{
  const {g,m}=scene('magpie');g.h.x=556;
  until(g,m,()=>m.warning);
  assert.equal(m.ai.airMove,'pass');
  assert.ok(Math.abs(m.y-(g.h.y-8))<5);
  until(g,m,()=>m.attacking);
  g.h.y=150;g.h.grounded=false;
  assert.equal(advance(g,m,50),0);
  const low=m.y;
  advance(g,m,60);assert.ok(m.y<low-20);
  g.h.y=208;g.h.grounded=true;
  until(g,m,()=>m.warning && m.ai.airMove==='dive');
  const target=m.ai.targetX;g.h.x-=100;
  until(g,m,()=>m.attacking);
  assert.equal(m.ai.targetX,target);assert.ok(m.ai.vy>0);
});
test('magpie uses a local tail strike and immediately withdraws at critical HP',()=>{
  const {g,m}=scene('magpie',520,200);
  until(g,m,()=>m.warning);assert.equal(m.ai.airMove,'tail');
  until(g,m,()=>m.attacking);
  g.h.x=m.x+m.ai.dir*30;assert.equal(airContact(g,m),true);
  g.h.x=m.x-m.ai.dir*15;assert.equal(airContact(g,m),false);
  m.hp=1;const x=m.x,y=m.y;advance(g,m,12);
  assert.ok(m.x>x && m.y<y);assert.equal(m.attacking,false);
});
test('air tells cancel on concealment and terrain blocks committed flight',()=>{
  for(const id of ['wasp','magpie']) {
    const {g,m}=scene(id);
    until(g,m,()=>m.warning);g.h.shadow=4;
    assert.equal(advance(g,m,120),0);assert.equal(m.attacking,false);
    const wall=scene(id);wall.g.h.x=620;
    wall.g.map.baseAt=(x,y)=>y>=208 || (x>=560 && x<576)?'stone':null;
    assert.equal(advance(wall.g,wall.m,480),0);assert.ok(wall.m.x<=548);
  }
});
test('fragile air attacks interrupt on damage, freeze pauses tells, and dead birds draw no effects',()=>{
  for(const id of ['wasp','magpie']) {
    const {g,m}=scene(id);
    until(g,m,()=>m.warning);const time=m.ai.time;
    m.freeze=.3;advance(g,m,12);assert.equal(m.ai.time,time);
    m.freeze=0;m.hurt=.2;advance(g,m);assert.equal(m.ai.state,'recover');
    let lines=0;const b={line:()=>lines++};
    m.hurt=0;m.warning=true;drawAir(b,m,m.x,m.y,0,g);assert.ok(lines>0);
    lines=0;m.hp=0;drawAir(b,m,m.x,m.y,0,g);assert.equal(lines,0);
  }
});
test('new cover interrupts each committed flying trajectory without crossing the wall',()=>{
  for(const id of ['wasp','magpie']) {
    const {g,m}=scene(id);g.h.x=548;
    until(g,m,()=>m.attacking);
    // A solid column appears after launch, while the trajectory is committed.
    const edge=Math.ceil((m.x+14)/16)*16;
    g.map.baseAt=(x,y)=>y>=208 || (x>=edge && x<edge+16)?'stone':null;
    assert.equal(advance(g,m,160),0);
    assert.ok(m.x<=edge-12+.001);
  }
});
test('dash and dive inflict exactly one attack contact along their committed paths',()=>{
  for(const [id,kind,y] of [['wasp','dash',200],['magpie','dive',144]]) {
    const {g,m}=scene(id,500,y);
    m.ai={state:'idle',time:0,airCycle:1,airObserved:true};
    until(g,m,()=>m.warning);assert.equal(m.ai.airMove,kind);
    let hits=0;
    for(let i=0;i<150 && m.ai.state!=='recover';i++) hits+=advance(g,m);
    assert.equal(hits,1,kind);
  }
});
test('nearby wasp first retreats and magpie watches from above before descending',()=>{
  const near=scene('wasp');near.g.h.x=512;
  advance(near.g,near.m,14);
  assert.ok(near.m.x<490 && near.m.y<160);assert.equal(near.m.warning,false);
  const bird=scene('magpie');
  advance(bird.g,bird.m,24);
  assert.equal(bird.m.x,500);assert.ok(bird.m.y<160);assert.equal(bird.m.warning,false);
});
test('recovery flies toward the committed escape point without tracking a hidden hero',()=>{
  for(const id of ['wasp','magpie']) {
    const a=scene(id),b=scene(id);
    until(a.g,a.m,()=>a.m.ai.state==='recover');until(b.g,b.m,()=>b.m.ai.state==='recover');
    a.g.h.shadow=b.g.h.shadow=4;b.g.h.x+=40;b.g.h.y-=50;
    advance(a.g,a.m,36);advance(b.g,b.m,36);
    assert.equal(a.m.x,b.m.x,id);assert.equal(a.m.y,b.m.y,id);
  }
});
test('wasps starting on the same side cross above and alternate their approach sides',()=>{
  const {g,m}=scene();m.x=m.home=580;
  const other={...m,x:620,home:620};g.slimes.push(other);
  const attacks=[];let active=null;
  for(let i=0;i<2400 && attacks.length<3;i++) {
    g.t+=dt;coordinatePack(g,false,dt);
    for(const w of g.slimes)tickMob(g,w,dt);
    const tell=g.slimes.find(w=>w.warning);
    if(tell && tell!==active) {attacks.push([tell,Math.sign(tell.x-g.h.x)]);active=tell;}
    if(!tell && !g.slimes.some(w=>w.attacking))active=null;
    assert.ok(g.slimes.filter(w=>w.attacking||w.warning).length<=1);
  }
  assert.equal(attacks.length,3);
  assert.notEqual(attacks[0][0],attacks[1][0]);
  assert.notEqual(attacks[0][1],attacks[1][1]);
});
