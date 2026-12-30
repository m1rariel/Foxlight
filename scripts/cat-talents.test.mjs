import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { choose } from '../game/talents.js';
import { award } from '../game/progression.js';
import { isArena } from '../game/boss-fight.js';
import { creature } from '../game/encounters.js';
import { CELL } from '../game/grid.js';
import { drawCatTalents } from '../game/cat-talents.js';
import { drawHero } from '../game/hero.js';
import { effect } from '../game/effects.js';
import { surface } from '../game/art.js';
import { nextFang } from '../game/fang.js';
import { editPack } from '../game/pack-controls.js';

function scene(choices={},wall) {
  const g=createGame(undefined,'cat');
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208 || x===wall?'stone':null};
  Object.assign(g.h,{x:480,y:208,face:1,grounded:true,choices});
  g.slimes=[];
  return g;
}
function run(g,n,input={}) {
  for(let i=0;i<n;i++)tick(g,STEP,input);
}
function target(g,dx) {
  const m=creature('slime',g.h.x+dx,208,'valley');
  Object.assign(m,{freeze:8,hp:200,maxHp:200});
  g.slimes.push(m);
  return m;
}
function cling(side) {
  const g=scene({10:side},512);
  tick(g,STEP,{right:true,jump:true});
  run(g,85,{right:true});
  assert.equal(g.h.wall,1);
  return g;
}

test('10a holds for 1.5 seconds after release, allows jumping and drops on down',()=>{
  for(const key of ['jump','down','timeout']) {
    const g=cling('a'),y=g.h.y;
    run(g,180);
    assert.equal(g.h.y,y);
    assert.equal(g.h.wall,1);
    tick(g,STEP,{[key]:true});
    assert.equal(g.h.wall,0);
    if(key==='jump')assert.ok(g.h.vx<0 && g.h.vy<0);
    else assert.ok(g.h.y>y);
  }
  const g=cling('a');
  tick(g,STEP,{down:true});
  assert.equal(g.h.wall,0);
});

test('10b travels one extra block on the same rebound, with no release hold',()=>{
  const plain=cling(),far=cling('b');
  for(const g of [plain,far]) {
    tick(g,STEP,{jump:true,left:true});
    run(g,45,{left:true});
  }
  assert.ok(Math.abs(plain.h.x-far.h.x-CELL)<1e-8);
  assert.equal(plain.h.y,far.h.y);
  const g=cling('b');
  tick(g,STEP);
  assert.equal(g.h.wall,0);
});

test('20a lasts five seconds with the original twelve-second cooldown',()=>{
  const g=scene({20:'a'});
  tick(g,STEP,{ability:true});
  assert.equal(g.h.shadow,5);
  run(g,599);
  assert.ok(g.h.shadow>0);
  tick(g,STEP,{ability:true});
  assert.equal(g.h.shadow,0);
  assert.ok(Math.abs(g.h.shadowCooldown-7)<1e-8);
});

test('20b refunds one on contact only, including projectiles and multiple targets',()=>{
  for(const kind of ['sword','spark','miss','full']) {
    const g=scene({20:'b'});
    g.h.stamina=kind==='full'?5:2;
    g.knowsSpark=true;
    tick(g,STEP,{ability:true});
    assert.equal(g.h.shadow,4);
    const m=target(g,kind==='miss'?100:30);
    if(kind==='sword')target(g,56);
    tick(g,STEP,kind==='spark'?{cast:{x:m.x,y:192}}:{slash:true});
    assert.equal(g.h.stamina,kind==='full'?5:2);
    run(g,35);
    assert.equal(g.h.shadow,0);
    assert.equal(g.h.stamina,kind==='miss'?2:kind==='full'?5:3,kind);
    assert.equal(m.hp,kind==='miss'?200:170);
    if(kind==='sword')assert.equal(g.slimes[1].hp,170);
  }
});

test('20b refunds exactly one stamina when a shadow bite hits two distant targets',()=>{
  const g=scene({20:'b'});
  const blade=Array.from({length:7},()=>nextFang(g)).find(c=>c.rarity===5);
  const slot=g.pack.cells.indexOf(null);
  g.pack.cells[slot]=blade;
  const app={packFilter:'equipment'};
  editPack(g,app,'cell:'+slot);
  assert.ok(editPack(g,app,'wear:mainHand'));
  const targets=[target(g,80),target(g,110)];
  g.h.stamina=2;
  tick(g,STEP,{ability:true});
  tick(g,STEP,{bite:true});
  assert.equal(g.h.action.fangMove,'bite');
  assert.equal(g.h.stamina,2);
  run(g,35);
  assert.deepEqual(targets.map(m=>m.hp),[125,125]);
  assert.equal(g.h.stamina,3);
});

test('30a requires shadow and a clear six-block body sweep in the facing direction',()=>{
  for(const face of [-1,1]) {
    const g=scene({30:'a'});
    g.h.face=face;
    tick(g,STEP,{ultimate:true});
    assert.equal(g.ultimateCooldown,0);
    tick(g,STEP,{ability:true,ultimate:true});
    assert.equal(g.h.x,480+face*6*CELL);
    assert.ok(g.h.shadow>0 && g.h.ambush);
    assert.equal(g.ultimateCooldown,30);
    tick(g,STEP,{ultimate:true});
    assert.equal(g.h.x,480+face*6*CELL);
    const w=scene({30:'a'},480+face*2*CELL);
    w.h.face=face;
    tick(w,STEP,{ability:true,ultimate:true});
    assert.equal(w.h.x,480);
    assert.equal(w.ultimateCooldown,0);
  }
});

