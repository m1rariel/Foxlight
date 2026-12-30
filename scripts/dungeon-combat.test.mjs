import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { dungeonMap, dungeonOpen, startDungeon } from '../game/dungeon.js';
import { drawDungeonEnemies, saveEnemies, startEnemies, tickDungeonCombat } from '../game/dungeon-combat.js';
import { gateId } from '../game/gates.js';
import { session } from '../game/session.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const ids = ['green','blue','purple','gold','black',...Array.from({length:12},(_,i)=>126+i)];
const use = {press:true,use:true};

function atPurplePortal() {
  const g = createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const portal = g.gates.find(p=>gateId(p)==='purple');
  g.forestWins = 10;
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  return {g,portal};
}

function enterPurple() {
  const {g,portal} = atPurplePortal();
  tick(g,STEP,use);
  assert.equal(g.expedition?.portal,portal);
  return g;
}

function playPurple() {
  const start = atPurplePortal().g, key = 'foxlight.world.v2';
  const data = new Map([[key,JSON.stringify(snapshot(start))]]);
  const storage = {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),probe(){}};
  let g, frames = 0;
  const b = new Screen(512,288);
  const play = session({storage,sound:{play(){},enable(){}},draw:state=>{
    g = state;
    return b;
  }});
  const step = ()=>play.frame(frames++*STEP*1000,b.w,b.h);
  step();
  play.keyDown('KeyE');
  step();
  play.release('KeyE');
  assert.equal(g.expedition?.portal.color,'purple');
  return {play,g,step};
}

function atFirstGuard() {
  const g = enterPurple();
  const s = g.expedition, m = s.enemies[0];
  Object.assign(s,{x:m.x-29,y:m.y,grounded:true});
  g.h.face = 1;
  for (let i=0;i<60 && !m.attack;i++) tick(g,STEP);
  assert.ok(m.attack,'the guard starts a visible windup before contact');
  return {g,s,m};
}

test('#565 · each route spawns its own roster and the creature sprites render',()=>{
  const g = createGame();
  const rosters = new Set(), styles = new Set();
  for (const id of ids) {
    const portal = Number.isInteger(id) ? {room:id} : {color:id};
    const s = startDungeon(portal), map = dungeonMap(portal);
    startEnemies(g,s);
    assert.ok(s.enemies.length >= 2 && s.enemies.length <= 4,id);
    assert.equal(s.enemies.length,map.spawns.length,id);
    rosters.add(s.enemies.map(m=>m.id).join('/'));
    for (const [i,m] of s.enemies.entries()) {
      styles.add(m.kind);
      assert.equal(m.hp,m.maxHp,id);
      assert.equal(m.home,map.spawns[i].x,id);
      const b = new Screen(160,150);
      drawDungeonEnemies(b,s,1,m.x-80,112-m.y);
      assert.ok(b.data.some((p,n)=>n>=65*b.w && p!==0),id+' / '+m.id);
    }
    const raw = saveEnemies(s);
    startEnemies(g,s,raw);
    assert.deepEqual(saveEnemies(s),raw,id);
  }
  assert.equal(rosters.size,17);
  assert.equal(styles.size,4);
});

test('#565 · every assigned creature warns before it can hit a hero standing in its reach',()=>{
  const g = createGame();
  for (const id of ids) {
    const portal = Number.isInteger(id) ? {room:id} : {color:id};
    const map = dungeonMap(portal);
    g.expedition = startDungeon(portal);
    const s = g.expedition;
    startEnemies(g,s);
    for (const [i,m] of s.enemies.entries()) {
      const {x,y} = map.spawns[i];
      const dir = x%64<32 ? 1 : -1;
      s.x = x+dir*27;
      s.y = y;
      m.x = x;
      Object.assign(g.h,{hp:100,inv:0,hurt:0});
      const foes = s.enemies;
      s.enemies = [m];
      for (let step=0;step<80 && !m.attack;step++) {
        g.t += STEP;
        tickDungeonCombat(g,s,{},STEP);
      }
      assert.ok(m.attack,id+' / '+m.id);
      assert.equal(g.h.hp,100);
      for (let step=0;step<170 && g.h.hp===100;step++) {
        g.t += STEP;
        tickDungeonCombat(g,s,{},STEP);
      }
      assert.ok(g.h.hp<100,id+' / '+m.id);
      s.enemies = foes;
    }
  }
});

test('#565 · a jump clears the sweep and keeps the hero in local coordinates',()=>{
  const {g,m} = atFirstGuard();
  const {x,y,hp} = g.h;
  for (let i=0;i<47;i++) tick(g,STEP);
  tick(g,STEP,{jump:true});
  for (let i=0;i<42;i++) tick(g,STEP);
  assert.equal(m.attack,null);
  assert.equal(g.h.hp,hp);
  assert.equal(g.h.x,x);
  assert.equal(g.h.y,y);
});

