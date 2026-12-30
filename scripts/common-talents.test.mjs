import { hold } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { award, points } from '../game/progression.js';
import { buyTalent } from '../game/talents.js';
import { addStock, stockCount } from '../game/inventory.js';
import { blockTarget } from '../game/terrain.js';
import { materialAt } from '../game/grid.js';
import { creature, health } from '../game/encounters.js';
import { tickArena, arenaFloor } from '../game/boss-fight.js';
import { drawSparkLights } from '../game/common-talents.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function run(g,frames,input={}) {
  for (let i=0;i<frames;i++) tick(g,STEP,input);
}

// Exercise each action after a purchase and a real save round trip.
function scene(id) {
  const initial=createGame();
  initial.used=initial.lit=initial.knowsSpark=true;
  award(initial,'beacon');
  if (id) {
    assert.equal(buyTalent(initial,id),true);
    assert.equal(points(initial),0);
  }
  const g=reload(initial);
  assert.deepEqual(g.h.talents,id?[id]:[]);
  assert.equal(points(g),id?0:1);
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.slimes=[];
  g.combatSeed=1;
  return g;
}

test('each common talent costs one point once, Spark knowledge is required',()=>{
  const g=createGame();
  for (const id of ['breath','reach','build','glow']) assert.equal(buyTalent(g,id),false);
  assert.deepEqual(g.h.talents,[]);
  for (let room=126;room<=132;room++) award(g,'room',room);
  assert.equal(points(g),4);
  assert.equal(buyTalent(g,'glow'),false);
  assert.equal(points(g),4);
  g.used=g.lit=g.knowsSpark=true;
  const ids=['glow','build','reach','breath'];
  for (const [i,id] of ids.entries()) {
    assert.ok(buyTalent(g,id));
    assert.equal(buyTalent(g,id),false);
    assert.equal(points(g),3-i);
  }
  const restored=reload(g);
  assert.equal(points(restored),0);
  assert.deepEqual(new Set(restored.h.talents),new Set(ids));
});

test('breath changes only dash delay, including arena and a save mid-recovery',()=>{
  for (const id of [null,'breath']) {
    const delay=id ? .65 : .8;
    let g=scene(id);
    tick(g,STEP,{dash:true});
    assert.equal(g.h.stamina,4);
    assert.equal(g.h.staminaRecovery,-delay);
    run(g,30);
    g=reload(g);
    run(g,Math.round((delay+.7)/STEP)-31);
    assert.equal(g.h.stamina,4);
    tick(g,STEP);
    assert.equal(g.h.stamina,5);
    g=scene(id);
    run(g,90,{charge:true});
    tick(g,STEP);
    assert.equal(g.h.stamina,3);
    assert.equal(g.h.staminaRecovery,-.8);
    g=scene(id);
    const arena={portal:{biome:'jungle'},x:0,y:arenaFloor('jungle',0,1),vy:0,grounded:true};
    tickArena(g,arena,{dash:true},STEP);
    assert.ok(g.h.dash>0);
    assert.equal(g.h.staminaRecovery,-delay);
  }
});

test('reach adds eight pixels only to the third sword hit in either direction',()=>{
  for (const [id,gap,hit] of [[null,60,false],['reach',67,true],['reach',-67,true],['reach',68,false]]) {
    const g=scene(id);
    g.h.face=Math.sign(gap);
    const m=creature('boar',500+gap,208,'valley');
    m.freeze=5;
    g.slimes=[m];
    run(g,108,{slash:true});
    assert.equal(g.h.combo,2);
    assert.equal(m.hp,health('boar'));
    run(g,35,{slash:true});
    assert.equal(g.h.combo,3);
    assert.equal(m.hp<health('boar'),hit);
  }
  for (const [kind,reach] of [['spear',16],['dagger',-8],['sword',8]]) {
    const g=scene('reach');
    g.h.seriesWeapon={kind,tier:1};
    for (let i=0;i<200 && g.h.combo!==3;i++) tick(g,STEP,{slash:true});
    assert.equal(g.h.action.index,3);
    assert.equal(g.h.action.reach,reach);
  }
});

