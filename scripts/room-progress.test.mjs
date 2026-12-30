import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { award, xp, points } from '../game/progression.js';
import { bossNames } from '../game/gates.js';
import { altar, arenaFloor } from '../game/boss-fight.js';
import { reachDungeonRoom } from './dungeon-travel.mjs';

const make=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const use=g=>tick(g,STEP,{press:true,use:true});
function enter(g,gate){
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
  use(g);
  assert.equal(g.expedition?.portal,gate);
  if(gate.room)reachDungeonRoom(g);
}
function interact(g,x,y=0){
  Object.assign(g.expedition,{x,y,vy:0,grounded:true});
  use(g);
}
function leave(g){
  interact(g,-176);
  assert.equal(g.expedition,null);
}

const destinations={126:[168,0],130:[184,-24],132:[120,0],134:[176,-88],135:[176,-92],137:[184,-8]};
test('each of the twelve goals pays once on return, including a save inside and a replay after loading',()=>{
  let g=make();
  for(let room=126;room<=137;room++){
    const visit=()=>enter(g,g.gates.find(p=>p.room===room));
    const before=xp(g);
    visit();
    if(!destinations[room])interact(g,-112); // A clue alone is insufficient.
    leave(g);
    assert.equal(xp(g),before,'early exit '+room);
    visit();
    interact(g,...(destinations[room]??[160,-48]));
    assert.equal(xp(g),before,'still inside '+room);
    g=reload(g);
    assert.equal(xp(g),before,'loaded inside '+room);
    leave(g);
    assert.equal(xp(g),before+60,'return '+room);
    const balance=points(g);
    g=reload(g);
    assert.equal(xp(g),before+60);
    assert.equal(points(g),balance);
    visit();
    interact(g,...(destinations[room]??[160,-48]));
    leave(g);
    assert.equal(xp(g),before+60,'replay '+room);
  }
});

test('a blocked return and death after inspecting the goal do not count as an exit',()=>{
  const g=make();
  enter(g,g.gates.find(p=>p.room===128));
  const before=xp(g);
  interact(g,160,-48);
  assert.equal(g.expedition.progress,8);
  const west=g.map.west;
  g.map.west=g.map.east;
  interact(g,-176);
  g.map.west=west;
  assert.ok(g.expedition);
  assert.equal(xp(g),before);
  g.h.hp=0;
  use(g);
  assert.ok(!g.expedition);
  assert.equal(xp(g),before);
});

test('a lethal boss attack does not pay for a victory',()=>{
  const g=make();
  g.miniWins.add('valley');
  enter(g,g.gates.find(p=>p.biome==='valley'));
  interact(g,altar);
  const before=xp(g);
  Object.assign(g.expedition.boss,{intro:0,time:1.35,target:altar});
  g.h.hp=1;
  tick(g,STEP,{});
  assert.equal(g.h.hp,0);
  assert.ok(!g.expedition);
  assert.ok(!g.bossWins.has('valley'));
  assert.equal(xp(g),before);
});

test('only a real boss kill pays, once per biome, before leaving the arena',()=>{
  let g=make();
  for(const id of Object.keys(bossNames)){
    g.miniWins.add(id);
    award(g,'mini',id);
    const start=()=>{
      enter(g,g.gates.find(p=>p.biome===id));
      interact(g,altar);
      assert.ok(g.expedition.boss);
    };
    const before=xp(g);
    start();
    leave(g);
    assert.equal(xp(g),before,'retreat '+id);
    start();
    Object.assign(g.expedition.boss,{hp:1,phase:2,intro:0});
    if(id==='depths')g.expedition.boss.field.armor=2; // Last hit after the climb.
    g=reload(g);
    assert.equal(xp(g),before);
    Object.assign(g.expedition,{x:106,y:arenaFloor(id,106,2)});
    g.h.face=1;
    for(let i=0;i<60 && g.expedition.boss;i++)tick(g,STEP,{slash:true});
    assert.ok(g.bossWins.has(id),id);
    assert.equal(xp(g),before+150,id);
    const balance=[xp(g),points(g)],coins=g.coins;
    const sameProgress=()=>assert.deepEqual([xp(g),points(g)],balance,id);
    g=reload(g);
    sameProgress();
    interact(g,altar);
    assert.equal(g.expedition.boss.enhanced,true);
    assert.equal(g.coins,coins);
    sameProgress();
    Object.assign(g.expedition.boss,{hp:1,phase:2,intro:0});
    if(id==='depths')g.expedition.boss.field.armor=2; // Last hit after the climb.
    g=reload(g);
    assert.equal(g.expedition.boss.enhanced,true);
    sameProgress();
    Object.assign(g.expedition,{x:106,y:arenaFloor(id,106,2)});
    g.h.face=1;
    for(let i=0;i<60 && g.expedition.boss;i++)tick(g,STEP,{slash:true});
    assert.equal(g.expedition.boss,null);
    assert.ok(g.bossRematchWins.has(id));
    assert.equal(g.coins,coins+60);
    sameProgress();
    g=reload(g);
    leave(g);
    assert.equal(g.coins,coins+60);
    sameProgress();
  }
});
