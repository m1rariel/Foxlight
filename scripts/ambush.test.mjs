import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { characters } from '../game/characters.js';
import { ambushReady, updateMobPerception } from '../game/mob-perception.js';
import { blocked } from '../game/terrain.js';

function scene(species='fox',wall=false,x=1000) {
  const g=createGame(undefined,species);
  g.map={...g.map,ground:()=>208,baseAt:(u,y)=>y>=208 || wall&&u===1056?'stone':null};
  Object.assign(g.h,{x,y:208,grounded:true,face:1});
  const m=creature('boar',1140,208,'valley',g);
  m.dir=1;g.slimes=[m];g.combatSeed=1;
  return {g,m};
}
function hit(g,m,sneak) {
  const hp=m.hp;
  for(let frame=0;frame<160 && m.hp===hp;frame++)tick(g,STEP,{sneak,slash:true});
  assert.ok(m.hp<hp,'The existing sword action must really connect');
  const number=g.texts.at(-1);
  return {damage:hp-m.hp,color:number.col};
}

for(const {id:species} of characters) {
  test(species+': Alt approach from behind stays unnoticed where open approach starts combat',()=>{
    const quiet=scene(species),open=scene(species);
    tick(open.g,STEP,{right:true});
    assert.equal(open.m.perception.engaged,true);
    const start=quiet.g.h.x;
    for(let frame=0;frame<500 && quiet.m.x-quiet.g.h.x>45;frame++)
      tick(quiet.g,STEP,{sneak:true,right:true});
    assert.ok(quiet.g.h.x>start+90,'The hero must actually approach the target');
    assert.equal(quiet.m.perception.engaged,false);
    assert.equal(quiet.m.heard,null,'Silent steps must not engage a sound-sensitive target');
    assert.equal(quiet.m.dir,1);
    assert.equal(ambushReady(quiet.m,quiet.g.h),true);
    assert.equal(quiet.g.h.hp,100);
    const x=quiet.g.h.x;
    tick(quiet.g,STEP,{right:true});
    assert.ok(quiet.g.h.x>x);
    assert.equal(quiet.m.perception.engaged,true,'Releasing Alt restores normal detection');
  });

  test(species+': the first concealed sword hit is critical; the same engaged target cannot be ambushed again',()=>{
    const {g,m}=scene(species,false,1096);
    tick(g,STEP,{sneak:true});
    assert.equal(ambushReady(m,g.h),true);
    const first=hit(g,m,true);
    assert.deepEqual(first,{damage:18,color:'ffce52'});
    assert.equal(m.perception.engaged,true,'Injury reveals the attacker during this fight');
    assert.equal(ambushReady(m,g.h),false);
    assert.deepEqual(hit(g,m,true),{damage:11,color:'fff7e2'});
    const normal=scene(species,false,1096);normal.m.dir=-1;
    assert.deepEqual(hit(normal.g,normal.m,false),{damage:10,color:'fff7e2'});
  });

  test(species+': C retreats after the ambush and respects a complete stone wall',()=>{
    for(const wall of [false,true]) {
      const {g,m}=scene(species,wall,1096);
      assert.equal(hit(g,m,true).damage,18);
      for(let frame=0;frame<140 && (g.h.action || g.stop>0);frame++)tick(g,STEP,{});
      assert.equal(g.h.action,null);
      tick(g,STEP,{left:true});
      assert.equal(g.h.face,-1);
      const x=g.h.x;
      for(let frame=0;frame<22;frame++)tick(g,STEP,frame===0?{dash:true}:{});
      assert.ok(g.h.x<x);
      assert.equal(g.h.stamina,4);
      assert.equal(blocked(g,g.h.x,g.h.y),false);
      if(wall) {
        assert.ok(x-g.h.x<64);
        assert.ok(g.h.x>=1078,'The six-pixel half body cannot cross the wall’s right edge');
      } else assert.ok(Math.abs(x-g.h.x-64)<1e-7);
      assert.equal(g.h.hp,100);
    }
  });
}

test('concealment uses rendered facing, not patrol intent, and never hides from an engaged or injured target',()=>{
  for(const [dir,patrolDir,concealed] of [[1,-1,true],[-1,1,false],[0,-1,true]]) {
    const {g,m}=scene('fox',false,1096);
    Object.assign(m,{dir,patrolDir});g.h.sneaking=true;
    assert.equal(ambushReady(m,g.h),concealed);
    const result=updateMobPerception(g,m,STEP);
    assert.equal(result.visible,!concealed);
  }
  for(const state of ['engaged','returning','searching','injured','attack','front']) {
    const {g,m}=scene('fox',false,1096);g.h.sneaking=true;
    if(['engaged','returning','searching'].includes(state))m.perception={[state]:true};
    if(state==='injured')m.hurt=.1;
    if(state==='attack')m.attacking=true;
    if(state==='front')m.dir=-1;
    assert.equal(ambushReady(m,g.h),false,state);
  }
});

test('fresh sound or damage still exposes a hero approaching from behind',()=>{
  const heard=scene('fox',false,1096);heard.g.h.sneaking=true;
  heard.m.heard={x:1096,y:208,until:heard.g.t+2};
  assert.equal(updateMobPerception(heard.g,heard.m,STEP).engaged,true);
  const injured=scene('fox',false,1096);injured.g.h.sneaking=true;
  assert.equal(updateMobPerception(injured.g,injured.m,STEP).visible,false);
  injured.m.hp--;injured.m.hitAt=injured.g.t;
  assert.equal(updateMobPerception(injured.g,injured.m,STEP).visible,true);
  assert.equal(ambushReady(injured.m,injured.g.h),false);
});