test('build extends actual placement to four cells, preserving sight, mining and stock checks',()=>{
  // The cell centre is eight pixels below the hero's centre.
  const edge=568-Math.sqrt(64**2-8**2);
  for (const [id,x,wall,success] of [[null,edge,false,false],['build',edge,false,true],
      ['build',edge-1,false,false],['build',edge,true,false]]) {
    const g=scene(id);
    Object.assign(g.h,{x,tool:1});
    g.map.baseAt=(u,y)=>y>=208 || (wall && u===528)?'stone':null;
    addStock(g,'dirt',1);
    hold(g,'dirt');
    const block={x:560,y:192,place:true,material:'dirt'};
    assert.equal(blockTarget(g,{...block,place:false}),null);
    assert.equal(blockTarget(g,{...block,material:'paint',finish:'red'}),null);
    assert.equal(blockTarget(g,{...block,material:'torch'}),null);
    tick(g,STEP,{block});
    run(g,24);
    assert.equal(materialAt(g.grid,560,192,'front',g.map.baseAt),success?'dirt':null);
    assert.equal(stockCount(g,'dirt'),success?0:1);
  }
});

test('glow stays at Spark contact for two seconds without a second hit',()=>{
  for (const id of [null,'glow']) {
    const g=scene(id);
    const m=creature('boar',580,208,'valley');
    m.freeze=5;
    g.slimes=[m];
    tick(g,STEP,{cast:{x:580,y:192}});
    for (let i=0;i<90 && g.sparks.length;i++) tick(g,STEP);
    assert.equal(m.hp,health('boar')-10);
    assert.equal(g.sparks.length,0);
    if (!id) {assert.equal(g.sparkLights,undefined);continue;}
    assert.equal(g.sparkLights.length,1);
    const [light]=g.sparkLights;
    assert.ok(Math.abs(light.x-567)<1e-8);
    assert.equal(light.y,192);
    assert.equal(light.remaining,2);
    m.x+=50;
    const calls=[];
    drawSparkLights({w:320,h:240,offsetY:0,glow:(...args)=>calls.push(args)},g,400);
    assert.deepEqual(calls[0].slice(0,2),[167,192]);
    while (g.stop>0) tick(g,STEP);
    run(g,239);
    assert.equal(g.sparkLights.length,1);
    tick(g,STEP);
    assert.equal(g.sparkLights.length,0);
    assert.equal(m.hp,health('boar')-10);
  }
});

test('glow marks ground impact, excludes ice and a Spark expiring in flight',()=>{
  const g=scene('glow');
  g.knowsIce=true;
  tick(g,STEP,{cast:{kind:'ice',x:500,y:300}});
  run(g,20);
  assert.equal(g.h.mana,3);
  assert.equal(g.sparkLights,undefined);
  tick(g,STEP,{cast:{x:500,y:0}});
  run(g,180);
  assert.equal(g.sparks.length,0);
  assert.equal(g.sparkLights,undefined);
  tick(g,STEP,{cast:{x:500,y:300}});
  run(g,20);
  assert.equal(g.sparkLights.length,1);
  assert.equal(g.sparkLights[0].x,500);
  assert.ok(Math.abs(g.sparkLights[0].y-208)<1);
});

test('two Spark impacts retain independent positions and expiry times',()=>{
  const g=scene('glow');
  tick(g,STEP,{cast:{x:500,y:300}});
  run(g,59);
  tick(g,STEP,{cast:{x:600,y:300}});
  run(g,59);
  assert.equal(g.sparkLights.length,2);
  const [first,second]=g.sparkLights;
  assert.ok(first.x<second.x && first.remaining<second.remaining);
  run(g,Math.ceil(first.remaining/STEP-1e-8));
  assert.deepEqual(g.sparkLights,[second]);
  run(g,Math.ceil(second.remaining/STEP-1e-8));
  assert.deepEqual(g.sparkLights,[]);
});