test('#565 · timed parry, held block and exposed hit use the existing defence',()=>{
  const unguarded = atFirstGuard(), blocked = atFirstGuard(), parried = atFirstGuard();
  const hp = unguarded.g.h.hp;
  const stamina = unguarded.g.h.stamina;
  for (let i=0;i<78;i++) {
    tick(unguarded.g,STEP);
    tick(blocked.g,STEP,{guard:true});
    tick(parried.g,STEP,{guard:i>=53});
  }
  assert.ok(unguarded.g.h.hp<hp);
  assert.ok(blocked.g.h.hp<hp && blocked.g.h.hp>unguarded.g.h.hp);
  assert.equal(blocked.g.h.stamina,stamina-2);
  assert.equal(parried.g.h.hp,hp);
  assert.equal(parried.g.h.stamina,stamina-2);
  assert.ok(parried.g.sounds.includes('parry'));
});

test('#565 · blade LMB wounds a guard and reload keeps the current enemy HP',()=>{
  const {g,play,step} = playPurple();
  const s = g.expedition, m = s.enemies[0];
  Object.assign(s,{x:m.x-31,y:m.y,grounded:true});
  assert.equal(g.h.tool,0);
  play.pointerDown('mouse',256,190,false,false);
  for (let i=0;i<30;i++) step();
  play.release('mouse');
  assert.ok(m.hp>0 && m.hp<m.maxHp);
  const saved = saveEnemies(s);
  const reloaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.deepEqual(saveEnemies(reloaded.expedition),saved);
});

test('#565 · G prepares and releases a heavy sword strike',()=>{
  const {g,play,step} = playPurple();
  const s = g.expedition, m = s.enemies[0];
  Object.assign(s,{x:m.x-42,y:m.y,grounded:true});
  const stamina = g.h.stamina;
  play.keyDown('KeyG');
  for (let i=0;i<86;i++) step();
  assert.equal(g.h.stamina,stamina);
  assert.equal(m.hp,m.maxHp);
  play.release('KeyG');
  for (let i=0;i<24;i++) step();
  assert.equal(g.h.stamina,stamina-2);
  assert.ok(m.hp<=m.maxHp-2*10);
});

test('#565 · starter sword clears the three purple guards through normal movement and X',()=>{
  const {g,play,step} = playPurple(), s = g.expedition;
  const coins = g.coins;
  assert.ok(g.pack.cells.some(c=>c?.item==='sword'));
  assert.equal(g.h.tool,0);
  assert.equal(dungeonOpen(s),false);
  let lastX, held = new Set();
  play.keyDown('KeyS');
  function moveTo(dx, move, strike) {
    const wants = new Set();
    if (move && dx>0) wants.add('KeyD');
    if (move && dx<0) wants.add('KeyA');
    if (strike) wants.add('KeyX');
    const jump = move && s.grounded && lastX===s.x && !s.jumpHeld;
    if (jump) wants.add('Space');
    lastX = s.x;
    for (const key of held) if (!wants.has(key)) play.release(key);
    for (const key of wants) if (!held.has(key)) play.keyDown(key);
    held = wants;
    step();
  }
  for (let i=0;i<4200 && !dungeonOpen(s);i++) {
    const m = s.enemies.find(enemy=>enemy.hp>0);
    const dx = m.x-s.x;
    const close = Math.abs(dx)<=36 && Math.abs(m.y-s.y)<=26;
    moveTo(dx,!close || dx*g.h.face<0,close);
    assert.equal(g.expedition,s,'the starting hero survives the encounter');
  }
  assert.deepEqual(s.enemies.map(m=>m.hp),[0,0,0]);
  assert.ok(dungeonOpen(s));
  assert.equal(g.coins,coins);
  const exit = dungeonMap(s.portal).exit;
  for (let i=0;i<900 && !(Math.abs(exit.x-s.x)<14 && s.grounded);i++)
    moveTo(exit.x-s.x,true,false);
  for (const key of held) play.release(key);
  play.release('KeyS');
  play.keyDown('KeyE');
  step();
  play.release('KeyE');
  assert.ok(g.expedition && !g.expedition.trail,'the defeated guards unlock the hall');
  const reloaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  tick(reloaded,STEP,{...use,down:true});
  assert.equal(reloaded.expedition.trail,true);
  assert.ok(dungeonOpen(reloaded.expedition));
  assert.deepEqual(saveEnemies(reloaded.expedition),saveEnemies(s));
});