test('30b repeats once from two stationary origins without tripling the copies',()=>{
  const g=scene({30:'b',20:'b'});
  const m=target(g,36),far=target(g,70);
  g.h.stamina=2;
  tick(g,STEP,{ultimate:true});
  assert.equal(g.catCopies.bodies.length,2);
  assert.equal(g.slimes.length,2);
  tick(g,STEP,{ability:true,slash:true});
  run(g,32);
  assert.equal(m.hp,164);
  assert.equal(m.swordRemainder,0);
  assert.equal(far.hp,197);
  assert.equal(far.swordRemainder,0);
  assert.equal(g.h.stamina,3);
  run(g,50);
  tick(g,STEP,{slash:true});
  run(g,35);
  assert.equal(far.swordRemainder,0);
  assert.equal(m.swordRemainder,0);
});

test('30b respects cover, ignores charged attacks and expires after three seconds',()=>{
  const g=scene({30:'b'},512);
  const m=target(g,56);
  tick(g,STEP,{ultimate:true});
  run(g,90,{charge:true});
  run(g,30);
  assert.equal(g.h.action.heavy,true);
  assert.ok(!g.catCopies.spent);
  run(g,60);
  tick(g,STEP,{slash:true});
  run(g,35);
  assert.equal(g.catCopies.spent,true);
  assert.equal(m.swordRemainder,undefined);
  assert.equal(m.hp,200);
  run(g,143);
  assert.ok(g.catCopies);
  tick(g,STEP);
  assert.equal(g.catCopies,null);
});

test('both paths survive a save, keep the alternative locked and retain cooldown',()=>{
  for(const side of ['a','b']) {
    const g=createGame(undefined,'cat',{seed:42,size:'small',generatorVersion:8});
    award(g,'beacon');
    for(const {biome} of g.miniSites) {
      award(g,'biome',biome);
      award(g,'mini',biome);
    }
    for(const gate of g.gates) {
      if(gate.room)award(g,'room',gate.room);
      if(isArena(gate))award(g,'boss',gate.biome);
    }
    for(const rank of [10,20,30])assert.ok(choose(g,rank,side));
    g.used=true;
    const restored=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    tick(restored,STEP,{ability:true,ultimate:true});
    assert.equal(restored.h.shadow,side==='a'?5:4);
    assert.equal(!!restored.catCopies,side==='b');
    assert.equal(!!restored.catStep,side==='a');
    assert.equal(restored.ultimateCooldown,30);
    const loaded=createGame(JSON.parse(JSON.stringify(snapshot(restored))));
    assert.deepEqual(loaded.h.choices,g.h.choices);
    for(const rank of [10,20,30])assert.equal(choose(loaded,rank,side==='a'?'b':'a'),false);
    assert.equal(loaded.ultimateCooldown,30);
    assert.ok(!loaded.catCopies);
  }
});

test('30b stays behind when the Cat moves and consumes a missed swing',()=>{
  const g=scene({30:'b'});
  tick(g,STEP,{ultimate:true});
  run(g,84,{right:true});
  assert.ok(g.h.x>540);
  assert.deepEqual(g.catCopies.bodies.map(b=>b.x),[464,496]);
  tick(g,STEP,{slash:true});
  run(g,60);
  assert.ok(g.catCopies.spent);
  const m=target(g,520-g.h.x);
  tick(g,STEP,{slash:true});
  run(g,35);
  assert.equal(m.hp,200);
  assert.equal(m.swordRemainder,undefined);
});

test('30 draws the shadow step and both translucent silhouettes without advancing gameplay',()=>{
  for(const side of ['a','b']) {
    const g=scene({30:side});
    tick(g,STEP,{ability:true,ultimate:true});
    if(side==='b')tick(g,STEP,{slash:true});
    run(g,23);
    const state=JSON.stringify([g.catStep,g.catCopies]);
    const b=surface(256,256);
    drawCatTalents(b,g,400,drawHero,effect,{trails:true});
    assert.ok(b.data.some(Boolean));
    assert.equal(JSON.stringify([g.catStep,g.catCopies]),state);
  }
});

test('20b refunds the opening hit in an arena as well as in the world',()=>{
  const g=createGame(undefined,'cat',{size:'small',seed:42,generatorVersion:9});
  const gate=g.gates.find(p=>p.biome==='valley' && isArena(p));
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true,choices:{20:'b'}});
  g.miniWins.add('valley');
  const use=()=>tick(g,STEP,{press:true,use:true});
  use();
  function walkTo(x) {
    const s=g.expedition;
    for(let i=0;i<400 && Math.abs(s.x-x)>1.3;i++)
      tick(g,STEP,{right:s.x<x,left:s.x>x});
    assert.ok(Math.abs(s.x-x)<2);
  }
  walkTo(-96);
  use();
  run(g,170);
  walkTo(64);
  g.h.stamina=2;
  g.h.staminaRecovery=0;
  const boss=g.expedition.boss,hp=boss.hp;
  tick(g,STEP,{ability:true,slash:true});
  assert.equal(g.h.stamina,2);
  run(g,26);
  assert.ok(boss.hp<=hp-3);
  assert.equal(g.h.stamina,3);
});
