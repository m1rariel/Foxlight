import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { cloud, drawSpores, tickSpores, volley } from '../game/spores.js';
import { renderer } from '../game/render.js';
import { Screen } from '../game/art.js';
import { sample } from '../game/audio.js';
import { slimePose } from '../game/slime-motion.js';
import { mobPose } from '../game/mob-ai.js';

function arena(id='puffball',gap=28) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
  const m=creature(id,620,208,'mushroom');
  g.slimes=[m];
  Object.assign(g.h,{x:620+gap,y:208,grounded:true,face:-1});
  return {g,m,h:g.h};
}
function run(g,n,input={}) {
  for(let i=0;i<n;i++) tick(g,STEP,input);
}
function until(g,predicate,n=720,input={}) {
  for(let i=0;i<n && !predicate();i++) tick(g,STEP,input);
  assert.ok(predicate(),'condition not reached in '+n+' steps');
}

test('Amanita changes direction during compression, then commits to the observed jump',()=>{
  const {g,m,h}=arena('amanita');
  tick(g,STEP);assert.ok(m.warning);
  run(g,38,{dash:true,left:true});
  assert.ok(h.x<m.x && m.dir===-1);
  until(g,()=>m.attacking);
  const x=m.x;
  run(g,24,{right:true});
  assert.ok(m.x<x && m.y<208);
  until(g,()=>g.spores.length);
  assert.equal(m.y,208);
  assert.equal(g.spores[0].kind,'poison');
  assert.equal(g.spores[0].x,m.x);
});

test('An ascending hero draws a vertical jump, and a wounded jumper prepares faster',()=>{
  const heights=[];
  for(const wounded of [false,true]) {
    const {g,m,h}=arena('amanita');
    if(wounded)m.hp=1;
    tick(g,STEP);
    heights.push(m.ai.windup);
    until(g,()=>m.ai.time>=m.ai.windup-.12);
    tick(g,STEP,{jump:true});
    until(g,()=>m.attacking);
    assert.ok(h.vy<0 && m.vy<0);
    const x=m.x;
    run(g,54);
    assert.equal(m.x,x);
    assert.ok(m.y<160);
    assert.ok(Math.abs(mobPose(m,g.t).seconds*24-5)<.3);
  }
  assert.ok(heights[1]<heights[0]);
});

test('Three small landings open exactly one second for retaliation',()=>{
  const {g,m}=arena('amanita');
  let count=0;
  for(let i=0;i<800 && m.ai?.state!=='opening';i++) {
    const was=m.attacking;
    tick(g,STEP);
    if(!was && m.attacking) count++;
  }
  assert.equal(count,3);
  assert.equal(m.ai.state,'opening');
  run(g,119);
  assert.equal(m.ai.state,'opening');
  tick(g,STEP);
  assert.equal(m.ai.state,'idle');
});

test('Puffball retreats after its pulse, then alternates three coloured volleys with poison',()=>{
  const {g,m,h}=arena();
  const initial=m.x;
  until(g,()=>m.attacking);
  assert.equal(h.hp,84);
  assert.equal(g.spores[0].kind,'poison');
  run(g,60);assert.ok(m.x<initial);
  const draw=renderer();
  for(const kind of ['slow','fatigue','vulnerable']) {
    until(g,()=>g.sporeSeeds.length>0,1000);
    assert.equal(g.sporeSeeds.length,3);
    assert.ok(g.sporeSeeds.every(s=>s.kind===kind && s.vy<0));
    draw(g,{mode:'play',px:-1,py:-1});
    until(g,()=>!g.sporeSeeds.length);
    assert.equal(g.spores.filter(c=>c.kind===kind).length,3);
    tick(g,STEP);assert.ok(h.conditions?.[kind]);
    const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.deepEqual(loaded.h.conditions,h.conditions);
    assert.equal(loaded.sporeSeeds.length,0);
  }
});

test('Moving clear of a marked volley avoids all three clouds',()=>{
  const {g,h}=arena();
  until(g,()=>g.sporeSeeds.length>0);
  run(g,104,{right:true});
  assert.ok(!h.conditions?.slow);
  assert.ok(g.spores.some(c=>c.kind==='slow'));
});

test('Interrupting an opening with a sword prevents the group bonus',()=>{
  for(const interrupt of [false,true]) {
    const {g,m}=arena('puffball',50);
    const neighbor=creature('amanita',590,208,'mushroom');
    g.slimes.push(neighbor);
    until(g,()=>m.warning);
    assert.equal(m.ai.move,'open');
    if(interrupt) {
      until(g,()=>g.h.x-m.x<48,90,{left:true});
      assert.ok(m.warning);
      run(g,30,{slash:true});
      assert.equal(m.hp,m.maxHp-10);assert.ok(!m.warning);
    }
    run(g,140);
    assert.equal(g.spores.some(c=>c.kind==='boost'),!interrupt);
    assert.equal(!!neighbor.sporeBoost,!interrupt);
    assert.ok(!m.sporeBoost);
  }
});

