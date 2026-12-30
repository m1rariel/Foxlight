import { syncRingBonuses } from '../game/vitals.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { gateId } from '../game/gates.js';
import { restoreDungeon, startDungeon, threshold } from '../game/dungeon.js';
import { startEnemies, tickDungeonCombat } from '../game/dungeon-combat.js';
import { dungeonRosters } from '../game/dungeon-enemies.js';
import { combatRoll } from '../game/mimic-loot.js';
import { huntDrop } from '../game/hunt-loot.js';
import { mobStats } from '../game/mob-ai.js';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { MAX_STACK } from '../game/backpack.js';

const world = () => createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
const use = {press:true,use:true};
function enter(color) {
  const g = world();
  const p = color === 'green' ? g.greenPortal : g.gates.find(p=>p.color===color);
  g.lit = true;
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  tick(g,STEP,use);
  assert.equal(g.expedition?.portal,p);
  return g;
}

function finish(g,id,seed) {
  const s = g.expedition, m = s.enemies.find(m=>m.id===id);
  g.combatSeed = seed;
  g.h.face = 1;
  Object.assign(s,{x:m.x-6,y:m.y,grounded:true});
  m.hp = 1;
  for (let i=0;i<26;i++) tick(g,STEP,{slash:i===0});
  assert.equal(m.hp,0);
  assert.ok(s.lootNotice.until>g.t);
  assert.ok(g.sounds.includes('loot'));
}

function reload(g) {
  const copy = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(copy.used);
  assert.equal(copy.combatSeed,g.combatSeed);
  assert.deepEqual(copy.coinDrops,g.coinDrops);
  assert.equal(copy.coins,g.coins);
  return copy;
}

test('17 passages use world species loot and weight, with one roll per kill and no coins', () => {
  const g = world(), coins = g.coins, seen = new Set();
  for (const id of Object.keys(dungeonRosters)) {
    const p = id === 'green' ? g.greenPortal : g.gates.find(p=>String(gateId(p))===id);
    const s = g.expedition = startDungeon(p);
    startEnemies(g,s);
    for (const m of s.enemies) {
      seen.add(m.id);
      // This seed yields three units for heavy species, even when a local
      // encounter has a different combat class from its outdoor counterpart.
      const probe = {combatSeed:470};
      g.combatSeed = probe.combatSeed;
      combatRoll(probe); // sword critical
      combatRoll(probe); // species loot
      const {loot=[]} = huntDrop(probe.combatSeed,m.id,mobStats[m.id]?.heavy,0);
      if (m.id==='slime') loot.push({item:'spark',count:1});
      assert.ok(loot.length,m.id);
      const before = structuredClone(g.pack.cells);
      Object.assign(g.h,{action:null,face:1});
      Object.assign(s,{x:m.x,y:m.y});
      m.hp = 1;
      tickDungeonCombat(g,s,{slash:true},.19);
      assert.equal(m.hp,0,m.id);
      assert.equal(g.combatSeed,probe.combatSeed,m.id);
      for (const {item,count} of loot) assert.equal(removeStock(g,item,count),count,item);
      assert.deepEqual(g.pack.cells,before,m.id);
      assert.equal(g.coins,coins);
      assert.deepEqual(g.coinDrops,[]);
    }
  }
  assert.equal(seen.size,44);
});

test('a passage slime grants its spark and rare ring once across repeated saves', () => {
  const g = enter('green');
  finish(g,'slime',0);
  assert.match(g.expedition.lootNotice.text,/Кольцо искорки/);
  const loaded = reload(reload(g));
  assert.equal(loaded.expedition.enemies[0].hp,0);
  for (let i=0;i<30;i++) tick(loaded,STEP,{slash:i===0});
  for (const item of ['spark','trophy-slime','slimeGel']) assert.equal(stockCount(loaded,item),1);
  assert.deepEqual(loaded.coinDrops,[]);
});

