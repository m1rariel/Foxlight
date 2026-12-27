import test from 'node:test';
import assert from 'node:assert/strict';
import { tickMob } from '../game/mob-ai.js';
import { createGrid, mine, place } from '../game/grid.js';
import { blocked } from '../game/terrain.js';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature, saveEncounters, startEncounters } from '../game/encounters.js';
import { moleContact, drawMole } from '../game/fungal-mole.js';

const dt=1/120;
function scene(x=500,hx=590) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(_,y)=>y>=208?(y<240?'dirt':'stone'):null},
    h:{x:hx,y:208,hp:100,shadow:0,face:1,grounded:true}};
  const m=creature('mole',x,208,'mushroom');g.slimes=[m];return {g,m};
}
function advance(g,m,n=1) {
  let hits=0;
  for(let i=0;i<n;i++) {
    g.t+=dt;
    if(tickMob(g,m,dt)) {hits++;m.didHit=true;}
    assert.equal(blocked(g,m.x,m.y,12,17),false);
  }
  return hits;
}
function until(g,m,p,max=1800) {
  for(let i=0;i<max;i++) {advance(g,m);if(p())return;}
  assert.fail(`${m.ai?.state}/${m.ai?.moleMove} at ${m.x},${m.y}`);
}
function noise(g,m,x=g.h.x) {m.heard={x,y:208,until:g.t+1.8};m.ai??={state:'idle',time:0};m.ai.moleNoise={...m.heard};}
function inputScene() {
  const g=createGame();g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?(y<240?'dirt':'stone'):null};
  const m=creature('mole',620,208,'mushroom');g.slimes=[m];Object.assign(g.h,{x:700,y:208,grounded:true,face:1});
  return {g,m,h:g.h};
}

test('mole follows a sound snapshot underground with a visible trail and surface feet',()=>{
  const {g,m}=scene();noise(g,m);
  until(g,m,()=>m.ai.buried);
  let lines=0;drawMole({line:()=>lines++},m,m.x,m.y,0,g);assert.ok(lines>0);
  const x=m.x;g.h.x=670;advance(g,m,40);
  assert.ok(m.x>x);assert.equal(m.y,208);assert.equal(m.ai.moleNoise.x,590);
  assert.equal(moleContact(g,m),false);
  until(g,m,()=>m.warning);
  assert.equal(m.ai.moleMove,'eruption');assert.equal(m.ai.targetX,590);
  const target=m.ai.targetX;g.h.x=760;
  until(g,m,()=>m.attacking);assert.equal(m.ai.buried,false);assert.equal(m.ai.targetX,target);
  assert.equal(advance(g,m,50),0);
});

test('mole eruption hits a stationary hero and moving beyond its committed tell avoids it',()=>{
  for(const dodge of [false,true]) {
    const {g,m}=scene();noise(g,m);until(g,m,()=>m.warning);
    if(dodge)g.h.x+=60;
    until(g,m,()=>m.attacking);
    assert.equal(moleContact(g,m),!dodge);
    assert.equal(!!m.didHit,!dodge);assert.equal(advance(g,m,3),0);
  }
});

test('stone, placed soil, furniture and a wall stop burrowing without changing blocks',()=>{
  for(const kind of ['stone','placed','furniture','wall']) {
    const {g,m}=scene(500,625);noise(g,m);
    if(kind==='stone')g.map.baseAt=(x,y)=>y>=208?(x>=544?'stone':y<240?'dirt':'stone'):null;
    if(kind==='placed') {mine(g.grid,544,208,'front',g.map.baseAt);place(g.grid,544,208,'dirt','front',g.map.baseAt);}
    if(kind==='furniture')g.chests=[{x:560,y:208}];
    if(kind==='wall')g.map.baseAt=(x,y)=>y>=208 || x>=544&&x<560?'dirt':null;
    const grid=JSON.stringify(g.grid);until(g,m,()=>m.ai.buried);until(g,m,()=>m.ai.state==='recover');
    assert.ok(m.x<544,`${kind}: ${m.x}`);assert.equal(m.ai.buried,false);assert.equal(JSON.stringify(g.grid),grid);
  }
});

test('silence and cover end the underground chase without tracking unseen movement',()=>{
  const {g,m}=scene();noise(g,m,620);until(g,m,()=>m.ai.buried);
  g.h.shadow=10;g.h.x=800;m.ai.moleNoise.until=g.t+.1;
  advance(g,m,30);assert.equal(m.ai.buried,false);assert.equal(m.ai.moleNoise.x,620);
  advance(g,m,800);assert.equal(m.perception.engaged,false);
  assert.ok(m.x<700);
});

