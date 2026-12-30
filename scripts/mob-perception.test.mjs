import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid } from '../game/grid.js';
import { behaviorProfiles, mobProfile, perceptionSettings, updateMobPerception, healMobOutOfCombat } from '../game/mob-perception.js';
import { tickMob } from '../game/mob-ai.js';
function setup(behaviorProfile='ordinary') {
  const g={t:0,grid:createGrid(),map:{west:-2000,east:4000,top:0,bottom:1000,ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null},h:{x:530,y:208,hp:100}};
  const m={id:'cobra',behaviorProfile,x:500,y:208,home:500,homeY:208,hp:3};
  return {g,m};
}
function step(g,m,dt,night=false) {g.t+=dt;return updateMobPerception(g,m,dt,night);}
test('all five #208 rows detect and retain only within their documented distances',()=>{
  const rows=[[4,12,3],[10,22,5],[16,35,8],[22,50,12],[26,65,15]];
  for(const [index,id] of Object.keys(behaviorProfiles).entries()) {
    const {g,m}=setup(id);m.hurt=.1;
    const p=perceptionSettings(g,m);assert.deepEqual([p.detection/16,p.chase/16,p.search],rows[index]);
    g.h.x=m.x+p.detection+1;assert.equal(step(g,m,.01).visible,false,id);
    g.h.x=m.x+p.detection-1;assert.equal(step(g,m,.01).visible,true,id);
    g.h.x=m.x+p.chase-1;assert.equal(step(g,m,.01).visible,false,id);
    g.h.x=m.x+p.chase+1;assert.equal(step(g,m,.01).visible,false,id);
    m.x=m.perception.anchorX+p.chase+1;step(g,m,.01);assert.equal(m.perception.returning,true,id);
  }
});
test('peaceful needs provocation; slime retains its legacy sight and ordinary memory',()=>{
  const a=setup('peaceful');assert.equal(step(a.g,a.m,.1).engaged,false);
  a.m.hitAt=a.g.t;a.m.hp--;assert.equal(step(a.g,a.m,.1).visible,true);
  const b=setup();b.m.id='slime';delete b.m.behaviorProfile;
  assert.equal(mobProfile(b.m).id,'slime');b.g.h.x=580;assert.equal(step(b.g,b.m,.1).visible,true);
  b.g.h.x=850;assert.equal(step(b.g,b.m,.1).visible,false);assert.equal(b.m.perception.engaged,true);
});
test('night affects only surface sight, reaction and aggressive chase',()=>{
  for(const id of Object.keys(behaviorProfiles)) {
    const {g,m}=setup(id),day=perceptionSettings(g,m),night=perceptionSettings(g,m,true);
    assert.equal(night.detection,day.detection*1.25);assert.equal(night.reaction,.85);
    assert.equal(night.chase,day.chase*(['aggressive','predator','elite'].includes(id)?1.25:1));
    m.y=240;const underground=perceptionSettings(g,m,true);
    assert.equal(underground.detection,day.detection);assert.equal(underground.reaction,1);
  }
});
test('continuous loss of sight expires while traveling, and does not read hidden positions',()=>{
  const {g,m}=setup();step(g,m,.1);const lastX=m.perception.lastX;
  g.h.shadow=4;g.h.x=900;
  for(let i=0;i<49;i++) assert.equal(step(g,m,.1).engaged,true);
  assert.equal(m.perception.lastX,lastX);step(g,m,.11);
  assert.equal(m.perception.engaged,false);assert.equal(m.perception.returning,true);
});
test('fresh hearing replaces last known location, repeating the same noise cannot extend search',()=>{
  const {g,m}=setup();g.h.shadow=10;g.h.x=1800;m.heard={x:550,y:208,until:20};
  assert.equal(step(g,m,.1).engaged,true);assert.equal(m.perception.lastX,550);
  step(g,m,4);assert.equal(m.perception.lost,4);
  m.heard={x:580,until:21};step(g,m,.1);assert.equal(m.perception.lost,0);
  step(g,m,5.1);assert.equal(m.perception.engaged,false);
});
test('cover, protected zones, invisibility and death deny sight',()=>{
  for(const kind of ['wall','home','shadow','dead','noclip']) {
    const {g,m}=setup();
    if(kind==='wall') g.map.baseAt=(x,y)=>y>=208||(x>=512&&x<528)?'stone':null;
    if(kind==='home') {g.h.x=260;m.x=290;}
    if(kind==='shadow')g.h.shadow=1;
    if(kind==='dead')g.h.hp=0;
    if(kind==='noclip')g.noclip=true;
    assert.equal(step(g,m,.1).visible,false,kind);
  }
});
test('healing is whole HP at five seconds, resets on new combat and never exceeds maximum',()=>{
  const {g,m}=setup();g.h.x=1800;m.hp=10;m.maxHp=30;step(g,m,.1);
  healMobOutOfCombat(m,4.99,30);assert.equal(m.hp,10);
  healMobOutOfCombat(m,.01,30);assert.equal(m.hp,20);
  g.h.x=530;step(g,m,.1);healMobOutOfCombat(m,20,30);assert.equal(m.hp,20);
  g.h.shadow=1;step(g,m,5.1);healMobOutOfCombat(m,4,30);assert.equal(m.hp,20);
  m.hitAt=g.t;step(g,m,.1);healMobOutOfCombat(m,1,30);assert.equal(m.hp,20);
  healMobOutOfCombat(m,4,30);assert.equal(m.hp,30);healMobOutOfCombat(m,50,30);assert.equal(m.hp,30);
});
test('night shortens warning without shortening the physical attack duration',()=>{
  const trials=[];
  for(const night of [false,true]) {
    const {g,m}=setup();let begin,end;
    for(let i=0;i<240;i++) {
      g.t+=1/120;tickMob(g,m,1/120,night);
      if(m.attacking&&begin===undefined) begin=g.t;
      if(begin!==undefined&&!m.attacking) {end=g.t;break;}
    }
    trials.push({begin,duration:end-begin});
  }
  assert.ok(trials[1].begin<trials[0].begin);assert.ok(Math.abs(trials[1].duration-trials[0].duration)<1/120+.0001);
});

