import { blocked } from '../game/terrain.js';
import { createGame } from '../game/world.js';
import { tickCaveLife } from '../game/cave-life.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid } from '../game/grid.js';
import { creature } from '../game/encounters.js';
import { mobStats, tickMob } from '../game/mob-ai.js';
import { perceptionSettings, updateMobPerception } from '../game/mob-perception.js';
import { capStep } from '../game/fungal-caps.js';
import { canopyStep } from '../game/fungal-canopy.js';
import { moleStep } from '../game/fungal-mole.js';
import { mantisCamouflage } from '../game/fungal-mantis.js';

const dt=1/120;
function scene(id,plantLit,gap=28) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(_,y)=>y>=208?(y<240?'dirt':'stone'):null},
    h:{x:620+gap,y:208,hp:100,shadow:0,face:-1,grounded:true,vx:0,vy:0}};
  const m=creature(id,620,id==='jelly'?176:208,'mushroom');
  if(plantLit!==undefined) m.plantLit=plantLit;
  m.ai={state:'idle',time:0};
  g.slimes=[m];
  return {g,m,s:mobStats[id]};
}
const perception={visible:true,engaged:true,reaction:1,returning:false};
const seen={vx:0,vy:0,jumping:false};
const ops={
  stage(m,state){m.ai.state=state;m.ai.time=0;},
  finish(m){this.stage(m,'recover');},
  launch(m){this.stage(m,'attack');},
  move(){return false;},
  travel(g,m,s,dt){m.travelTime=dt;},
};

test('amanita light delays another jump; shade shortens recovery and extends pursuit without changing species',()=>{
  for(const [lit,time,ready] of [[undefined,.65,true],[true,.65,false],[false,.53,true]]) {
    const {g,m,s}=scene('amanita',lit);
    Object.assign(m.ai,{state:'recover',time});
    capStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.state,ready?'idle':'recover');
    assert.equal(m.id,'amanita');
  }
  const {g,m}=scene('amanita');
  const base=perceptionSettings(g,m);
  m.plantLit=false;
  const shade=perceptionSettings(g,m);
  assert.ok(shade.chase>base.chase && shade.search>base.search);
  m.plantLit=true;
  assert.equal(perceptionSettings(g,m).chase,base.chase);
});

test('snail in light hides earlier and stays protected longer; shade increases terrain-planned crawl',()=>{
  for(const lit of [undefined,true,false]) {
    const {g,m,s}=scene('snail',lit,100);
    Object.assign(m.ai,{state:'recover',time:s.cooldown*.7});
    canopyStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.state,lit===true?'shell':'recover');
    Object.assign(m.ai,{state:'shell',time:.7});
    canopyStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.state,lit===true?'shell':'opening');
    Object.assign(m.ai,{state:'idle',time:0});
    const handled=canopyStep(g,m,s,dt,perception,seen,ops);
    assert.equal(handled,lit===false);
    if(lit===false) assert.equal(m.travelTime,dt*1.25);
  }
});

test('snail shadow crawl covers more real terrain without passing through the floor',()=>{
  const distances=[];
  for(const lit of [undefined,false]) {
    const {g,m}=scene('snail',lit,140);
    const start=m.x;
    for(let i=0;i<30;i++) {g.t+=dt;tickMob(g,m,dt);assert.equal(m.y,208);}
    distances.push(m.x-start);
  }
  assert.ok(distances[0]>0 && distances[1]>distances[0]);
});

test('jelly notices less in light and independently charges its dark discharge faster',()=>{
  const ranges=[];
  for(const lit of [true,undefined,false]) {
    const {g,m,s}=scene('jelly',lit,140);
    ranges.push(updateMobPerception(g,m,dt).visible);
    g.h.x=m.x;g.h.y=m.y+32;m.ai.canopyCycle=3;
    canopyStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.canopyMove,'pulse');
    assert.equal(m.ai.windup,s.windup*(lit===false?.75:1));
    // Crossing a boundary cannot shorten an already signalled attack.
    const windup=m.ai.windup;
    m.plantLit=!lit;
    canopyStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.windup,windup);
  }
  assert.deepEqual(ranges,[false,true,true]);
});

test('mantis camouflage applies only to an intact resting body in shade and never hides a tell',()=>{
  const {m}=scene('mantis',false);
  assert.equal(mantisCamouflage(m),.55);
  for(const state of ['warning','attack','parry','recover']) {
    m.ai.state=state;
    assert.equal(mantisCamouflage(m),1);
  }
  m.ai.state='idle';
  for(const field of ['warning','attacking','hurt','freeze','stun']) {
    m[field]=1;assert.equal(mantisCamouflage(m),1);m[field]=0;
  }
  for(const lit of [true,undefined]) {m.plantLit=lit;assert.equal(mantisCamouflage(m),1);}
  m.id='amanita';m.plantLit=false;assert.equal(mantisCamouflage(m),1);
});

