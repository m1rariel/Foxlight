import test from 'node:test';
import {hasStoryVictory} from '../game/finale.js';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { tickMob, mobStats } from '../game/mob-ai.js';
import { creature, health, recordDefeat, tickEncounters } from '../game/encounters.js';
import { availableRuin, mimicDay, mimicPhase } from '../game/desert-mimic.js';
import { perceptionSettings } from '../game/mob-perception.js';
import { poiseLimit } from '../game/poise.js';
import { renderer } from '../game/render.js';
import { sample } from '../game/audio.js';

function arena(hp=36,gap=28) {
  const g=createGame(),m=creature('mimic',520,208,'desert');
  m.hp=Math.round(m.maxHp*hp/36);g.slimes=[m];g.map={...g.map,baseAt:(_,y)=>y>=208?'stone':null,ground:()=>208};
  Object.assign(g.h,{x:520+gap,y:208,grounded:true,face:-1});
  function advance(){g.t+=STEP;return tickMob(g,m,STEP);}
  function until(fn,max=1500) {
    for(let i=0;i<max;i++)if(fn(advance()))return;
    assert.fail(JSON.stringify(m.ai));
  }
  return {g,m,h:g.h,advance,until};
}
function ruins() {
  const g=createGame(undefined,'fox',{size:'small',seed:147,generatorVersion:7});
  g.used=true;g.encounters.initial=0;Object.assign(g.h,{x:4179,y:224});g.cam=3923;g.camY=80;
  for(let i=0;i<5000;i++) {
    g.slimes=[];tickEncounters(g,1/60);
    if(g.slimes[0]?.id==='mimic')return g;
  }
  assert.fail('mimic did not spawn in the v7 ruins survey');
}

test('real v7 ruins admit one mimic, preserve cache and sleep for a day after victory across reload',()=>{
  const g=ruins(),m=g.slimes[0];
  assert.equal(m.ruin,4659);assert.equal(g.recipeSites.cache.x,4659);
  assert.equal(availableRuin(g,m.x),undefined);
  m.hp=9;m.awake=true;m.elite=true;
  const save=snapshot(g);save.encounters.live.push({...save.encounters.live[0]});
  const loaded=createGame(save);
  assert.equal(loaded.slimes.length,1);
  const actor=loaded.slimes[0];
  assert.ok(actor.awake && actor.elite);assert.equal(actor.hp,9);assert.equal(actor.ruin,m.ruin);
  actor.hp=0;actor.respawn=24;recordDefeat(loaded,actor,actor.y);
  const next=createGame(snapshot(loaded));
  assert.equal(hasStoryVictory(next),false);
  next.clock+=mimicDay-.01;assert.equal(availableRuin(next,m.x),undefined);
  next.clock+=.01;assert.equal(availableRuin(next,m.x),4659);
  next.chests.push({x:m.x,y:m.y});assert.equal(availableRuin(next,m.x),undefined);
  assert.equal(availableRuin(next,256),undefined);
});
test('sleeping mimic stays in disguise until approached, wakes with a unique cue and a visible tell',()=>{
  const {g,m,h,advance,until}=arena(36,72);
  const draw=renderer();g.cam=300;
  for(let i=0;i<180;i++)advance();
  assert.ok(!m.awake && !m.warning);assert.equal(m.x,520);
  draw(g,{mode:'play',px:-1,py:-1});
  h.x=552;until(()=>m.warning);
  assert.ok(m.awake && g.sounds.includes('rattle'));assert.equal(m.ai.windup,.3);
  draw(g,{mode:'play',px:-1,py:-1});
  until(hit=>hit);assert.ok(g.sounds.includes('snap'));
  for(const id of ['snap','rattle'])assert.ok(sample(id).some(x=>Math.abs(x)>.05));
});
test('biome-scaled HP, 35 damage, 10 poise, 65-cell leash, running and rushing speeds',()=>{
  const {g,h,m,advance,until}=arena();
  assert.equal(m.hp,health('mimic'));assert.equal(m.maxHp,health('mimic'));assert.equal(mobStats.mimic.damage,1.75);
  assert.equal(poiseLimit(m,mobStats.mimic),10);
  m.awake=true;h.x=m.x+160;
  assert.equal(perceptionSettings(g,m,false).chase,65*16);
  advance();assert.ok(Math.abs(m.x-520-280*STEP)<1e-7);
  m.hp=4;h.x=m.x+75;
  until(()=>m.attacking);assert.equal(m.ai.mimicMove,'rush');
  const start=m.x;advance();assert.ok(Math.abs(m.x-start-378*STEP)<1e-7);
});
test('tongue connects to the shared grab or exposes a 1.2 s opening after a miss',()=>{
  for(const evade of [true,false]) {
    const {g,m,h}=arena(36,44);
    m.awake=true;m.ai={state:'idle',time:0,phase:1,cycle:2};
    for(let i=0;i<110 && !h.grab && m.ai.state!=='recover';i++)tick(g,STEP,{right:evade,dash:evade&&i===5});
    assert.equal(!!h.grab,!evade);
    if(!evade){assert.equal(h.grab.mob,m);assert.equal(h.hp,65);continue;}
    assert.equal(m.ai.rest,1.2);assert.equal(h.hp,100);
    for(let i=0;i<143;i++)tick(g,STEP);
    assert.equal(m.ai.state,'recover');tick(g,STEP);assert.equal(m.ai.state,'idle');
  }
});
test('60% and 30% thresholds, three committed jumps, feint and mandatory recovery after enraged combo',()=>{
  assert.deepEqual([15,10,9,5,4.5,4].map(hp=>mimicPhase({hp})),[1,1,2,2,2,3]);
  assert.deepEqual([36,22,21,11,10].map(hp=>mimicPhase({hp,maxHp:36})),[1,1,2,2,3]);
  for(const [hp,kind,n] of [[21,'triple',3],[10,'combo',4]]) {
    const {m,until,h,advance}=arena(hp);
    m.awake=true;
    if(hp===10)m.ai={state:'idle',time:0,phase:3,cycle:2};
    for(let i=0;i<n;i++) {
      until(()=>m.warning);assert.equal(m.ai.mimicMove,kind);
      until(()=>m.attacking);assert.ok(m.vy<0);
      h.x=m.x+24;
      until(()=>!m.attacking);
    }
    assert.equal(m.ai.state,'recover');
    if(hp===10) {
      for(let i=0;i<175;i++)advance();
      assert.equal(m.ai.state,'recover');
    } else {
      until(()=>m.warning);assert.equal(m.ai.mimicMove,'feint');
      until(()=>m.ai.mimicMove==='behind');assert.ok(m.warning);
    }
  }
});
