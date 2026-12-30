import {prepare,counter} from './arena-tactics.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, promptFor } from '../game/world.js';
import { frostPatch } from '../game/boss-fight.js';
import { drawArena } from '../game/boss-arena.js';
import { Screen, c } from '../game/art.js';
import { arenaTracks, arenaScore } from '../game/boss-score.js';
import { session } from '../game/session.js';

const spec={seed:42,size:'small',generatorVersion:9};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function run(g,n,input={}) {for(let i=0;i<n;i++)tick(g,STEP,input);}
function move(g,x) {
  const s=g.expedition;
  for(let i=0;i<900 && Math.abs(s.x-x)>1.3;i++)
    tick(g,STEP,{right:s.x<x,left:s.x>x});
  assert.ok(Math.abs(s.x-x)<2,'Cannot reach '+x+' from '+s.x);
}
function battle() {
  const g=createGame(undefined,'fox',spec),gate=g.gates.find(p=>p.biome==='frost');
  prepare(g);
  assert.ok(gate);
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
  assert.match(promptFor(g).label,/мини-босса/);
  tick(g,STEP,{press:true,use:true});assert.equal(g.expedition,undefined);
  g.miniWins.add('frost');tick(g,STEP,{press:true,use:true});
  assert.equal(g.expedition.portal.biome,'frost');
  move(g,-96);tick(g,STEP,{press:true,use:true});
  assert.ok(g.expedition.boss.intro>1);
  assert.equal(frostPatch(g.expedition.boss),null);
  run(g,170);move(g,106);
  return g;
}
function freeze(g) {
  for(let i=0;i<1800 && g.expedition.boss.phase===1;i++)tick(g,STEP,counter(g));
  assert.equal(g.expedition.boss.phase,2);
  run(g,245);
  assert.deepEqual(frostPatch(g.expedition.boss),{left:-40,right:180});
}

test('White Devourer freezes a limited region and releasing movement on that ice preserves momentum',()=>{
  const dry=battle(),icy=battle();freeze(icy);
  run(dry,20,{right:true});
  const dryX=dry.expedition.x;run(dry,24);
  assert.equal(dry.expedition.x,dryX);
  run(icy,20,{right:true});
  const iceX=icy.expedition.x;run(icy,24);
  assert.ok(icy.expedition.x-iceX>5,'The frozen surface must produce visible sliding');
  assert.ok(icy.expedition.x<180,'Comparison remains inside the ice');
  const b=new Screen();drawArena(b,icy,icy.expedition);
  const y=Math.floor(b.h/2)+64,cx=b.w/2;
  assert.equal(b.data[y*b.w+cx],c('e6fbff'));
  assert.notEqual(b.data[y*b.w+cx-80],c('e6fbff'),'The altar approach stays dry');
});

test('jumping and reversing direction let the hero cross the frozen region and keep fighting',()=>{
  const g=battle();freeze(g);
  run(g,20,{right:true});
  const before=g.expedition.x;
  tick(g,STEP,{left:true,jump:true});
  assert.ok(g.expedition.y<0);
  run(g,105,{left:true});
  assert.ok(g.expedition.x<before-90);
  assert.ok(g.expedition.grounded);
  run(g,100,{left:true});
  assert.ok(g.expedition.x<-40,'An unobstructed route leads off the frozen floor');
  const stop=g.expedition.x;run(g,12);
  assert.equal(g.expedition.x,stop,'Dry ground stops the slide');
  assert.ok(g.h.hp>0);
});

test('ice velocity and damaged boss survive reload without resetting momentum or duplicating reward',()=>{
  let g=battle();freeze(g);
  run(g,20,{right:true});
  const {x,iceVx}=g.expedition,hp=g.expedition.boss.hp;
  assert.ok(iceVx>0);
  g=reload(g);
  assert.equal(g.expedition.x,x);assert.equal(g.expedition.iceVx,iceVx);
  assert.equal(g.expedition.boss.hp,hp);assert.equal(g.expedition.boss.phase,2);
  tick(g,STEP,{});
  assert.ok(g.expedition.x>x);assert.ok(g.expedition.iceVx<iceVx);
  assert.equal(g.coins,0);
});

test('a completed frost fight pays 30 once and its cleared floor no longer slides',()=>{
  let g=battle();freeze(g);
  // No movement was held at the phase change, so the player can keep the
  // chosen position and finish the fight with the existing sword action.
  for(let i=0;i<2500 && g.expedition.boss;i++)tick(g,STEP,counter(g));
  assert.ok(g.bossWins.has('frost'));assert.equal(g.coins,30);
  assert.equal(g.expedition.boss,null);
  run(g,25,{left:true});const x=g.expedition.x;run(g,15);
  assert.equal(g.expedition.x,x);
  g=reload(g);move(g,-96);run(g,80);tick(g,STEP,{press:true,use:true});
  assert.ok(g.expedition.boss.enhanced);assert.equal(g.coins,30);
  move(g,-176);tick(g,STEP,{press:true,use:true});
  assert.ok(!g.expedition);assert.equal(g.coins,30);
});

test('frost has original distinct scores and session switches music at the actual phase transition',()=>{
  assert.ok(arenaTracks.includes('boss_frost_1'));assert.ok(arenaTracks.includes('boss_frost_2'));
  const first=[],second=[];
  arenaScore('boss_frost_1',(...event)=>first.push(event));
  arenaScore('boss_frost_2',(...event)=>second.push(event));
  assert.notDeepEqual(first,second);
  assert.ok(arenaScore('boss_frost_2')<arenaScore('boss_frost_1'));
  const g=battle();g.expedition.boss.hp=451;
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]),tracks=[];
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(id){if(id.startsWith('boss_'))tracks.push(id);}}});
  let now=1;play.frame(now);
  play.keyDown('KeyA');
  for(let i=0;i<15;i++)play.frame(now+=20);
  play.release('KeyA');
  play.keyDown('KeyX');
  for(let i=0;i<60;i++)play.frame(now+=20);
  play.release('KeyX');play.save();
  assert.equal(JSON.parse(files.get(key)).greenPortal.inside.boss.phase,2);
  assert.deepEqual(tracks,['boss_frost_1','boss_frost_2']);
});