test('surface claws and false burrow each warn; the false burrow turns through a new tell',()=>{
  const {g,m}=scene(500,526);
  until(g,m,()=>m.warning);assert.equal(m.ai.moleMove,'claws');
  until(g,m,()=>m.attacking);assert.equal(moleContact(g,m),true);
  until(g,m,()=>m.ai.state==='recover');
  m.ai.moleCycle=2;until(g,m,()=>m.warning);assert.equal(m.ai.moleMove,'feint');
  assert.equal(m.ai.buried,false);assert.equal(moleContact(g,m),false);
  g.h.x=478;until(g,m,()=>m.ai.moleMove==='claws');
  assert.equal(m.warning,true);assert.equal(m.ai.dir,-1);assert.equal(m.ai.time,0);
  until(g,m,()=>m.attacking);assert.equal(moleContact(g,m),true);
});

test('mole shared freeze and stun suppress damage and all death effects',()=>{
  const {g,m}=scene(500,526);until(g,m,()=>m.warning);
  const time=m.ai.time;m.freeze=.4;advance(g,m,12);assert.equal(m.ai.time,time);
  m.freeze=0;m.stun=.4;assert.equal(advance(g,m,12),0);assert.equal(m.attacking,false);
  let lines=0;m.hp=0;drawMole({line:()=>lines++},m,m.x,m.y,0,g);assert.equal(lines,0);
});

test('actual movement noise starts an underground pursuit; silence preserves the map and surface save anchor',()=>{
  const {g,m,h}=inputScene();const before=JSON.stringify(snapshot(g).grid);
  for(let i=0;i<240 && !m.ai?.buried;i++)tick(g,STEP,{right:true});
  assert.equal(m.ai?.buried,true);assert.equal(m.y,208);
  const saved=snapshot(g);assert.equal(JSON.stringify(saved.grid),before);
  // Encounter serialization keeps a grounded body; transient underground attacks
  // are intentionally not saved and cannot become a pending hit on reload.
  g.encounters={version:1,remaining:0,cursor:0,rng:1,avoid:[],initial:0};
  const encounters=saveEncounters(g);assert.equal(encounters.live[0].y,208);
  const target={...g,mapSpec:{generatorVersion:7},map:{...g.map,biomeAt:()=> 'mushroom'}};
  startEncounters(target,{encounters});
  assert.equal(target.slimes.length,1);assert.equal(target.slimes[0].y,208);
  assert.equal(target.slimes[0].ai,undefined);assert.equal(h.hp,100);
});

test('actual movement input evades the underground eruption while staying still takes damage',()=>{
  for(const dodge of [false,true]) {
    const {g,m,h}=inputScene();
    for(let i=0;i<240 && !m.ai?.buried;i++)tick(g,STEP,{left:true});
    assert.equal(m.ai?.buried,true);
    for(let i=0;i<240 && !(m.warning && m.ai.moleMove==='eruption');i++)tick(g,STEP);
    assert.equal(m.ai.moleMove,'eruption');const hp=h.hp;
    for(let i=0;i<160 && m.ai.state!=='recover';i++)tick(g,STEP,{right:dodge});
    assert.equal(h.hp===hp,dodge);
  }
});

test('sight alone does not trigger a burrow and fresh sound never bypasses attack coordination',()=>{
  const quiet=scene();advance(quiet.g,quiet.m,80);assert.equal(quiet.m.ai.buried,undefined);
  const holding=scene();noise(holding.g,holding.m);holding.m.pack={canAttack:false,x:480,y:208};
  advance(holding.g,holding.m,60);assert.ok(!holding.m.ai.buried);assert.equal(holding.m.attacking,false);
});

test('actual movement evades surface claws while an exposed stationary hero takes their hit',()=>{
  for(const dodge of [false,true]) {
    const {g,m,h}=inputScene();h.x=646;h.face=-1;
    for(let i=0;i<120 && !m.warning;i++)tick(g,STEP);
    assert.equal(m.ai.moleMove,'claws');const hp=h.hp;
    for(let i=0;i<160 && m.ai.state!=='recover';i++)tick(g,STEP,{right:dodge});
    assert.equal(h.hp===hp,dodge);
  }
});

test('the third surface approach feints and gives time to escape the real claws',()=>{
  for(const dodge of [false,true]) {
    const {g,m,h}=inputScene();h.x=648;
    for(let i=0;i<950 && m.ai?.moleMove!=='feint';i++)tick(g,STEP);
    assert.equal(m.ai.moleMove,'feint');assert.ok(m.warning);
    const hp=h.hp;
    for(let i=0;i<100 && !m.ai.moleTurn;i++)tick(g,STEP);
    assert.ok(m.ai.moleTurn && m.warning);assert.equal(h.hp,hp);
    for(let i=0;i<160 && m.ai.state!=='recover';i++)tick(g,STEP,{right:dodge});
    assert.equal(h.hp===hp,dodge);
  }
});