test('hearing outside visual detection never grants extended sight or tracking',()=>{
  const {g,m}=setup();g.h.x=800;m.heard={x:780,until:20};
  step(g,m,.1);const next=step(g,m,.1);assert.equal(next.visible,false);
  assert.equal(next.targetX,780);g.h.x=820;assert.equal(step(g,m,.1).targetX,780);
});

test('actual feet drive night and line of sight',()=>{
  const {g,m}=setup();m.id='slime';m.y=250;g.h.x=530;
  assert.equal(perceptionSettings(g,m,true,{feetY:208}).reaction,.85);
  assert.equal(updateMobPerception(g,m,.1,false,{feetY:208,lineOfSight:()=>true}).visible,true);
});

test('all five profiles stop searching after their own continuous loss duration',()=>{
  for(const [id,{search}] of Object.entries(behaviorProfiles)) {
    const {g,m}=setup(id);m.hurt=.1;assert.equal(step(g,m,.1).visible,true,id);
    m.hurt=0;g.h.shadow=20;g.h.x=1800;
    for(let i=0;i<search*10-1;i++) {
      const p=step(g,m,.1);assert.equal(p.engaged,true,id);assert.equal(p.searching,true,id);
    }
    assert.equal(step(g,m,.1).engaged,false,id);assert.equal(m.perception.returning,true,id);
  }
});

test('ground return finishes at its home column after terrain height changes',()=>{
  for(const dy of [-32,32,512]) {
    const {g,m}=setup();g.h.x=1800;step(g,m,.1);
    m.perception.returning=true;m.y=m.homeY+dy;
    assert.equal(step(g,m,.1).returning,false,`${dy} pixels`);
    assert.equal(step(g,m,.1).returning,false,`must not restart: ${dy}`);
    assert.equal(m.perception.anchorY,m.y);
  }
});

test('flying return requires home height and uses physical feet rather than render position',()=>{
  const {g,m}=setup();g.h.x=1800;m.id='wasp';step(g,m,.1);
  m.perception.returning=true;m.y=m.homeY;
  assert.equal(updateMobPerception(g,m,.1,false,{fly:true,feetY:m.homeY-32}).returning,true);
  m.y=m.homeY+32;
  assert.equal(updateMobPerception(g,m,.1,false,{fly:true,feetY:m.homeY}).returning,false);
});

test('#491 · a nearby hero becomes visible exactly three seconds after withdrawal',()=>{
  const {g,m}=setup();
  assert.ok(step(g,m,1/120).visible);
  m.perception.withdraw=3;
  for(let i=0;i<359;i++)assert.equal(step(g,m,1/120).visible,false);
  assert.equal(step(g,m,1/120).visible,true);
  assert.equal(m.perception.withdraw,0);
});