test('Blue clouds confer exactly 15 percent speed and damage once, only on fungal neighbours',()=>{
  const trials=[];
  for(const boosted of [false,true]) {
    const {g,m,h}=arena('amanita',110);
    if(boosted) for(let i=0;i<2;i++) cloud(g,m.x,199,'boost',80);
    const x=m.x;
    run(g,12);
    trials.push(m.x-x);
    assert.equal(!!m.sporeBoost,boosted);
    m.x=h.x-28;
    tick(g,STEP);assert.ok(!m.sporeBoost);
    if(boosted) cloud(g,m.x,199,'boost',80);
    until(g,()=>h.hp<100);
    assert.equal(h.hp,boosted?82:84);
  }
  assert.ok(Math.abs(trials[1]/trials[0]-1.15)<1e-8);
  const {g,m}=arena('frog');
  cloud(g,m.x,199,'boost');
  tick(g,STEP);assert.ok(!m.sporeBoost);
});

test('Yellow affects running, lilac only swings, and orange amplifies incoming damage',()=>{
  for(const kind of ['slow','fatigue','vulnerable']) {
    const {g,h}=arena();
    g.slimes=[];
    cloud(g,h.x,h.y-16,kind,80);
    run(g,28,{right:true});
    assert.equal(h.vx,kind==='slow'?98:140);
    run(g,12,{slash:true});
    assert.ok(Math.abs(h.action.t-(kind==='fatigue'?.07:.1))<1e-8);
    g.slimes=[creature('amanita',h.x+8,h.y,'mushroom')];
    tick(g,STEP);
    assert.equal(h.hp,kind==='vulnerable'?90:92);
  }
});

test('Five silhouettes and colours differ, all clouds disperse after four seconds',()=>{
  const shapes=new Set(),colors=new Set();
  for(const kind of ['poison','slow','fatigue','vulnerable','boost']) {
    const {g,m}=arena();
    cloud(g,m.x,199,kind,22);
    const b=new Screen(80,240);drawSpores(b,g,m.x-40);
    shapes.add(b.data.map(v=>v?1:0).join(''));
    colors.add(b.data.find(Boolean));
    for(let i=0;i<479;i++)tickSpores(g,STEP);
    assert.equal(g.spores.length,1);
    tickSpores(g,STEP);
    assert.equal(g.spores.length,0);
    assert.ok(!m.sporeBoost);
  }
  assert.equal(shapes.size,5);assert.equal(colors.size,5);
});

test('Only the fallen puffball sounds a one-second warning, even after the corpse disappears',()=>{
  const draw=renderer();
  for(const id of ['puffball','amanita','mole','mantis']) {
    const {g,m,h}=arena(id,26);
    m.hp=1;
    until(g,()=>m.respawn>0,90,{slash:true});
    assert.equal(slimePose(m,g.t)?.state,'death');
    assert.equal(g.sounds.filter(s=>s==='spore').length,id==='puffball'?1:0);
    assert.equal(g.bursts.length,id==='puffball'?1:0);
    draw(g,{mode:'play',px:-1,py:-1});
    if(id!=='puffball')continue;
    const start=g.t;
    until(g,()=>slimePose(m,g.t)===null);
    assert.equal(g.bursts.length,1);
    draw(g,{mode:'play',px:-1,py:-1});
    until(g,()=>!g.bursts.length);
    assert.ok(Math.abs(g.t-start-1)<=STEP+1e-8);
    assert.equal(h.hp,100);
    assert.equal(g.spores[0].kind,'poison');
    tick(g,STEP);assert.ok(h.conditions.poison);
    assert.equal(g.sounds.filter(s=>s==='spore').length,1);
  }
  assert.ok(sample('spore').some(v=>Math.abs(v)>.02));
  assert.notDeepEqual(sample('spore'),sample('hurt'));
});

test('Leaving the last burst on foot is safe, and decorative terrain does not apply effects',()=>{
  const {g,m,h}=arena();
  m.hp=1;
  until(g,()=>m.respawn>0,90,{slash:true});
  run(g,200,{right:true});
  assert.equal(h.hp,100);assert.equal(h.conditions,null);
  const world=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:198210});
  world.h.x=-3040;world.h.y=128;world.slimes=[];
  renderer()(world,{mode:'play',px:-1,py:-1});
  run(world,30);
  assert.equal(world.h.conditions,null);
});

test('Stone blocks spores in flight and inside a cloud, home remains safe',()=>{
  const {g,m,h}=arena('puffball',56);
  g.map.baseAt=(x,y)=>y>=208 || x===640?'stone':null;
  volley(g,m,h.x,h.y-16,'slow');
  cloud(g,m.x,m.y-8,'poison',80);
  run(g,120);
  assert.equal(h.conditions,null);
  assert.ok(g.spores.every(c=>c.x<640));
  h.x=270;
  cloud(g,280,h.y-16,'fatigue');
  run(g,10);assert.equal(h.conditions,null);
});

test('A lunging mantis uses its position at impact for the blue bonus',()=>{
  for(const center of [558,560,718,720]) {
    const {g,m,h}=arena('mantis',35);
    cloud(g,center,199,'boost',80);
    until(g,()=>h.hp<100);
    const inside=Math.abs(m.x-center)<=80;
    assert.equal(h.hp,inside?82:84);
    assert.equal(!!m.sporeBoost,inside);
  }
});
