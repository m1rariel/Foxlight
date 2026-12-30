import {prepare,counter} from './arena-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { sample } from '../game/audio.js';
import { arenaFloor, bossPosition, bossX, period } from '../game/boss-fight.js';
import { createGame, snapshot, tick, STEP } from '../game/world.js';

const worldKey='foxlight.world.v2';
const spec={seed:42,size:'small',generatorVersion:9};
const advance=(g,time,input)=>{for (let i=0;i<Math.round(time/STEP);i++) tick(g,STEP,input);};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
const ice={kind:'ice',x:256+bossX,y:208-18};

function approach(kind) {
  const g=createGame(undefined,'raccoon',spec);
  const portal=g.gates.find(gate=>gate.biome==='crystal');
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  use(g);
  assert.equal(g.expedition,undefined);
  g.miniWins.add('crystal');
  use(g);
  assert.equal(g.expedition.portal,portal);
  advance(g,.56,{right:true});
  if (kind) Object.assign(g,{lit:true,knowsSpark:true,grimoire:true,knowsIce:true,knowsBarrier:kind==='barrier'});
  return g;
}

function arena(kind) {
  const g=approach(kind);
  use(g);
  assert.ok(g.expedition.boss.intro>1);
  advance(g,1.41);
  Object.assign(g.expedition,{x:-3,y:0,vy:0,grounded:true});
  return g;
}

test('ice aims at the position at cast time; it can be dodged or hit after restoring the wind-up',()=>{
  const g=arena('ice'),s=g.expedition;
  tick(g,STEP,{cast:ice});
  assert.equal(g.h.mana,3);
  assert.equal(s.boss.mirror.copy.x,-3);
  assert.equal(s.boss.mirror.copy.y,-16);
  const stationary=reload(g);
  advance(g,.65,{left:true});
  assert.equal(s.boss.mirror.copy.x,-3);
  // The hero is already airborne when the lance reaches the old ground position.
  tick(g,STEP,{jump:true});
  advance(g,.67);
  assert.equal(g.h.hp,100);
  assert.equal(s.boss.hp,1100);
  advance(g,.3);
  assert.equal(s.boss.mirror.copy,null);
  advance(stationary,1.15);
  assert.equal(stationary.h.hp,84);
  assert.ok(stationary.h.conditions.slow);
});

test('an unknown spell or a cast without enough mana never triggers a copy',()=>{
  const g=arena(),s=g.expedition;
  for(const cast of [ice,{kind:'barrier'}]) {
    tick(g,STEP,{cast});
    assert.equal(g.h.mana,5);
    assert.equal(s.boss.mirror.copy,undefined);
  }
  Object.assign(g,{knowsBarrier:true,knowsIce:true});
  g.h.mana=1;
  for(const cast of [ice,{kind:'barrier'},{kind:'ice',x:NaN,y:10}]) {
    tick(g,STEP,{cast});
    assert.equal(g.h.mana,1);
    assert.equal(s.boss.mirror.copy,undefined);
  }
});

test('mirror barrier lasts five seconds and halves damage across saves and odd hits',()=>{
  let g=arena('barrier'),s=g.expedition;
  tick(g,STEP,{cast:{kind:'barrier'}});
  assert.equal(g.h.mana,3);
  assert.equal(g.h.barrier,5);
  assert.equal(s.boss.mirror.copy.kind,'barrier');
  advance(g,.64);
  assert.equal(s.boss.mirror.barrier,0);
  tick(g,STEP);
  assert.equal(s.boss.mirror.barrier,5);
  s.boss.time=0;
  Object.assign(s,{x:106,y:0,vy:0,grounded:true});
  // Exercise the actual melee hit with controlled damage.
  g.h.action={t:.18,face:1,tool:0,power:.3};
  tick(g,STEP);
  assert.equal(s.boss.hp,1119);
  g=reload(g);s=g.expedition;
  assert.equal(s.boss.mirror.barrierRemainder,.5);
  g.h.action={t:.18,face:1,tool:0,power:.3};
  tick(g,STEP);
  assert.equal(s.boss.hp,1117);
  const remaining=s.boss.mirror.barrier;
  advance(g,remaining);
  assert.equal(s.boss.mirror.barrier,0);
  s.x=bossPosition(s.boss)-20;
  g.h.action={t:.18,face:1,tool:0,power:.3};
  tick(g,STEP);
  assert.equal(s.boss.hp,1114);
});

