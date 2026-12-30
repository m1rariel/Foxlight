import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP,snapshot} from '../game/world.js';
import {ordinaryPower} from '../game/biome-damage.js';
import {mobStats} from '../game/mob-ai.js';
import {creature} from '../game/encounters.js';
import {blocked} from '../game/terrain.js';
import {CELL} from '../game/grid.js';

function scene(id='slime',dx=8,terrain=(_,y)=>y>=208) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>terrain(x,y)?'stone':null};
  const m=creature(id,480,208,'valley');
  g.slimes=[m];
  Object.assign(g.h,{x:m.x+dx,y:208,face:1});
  return {g,h:g.h,m};
}

test('All 48 living bodies deal half their primary hit, including from behind',()=>{
  for(const id of ['slime',...Object.keys(mobStats)]) {
    const {g,h,m}=scene(id);
    tick(g,STEP);
    assert.equal(h.hp,100-Math.round(ordinaryPower(id)*(mobStats[id]?.damage??1)/2),id);
    assert.ok(h.knock>0 && h.vy<0 && !m.didHit,id);
    assert.equal(h.hurt,0,id);
    tick(g,STEP,{jump:true});
    assert.ok(h.vy < -200,id);
  }
});

test('Body damage returns at precisely 0.7 seconds, even without a new attack',()=>{
  for(const dt of [STEP,1/60]) {
    const {g,m,h}=scene();
    tick(g,dt);
    for(let i=1;i<=Math.round(.7/dt);i++) {
      Object.assign(h,{x:m.x+5,y:208,vx:0,vy:0,knock:0});
      tick(g,dt);
      assert.equal(h.hp,i*dt<.7-1e-9?94:88,String(i));
    }
    assert.ok(!m.didHit);
  }
});

test('A sword swing offers no shield and a surviving target trades damage on the strike frame',()=>{
  for(const frames of [0,21]) {
    const {g,h,m}=scene('slime',-30);
    for(let i=0;i<frames;i++) tick(g,STEP,{slash:true,press:i===0});
    h.x=m.x-8;
    tick(g,STEP,{slash:true,press:!frames});
    assert.equal(h.hp,94);
    assert.equal(m.hp,frames?20:30);
    assert.ok(h.action && h.knock<0);
    assert.equal(createGame(snapshot(g)).h.hp,94);
  }
});

test('Frozen, defeated, protected and separated bodies do not hurt the hero',()=>{
  for(const id of ['slime','boar']) for(const state of ['freeze','dead','home','beacon','edge']) {
    const {g,h,m}=scene(id);
    if(state==='freeze')m.freeze=STEP;
    if(state==='dead')Object.assign(m,{hp:0,respawn:24});
    if(state==='home')h.x=m.x=m.home=140;
    if(state==='beacon'){g.lit=true;h.x=m.x=m.home=823;}
    if(state==='edge')h.x=m.x+18;
    tick(g,STEP);
    assert.equal(h.hp,100,id+' '+state);
  }
});

test('Attack wins over touch, including a heavy charge, with measured recoil',()=>{
  for(const kind of ['touch','jump','charge']) {
    const {g,h,m}=scene(kind==='charge'?'boar':'slime',kind==='charge'?32:8);
    if(kind==='jump')m.phase=.9;
    for(let i=0;i<200 && h.hp===100;i++)tick(g,STEP);
    assert.equal(h.hp,{touch:94,jump:88,charge:76}[kind]);
    assert.equal(!!m.didHit,kind!=='touch');
    const x=h.x, y=h.y;
    let apex=y;
    for(let i=0;i<83;i++){tick(g,STEP);apex=Math.min(apex,h.y);}
    const distance=(h.x-x)/CELL, rise=(y-apex)/CELL;
    assert.ok(kind==='charge'?distance>=2 && distance<=3:distance>=.8 && distance<=1.3,String(distance));
    assert.ok(rise>=.3 && rise<=.5,String(rise));
    assert.equal(h.hp,{touch:94,jump:88,charge:76}[kind]);
  }
});

test('Recoil stops at a solid wall and can push the hero over a ledge',()=>{
  for(const wall of [true,false]) {
    const {g,h}=scene('slime',8,(x,y)=>wall?x>=496||y>=208:y>=(x>=496?256:208));
    for(let i=0;i<80;i++) {
      tick(g,STEP);
      assert.ok(!blocked(g,h.x,h.y));
    }
    assert.equal(h.y,wall?208:256);
    if(wall)assert.equal(h.x,490);
    else assert.ok(h.x>502);
  }
});

test('A sword and an attacking jump both land on the first tick after contact immunity',()=>{
  const g=createGame(),m=g.slimes[2];
  m.phase=.3;
  g.h.x=m.x-1;
  // Step back in after the initial knock and time the sword for the incoming jump.
  for(let i=0;i<84;i++)
    tick(g,STEP,{right:i>40 && i<70,slash:i>=63,press:i===63});
  assert.equal(g.h.hp,94);
  assert.equal(m.hp,30);
  assert.ok(m.attacking && !m.didHit);
  tick(g,STEP,{slash:true});
  assert.ok(m.didHit);
  assert.equal(g.h.hp,82);
  assert.equal(m.hp,20);
});
