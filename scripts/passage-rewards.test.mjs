import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { names } from '../game/biomes.js';
import { bossNames } from '../game/gates.js';
import { award } from '../game/progression.js';
import { choose } from '../game/talents.js';
import { wolfHit } from '../game/wolf-pack.js';
import { nextFang } from '../game/fang.js';
import { editPack } from '../game/pack-controls.js';
import { healthLimit } from '../game/vitals.js';
import { reachDungeonRoom } from './dungeon-travel.mjs';

const world = species => createGame(undefined,species,{size:'small',seed:42,generatorVersion:9});
const use = {press:true,use:true};
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function run(g,frames,input={}) {
  for(let i=0;i<frames;i++)tick(g,STEP,input);
}
function rank30(g,side) {
  award(g,'beacon');
  for(const id of Object.keys(names)){award(g,'biome',id);award(g,'mini',id);}
  for(let id=126;id<=137;id++)award(g,'room',id);
  for(const id of Object.keys(bossNames))award(g,'boss',id);
  assert.ok(choose(g,30,side));
}
function enter(g,p=g.greenPortal,prepare) {
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  if(prepare)tick(g,STEP,prepare);
  tick(g,STEP,use);
  assert.equal(g.expedition?.portal,p);
}
function fightSlime(g) {
  const s=g.expedition,m=s.enemies[0];
  assert.equal(m.id,'slime');
  assert.equal(m.hp,m.maxHp);
  for(let i=0;i<720 && m.hp;i++){
    const dx=m.x-s.x;
    tick(g,STEP,{left:dx<-24,right:dx>24,slash:Math.abs(dx)<40});
  }
  assert.equal(m.hp,0);
  assert.ok(g.h.hp>0);
}
// Place a wounded enemy in reach to isolate the killing blow and cooldown.
function finish(g,index) {
  const s=g.expedition,m=s.enemies[index];
  assert.ok(m.hp>0);
  Object.assign(s,{x:m.x-18,y:m.y,vy:0,grounded:true});
  g.h.face=1;
  m.hp=1;
  for(let i=0;i<120 && m.hp;i++)tick(g,STEP,{slash:true});
  assert.equal(m.hp,0);
}
function surfaceSlime(g) {
  const m=g.slimes.find(m=>m.id==='slime' && m.hp>0);
  Object.assign(g.h,{x:m.x-32,y:m.y,face:1,grounded:true});
  m.freeze=30;
  for(let i=0;i<600 && m.hp;i++)tick(g,STEP,{slash:true});
  assert.equal(m.hp,0);
}

test('#602 · passage expires series during ancient form, then rage and ghosts, without moving or biting outside',()=>{
  let g=world('wolf');
  rank30(g,'a');
  enter(g,g.greenPortal,{ability:true,ultimate:true});
  wolfHit(g);
  const p=g.wolves,alpha={...p.alpha},ghosts=structuredClone(p.ghosts);
  const m=g.slimes[0],hp=m.hp;
  Object.assign(m,{x:g.h.x+18,y:g.h.y});
  assert.equal(ghosts.length,2);
  run(g,359);
  assert.deepEqual(p.alpha,alpha);
  assert.deepEqual(p.ghosts,ghosts);
  assert.equal(m.hp,hp);
  assert.equal(p.rage.series,1);
  g=reload(g);
  tick(g,STEP);
  assert.equal(g.wolves.rage.series,0);
  assert.equal(g.wolves.rage.seriesRemaining,0);
  assert.equal(g.wolves.rage.value,1);
  // Activation used one frame of ancient form before entering the portal.
  run(g,599);
  assert.equal(g.wolves.ancient,0);
  assert.equal(g.wolves.rage.value,1);
  assert.equal(g.wolves.ghosts.length,2);
  tick(g,STEP);
  assert.equal(g.wolves.ghosts.length,0);
  assert.equal(g.wolves.rage.value,1-STEP);
  assert.ok(Math.abs(g.wolves.cooldown-12)<1e-8);
});