function play(g, data=new Map([[worldKey,JSON.stringify(snapshot(g))]])) {
  const tracks=[];
  const input=session({storage:{probe(){},getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)},
    sound:{enable(){},play(id){if(id.startsWith('boss_') || id==='music') tracks.push(id);}}});
  let now=1;
  const frames=(count=1)=>{for (let i=0;i<count;i++) input.frame(now+=50,512,288);};
  const read=()=>{input.save();return JSON.parse(data.get(worldKey));};
  const tap=key=>{input.keyDown(key);input.release(key);frames();};
  frames();
  return {input,frames,read,tap,tracks,restart:()=>play(g,new Map(data))};
}

test('a moving player lance survives session restart and hits on the same frame',()=>{
  const p=play(arena('ice'));
  p.input.point(ice.x,ice.y);
  p.tap('KeyI');
  const before=p.read();
  assert.equal(before.mana,3);
  assert.equal(before.greenPortal.inside.boss.hp,1120);
  const resumed=p.restart();
  const resumedBefore=resumed.read();
  assert.deepEqual(resumedBefore.greenPortal.inside.boss.iceLances,before.greenPortal.inside.boss.iceLances);
  assert.ok(before.greenPortal.inside.boss.iceLances[0].age>0);
  for (let i=0;i<23;i++) {
    p.frames();
    resumed.frames();
    const live=p.read(),loaded=resumed.read();
    assert.equal(loaded.greenPortal.inside.boss.hp,live.greenPortal.inside.boss.hp);
    assert.equal(loaded.hp,live.hp);
    assert.equal(loaded.mana,live.mana);
  }
  const after=resumed.read();
  assert.equal(after.greenPortal.inside.boss.hp,1100);
  assert.equal(after.hp,84);
  assert.equal(after.mana,3);
  assert.equal(after.greenPortal.inside.boss.iceLances?.length??0,0);
});

test('I then U keeps the hero protected on the same frame after session restart',()=>{
  const p=play(arena('barrier'));
  p.input.point(ice.x,ice.y);
  p.tap('KeyI');
  p.tap('KeyU');
  const before=p.read();
  assert.equal(before.mana,1);
  assert.equal(before.hp,100);
  assert.equal(before.greenPortal.inside.boss.mirror.copy.kind,'ice');
  const resumed=p.restart();
  for (let i=0;i<22;i++) {
    p.frames();
    resumed.frames();
    const live=p.read(),loaded=resumed.read();
    assert.equal(loaded.hp,live.hp);
    assert.equal(loaded.barrier,live.barrier);
    assert.equal(loaded.mana,live.mana);
  }
  const after=resumed.read();
  assert.equal(after.hp,92);
  assert.equal(after.greenPortal.inside.boss.hp,1100);
  assert.equal(after.mana,1);
  assert.ok(after.barrier>0 && after.barrier<5);
});