for (const seed of [0,15]) test('full pack leaves '+(seed?'just the spark':'spark and loot')+' at the outdoor portal', () => {
  const g = enter('green'), {x,y} = g.greenPortal;
  addStock(g,'stone',MAX_STACK*g.pack.cells.length);
  finish(g,'slime',seed);
  assert.match(g.expedition.lootNotice.text,/У входа/);
  assert.deepEqual(g.coinDrops,[{x,y,vy:0,coin:false,spark:true,...(seed===0 && {
    source:'slime',loot:[{item:'trophy-slime',count:1},{item:'slimeGel',count:1}],
  })}]);
  const loaded = reload(g);
  removeStock(loaded,'stone',3*MAX_STACK);
  Object.assign(loaded.expedition,{x:threshold,y:0,vy:0,grounded:true});
  tick(loaded,STEP,use);
  assert.equal(loaded.expedition,null);
  tick(loaded,STEP);
  const outside = reload(loaded);
  assert.equal(stockCount(outside,'spark'),1);
  assert.equal(stockCount(outside,'trophy-slime'),seed?0:1);
  assert.equal(stockCount(outside,'slimeGel'),seed?0:1);
  assert.deepEqual(outside.coinDrops,[]);
  assert.equal(outside.coins,g.coins);
});

test('partial heavy stack stays split across inventory and portal after reload', () => {
  const g = enter('blue'), {x,y} = g.expedition.portal;
  addStock(g,'wildFur',MAX_STACK-1);
  addStock(g,'stone',MAX_STACK*g.pack.cells.length);
  finish(g,'boar',196);
  assert.match(g.expedition.lootNotice.text,/Клык корнерыла.*Дикий мех ×3.*Остаток у входа/);
  const loaded = reload(g);
  assert.equal(stockCount(loaded,'wildFur'),MAX_STACK);
  assert.deepEqual(loaded.coinDrops,[{x,y,vy:0,coin:false,source:'boar',loot:[
    {item:'trophy-boar',count:1},{item:'boarTusk',count:1},{item:'wildFur',count:2},
  ]}]);
});

test('#568 · boosted mushroom jump keeps its velocity on reload without expanding other rooms or fall limits',()=>{
  const g=world(),portal=g.gates.find(p=>p.room===131);
  for(const [slot,item] of Object.entries({feet:'springBoots',ring1:'hunt-sky',ring2:'trophy-frog'})) {
    addStock(g,item,1);
    g.gear[slot]=item;
  }
  syncRingBonuses(g);
  g.lit=true;
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  tick(g,STEP,use);
  const s=g.expedition;
  assert.equal(s.portal,portal);
  Object.assign(s,{x:357,y:32,grounded:true});
  tick(g,STEP,{jump:true});
  assert.ok(s.vy < -540);
  for(let i=0;i<8;i++) {
    const saved=reload(g);
    assert.equal(saved.expedition.vy,s.vy);
    assert.equal(saved.expedition.y,s.y);
    tick(saved,STEP);
    tick(g,STEP);
    assert.equal(saved.expedition.y,s.y);
  }
  for(const vy of [-556,511,NaN,Infinity]) assert.equal(restoreDungeon(portal,{x:357,y:0,vy}).vy,0);
  assert.equal(restoreDungeon({room:130},{x:357,y:0,vy:-540}).vy,0);
});

test('#568 · speed from three trophies survives loading both the icy passage and fortress',()=>{
  const g=world(),portal=g.gates.find(p=>p.room===132);
  for(const [slot,item] of Object.entries({accessory1:'trophy-hound',accessory2:'trophy-leopard',ring1:'trophy-cobra'})) {
    addStock(g,item,1);
    g.gear[slot]=item;
  }
  syncRingBonuses(g);
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  tick(g,STEP,use);
  const s=g.expedition;
  Object.assign(s,{x:270,y:-32,grounded:true});
  for(let i=0;i<60;i++) tick(g,STEP,{right:true});
  assert.ok(s.glide>210);
  assert.equal(reload(g).expedition.glide,s.glide);
  Object.assign(s,{trail:false,x:-176,y:0,vy:0,grounded:true});
  for(let i=0;i<30;i++) tick(g,STEP,{right:true});
  assert.ok(s.slide>147);
  assert.equal(reload(g).expedition.slide,s.slide);
});