test('#602 · pack cooldown runs once per step in a hall and a boss arena',()=>{
  const g=world('wolf');
  enter(g,g.greenPortal,{ability:true});
  reachDungeonRoom(g);
  const left=g.wolves.cooldown;
  assert.ok(left>1);
  run(g,120);
  assert.ok(Math.abs(g.wolves.cooldown-left+1)<1e-8);
  const arena=world('wolf');
  arena.miniWins.add('valley');
  enter(arena,arena.gates.find(p=>p.biome==='valley'),{ability:true});
  wolfHit(arena);
  run(arena,120);
  assert.ok(Math.abs(arena.wolves.cooldown-19)<1e-8);
  assert.ok(Math.abs(arena.wolves.rage.seriesRemaining-2)<1e-8);
});

for(const outsideFirst of [false,true])test('#603 · one slime event across reload, first victory '+(outsideFirst?'outside':'inside'),()=>{
  let g=world('fox');
  if(outsideFirst){
    surfaceSlime(g);
    g=reload(g);
  }
  enter(g);
  fightSlime(g);
  assert.equal(g.progression.xp,15);
  g=reload(g);
  assert.equal(g.expedition.enemies[0].hp,0);
  if(!outsideFirst){
    run(g,95,{left:true});
    tick(g,STEP,use);
    assert.equal(g.expedition,null);
    surfaceSlime(g);
  }
  assert.deepEqual(reload(g).progression,{xp:15,points:0,events:[['enemy','slime']]});
});

test('#604 · each passage kill earns one Fox wisp up to five, including across saves',()=>{
  let g=world('fox');
  enter(g);
  g.wisps=3;
  fightSlime(g);
  assert.equal(g.wisps,4);
  g=reload(g);
  assert.equal(g.wisps,4);
  finish(g,1);
  assert.equal(g.wisps,5);
  finish(g,2);
  assert.equal(reload(g).wisps,5);
});

test('#605 · only Raccoon 30a remembers the passage slime for 20 seconds, across reload',()=>{
  for(const choice of ['a','b',null]){
    let g=world('raccoon');
    if(choice)rank30(g,choice);
    enter(g);
    fightSlime(g);
    assert.equal(g.wisps,0);
    assert.equal(g.slimeMemory??0,choice==='a'?20:0);
    if(choice!=='a')continue;
    run(g,120);
    g=reload(g);
    assert.ok(Math.abs(g.slimeMemory-19)<1e-8);
    run(g,2279);
    assert.ok(g.slimeMemory>0);
    tick(g,STEP);
    assert.equal(g.slimeMemory,0);
    finish(g,1);
    assert.equal(g.slimeMemory,0);
  }
});

function hunger() {
  const g=world('fox');
  const blade=Array.from({length:7},()=>nextFang(g)).find(c=>c.rarity===4);
  const i=g.pack.cells.indexOf(null),app={packFilter:'equipment'};
  g.pack.cells[i]=blade;
  editPack(g,app,'cell:'+i);
  assert.ok(editPack(g,app,'wear:mainHand'));
  assert.equal(g.h.fangTier,4);
  enter(g);
  return g;
}
test('#606 · Hunger heals five, respects the saved three-second cooldown and caps at max HP',()=>{
  let g=hunger();
  g.h.hp=70;
  finish(g,0);
  assert.equal(g.h.hp,75);
  assert.equal(g.h.hungerCooldown,3);
  assert.ok(g.expedition.combatTexts.some(n=>n.str==='+5'));
  g=reload(g);
  assert.equal(g.h.hungerCooldown,3);
  finish(g,1);
  assert.equal(g.h.hp,75);
  assert.ok(g.h.hungerCooldown>0 && g.h.hungerCooldown<3);
  run(g,Math.round(g.h.hungerCooldown/STEP)-1);
  assert.ok(g.h.hungerCooldown>0);
  tick(g,STEP);
  assert.ok(!g.h.hungerCooldown);
  g.h.hp=healthLimit(g.h)-2;
  finish(g,2);
  assert.equal(g.h.hp,healthLimit(g.h));
  assert.ok(g.expedition.combatTexts.some(n=>n.str==='+2'));
});
test('#606 · starter sword does not heal on passage kills',()=>{
  const g=world('fox');
  enter(g);
  g.h.hp=70;
  finish(g,0);
  assert.equal(g.h.hp,70);
  assert.ok(!g.h.hungerCooldown);
});