test('mole remains above ground longer in shade, follows a sound, and never burrows without it',()=>{
  const times=[];
  for(const lit of [undefined,true,false]) {
    const {g,m,s}=scene('mole',lit,100);
    m.heard={x:g.h.x,y:g.h.y,until:2};
    let elapsed=0;
    while(!m.ai.buried && elapsed<1.1) {
      elapsed+=dt;g.t=elapsed;
      moleStep(g,m,s,dt,perception,seen,ops);
    }
    assert.ok(m.ai.buried);
    times.push(elapsed);
    assert.equal(m.ai.moleNoise.x,g.h.x);
    m.ai.buried=false;m.heard=null;m.ai.moleNoise=null;
    for(let i=0;i<150;i++) moleStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.buried,false);
  }
  assert.ok(times[0]<times[1] && times[1]<times[2]);
  assert.ok(Math.abs(times[1]-.15)<dt && Math.abs(times[2]-.85)<dt);
});

test('puffball prepares spores more slowly in light and recovers sooner in shade',()=>{
  for(const lit of [undefined,true,false]) {
    const {g,m,s}=scene('puffball',lit);
    capStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.windup,s.windup*(lit===true?1.35:1));
    Object.assign(m.ai,{state:'recover',time:s.cooldown*.8});
    capStep(g,m,s,dt,perception,seen,ops);
    assert.equal(m.ai.state,lit===false?'idle':'recover');
  }
});

test('all six species remain stable in light and shade through real perception and AI steps',()=>{
  for(const id of ['amanita','snail','jelly','mantis','mole','puffball']) {
    for(const lit of [true,false,undefined]) {
      const {g,m}=scene(id,lit);
      for(let i=0;i<480;i++) {
        g.t+=dt;
        tickMob(g,m,dt);
        assert.ok(Number.isFinite(m.x) && Number.isFinite(m.y),id);
        assert.equal(m.id,id);
      }
    }
  }
});

test('natural plant boundaries change all six responses across a single pixel',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:8});
  const detection=[];
  for(const x of [-2640,-2639]){
    const lit=x===-2640,y=g.map.ground(x);
    function encounter(id,gap=40){
      const m=creature(id,x,y,'mushroom');
      g.slimes=[m];m.ai={state:'idle',time:0};
      Object.assign(g.h,{x:x+gap,y});
      tickCaveLife(g,dt);
      assert.equal(m.plantLit,lit,id);
      return m;
    }
    const cap=encounter('amanita');
    Object.assign(cap.ai,{state:'recover',time:.65});
    capStep(g,cap,mobStats.amanita,dt,perception,seen,ops);
    assert.equal(cap.ai.state,lit?'recover':'idle');
    const snail=encounter('snail');
    Object.assign(snail.ai,{state:'shell',time:.7});
    canopyStep(g,snail,mobStats.snail,dt,perception,seen,ops);
    assert.equal(snail.ai.state,lit?'shell':'opening');
    const mantis=encounter('mantis');
    assert.equal(mantisCamouflage(mantis),lit?1:.55);
    mantis.warning=true;assert.equal(mantisCamouflage(mantis),1);
    const mole=encounter('mole');
    mole.heard={x:g.h.x,y,until:g.t+2};
    for(let i=0;i<24;i++)moleStep(g,mole,mobStats.mole,dt,perception,seen,ops);
    assert.equal(!!mole.ai.buried,lit);
    const puff=encounter('puffball');
    capStep(g,puff,mobStats.puffball,dt,perception,seen,ops);
    assert.equal(puff.ai.windup,mobStats.puffball.windup*(lit?1.35:1));
  }
  for(const x of [-3432,-3433]){
    const lit=x===-3432,y=g.map.ground(x);
    const m=creature('jelly',x,y-32,'mushroom');
    g.slimes=[m];m.ai={state:'idle',time:0,canopyCycle:3};
    Object.assign(g.h,{x,y});
    assert.ok(!blocked(g,x,y) && !blocked(g,x,m.y,12,17));
    tickCaveLife(g,dt);
    assert.equal(m.plantLit,lit);
    detection.push(perceptionSettings(g,m).detection);
    Object.assign(g.h,{x:x+120,y:m.y});
    assert.ok(!blocked(g,g.h.x,g.h.y));
    assert.equal(updateMobPerception(g,m,dt).visible,!lit);
    Object.assign(g.h,{x,y});
    tickMob(g,m,dt);
    assert.equal(m.ai.canopyMove,'pulse');
    assert.ok(m.warning);
    assert.equal(m.ai.windup,mobStats.jelly.windup*(lit?1:.75));
  }
  assert.ok(detection[0]<detection[1]);
});