test('hero barrier restores the remaining duration and the half point from odd damage',()=>{
  const g=arena('barrier');
  tick(g,STEP,{cast:{kind:'barrier'}});
  g.h.conditions={poison:{remaining:2,next:STEP}};
  advance(g,.2);
  assert.equal(g.h.hp,99);
  assert.equal(g.h.barrierRemainder,.5);
  const saved=snapshot(g),loaded=reload(g);
  assert.equal(loaded.h.barrier,g.h.barrier);
  assert.equal(loaded.h.barrierRemainder,.5);
  advance(g,1);
  advance(loaded,1);
  assert.equal(g.h.hp,97);
  assert.equal(loaded.h.hp,97);
  const beforeExpiry=g.h.barrier-STEP;
  advance(g,beforeExpiry);
  advance(loaded,beforeExpiry);
  assert.ok(g.h.barrier>0);
  assert.equal(loaded.h.barrier,g.h.barrier);
  tick(g,STEP);
  tick(loaded,STEP);
  assert.equal(g.h.barrier,0);
  assert.equal(loaded.h.barrier,0);
  assert.equal(snapshot(loaded).barrier,undefined);
  assert.equal(snapshot(loaded).barrierRemainder,undefined);

  for (const barrier of [undefined,-1,0,5.1,Infinity,'3']) {
    const invalid=createGame({...saved,barrier});
    assert.equal(invalid.h.barrier,0);
    assert.equal(snapshot(invalid).barrierRemainder,undefined);
  }
  const invalidRemainder=createGame({...saved,barrierRemainder:.75});
  assert.equal(invalidRemainder.h.barrier,saved.barrier);
  assert.equal(invalidRemainder.h.barrierRemainder,0);
});

test('loading rejects invalid ice lances without dropping a valid shot',()=>{
  const g=arena('ice');
  tick(g,STEP,{cast:ice});
  advance(g,.1);
  const save=JSON.parse(JSON.stringify(snapshot(g)));
  const boss=save.greenPortal.inside.boss;
  const [valid]=boss.iceLances;
  boss.iceLances=[null,{...valid,kind:'spark'},{...valid,x:225},{...valid,y:0},{...valid,y:-1000},
    {...valid,dx:0,dy:0},{...valid,dy:Infinity},{...valid,age:-.1},{...valid,age:.8},
    {...valid,power:999},{...valid,power:6,fromShadow:true},{...valid,fromShadow:1},valid];
  const loaded=createGame(save);
  assert.deepEqual(loaded.expedition.boss.iceLances,[valid]);
  advance(loaded,.5);
  assert.equal(loaded.expedition.boss.hp,1100);
  delete boss.iceLances;
  assert.ok(createGame(save).expedition.boss);
});

test('native-style shortcut input casts I with cursor and U without a cursor in separate fights',()=>{
  for(const [kind,key] of [['ice','KeyI'],['barrier','KeyU']]) {
    const g=approach(kind),p=play(g);
    p.tap('KeyE');
    assert.ok(p.read().greenPortal.inside.boss.intro>1);
    p.frames(30);
    if (kind==='ice') p.input.point(ice.x,ice.y);
    p.tap(key);
    const saved=p.read();
    assert.equal(saved.mana,3);
    assert.equal(saved.greenPortal.inside.boss.mirror.copy.kind,kind);
  }
});

test('two distinct phase loops play during a sword-only victory with the raised floor',()=>{
  const g=arena();
  Object.assign(g.expedition,{x:106,grounded:true});
  prepare(g);
  const p=play(g);
  let face=1;
  for(let i=0;i<800 && !p.tracks.includes('music');i++) {
    const room=p.read().greenPortal.inside;
    if(!room.boss)break;
    const input=counter({expedition:{...room,portal:{biome:'crystal'}},h:{face}});
    for(const [code,pressed] of [['KeyA',input.left],['KeyD',input.right],['KeyX',input.slash],['Space',input.jump]])
      if(pressed)p.input.keyDown(code);else p.input.release(code);
    if(input.left || input.right)face=input.left?-1:1;
    p.frames();
  }
  p.input.release('KeyX');
  assert.deepEqual(p.tracks,['boss_crystal_1','boss_crystal_2','music']);
  assert.equal(p.read().coins,30);
  assert.deepEqual(p.read().bossWins,['crystal']);
  assert.equal(arenaFloor('crystal',42,1),0);
  assert.equal(arenaFloor('crystal',42,2),-24);
  assert.ok(sample('boss_crystal_1').some(v=>Math.abs(v)>.02));
  assert.ok(sample('boss_crystal_2').some(v=>Math.abs(v)>.02));
  assert.notEqual(sample('boss_crystal_1').length,sample('boss_crystal_2').length);
});
