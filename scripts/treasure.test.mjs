import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, readableProgress, snapshot, STEP, tick } from '../game/world.js';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { MAX_STACK } from '../game/backpack.js';
import { blockTarget } from '../game/terrain.js';
import { presets } from '../game/difficulty.js';
import { gateId } from '../game/gates.js';
import { portalPrompt } from '../game/portal.js';
import { hallTreasure, isPlatformRoom } from '../game/treasure-halls.js';
import { nearbyTreasure, openTreasure, takeTreasure, treasureLeft, treasureRoll, waitingTreasures } from '../game/treasure.js';
import { treasureById, treasureRows } from '../game/treasure-table.js';
import { reachDungeonRoom } from './dungeon-travel.mjs';

const spec={seed:42,generatorVersion:9,size:'small'};
const use={use:true,press:true};
function fresh(version=9){
  const g=createGame(undefined,'fox',{...spec,generatorVersion:version});
  g.slimes=[];
  if(g.encounters)g.encounters.remaining=60;
  return g;
}
function reload(g){
  const save=JSON.parse(JSON.stringify(snapshot(g)));
  assert.ok(readableProgress(save));
  const copy=createGame(save);
  assert.deepEqual(copy.treasureSites,g.treasureSites);
  assert.deepEqual(copy.treasureLoot,g.treasureLoot);
  return copy;
}
function stand(g,p){
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true,vx:0,vy:0});
}

test('#573 · 25 exclusive rolls, their supplements, bounds, quantities and distributions',()=>{
  assert.equal(treasureRows.length,25);
  assert.equal(treasureRows.filter(r=>r.field).length,8);
  const items=new Set(treasureRows.flatMap(r=>[r.item,r.part]));
  assert.equal(items.size,50);
  assert.equal(Object.keys(treasureById).length,25);
  const n=5000;
  for(const row of treasureRows){
    const hits=new Map();
    const [main,...optional]=row.supplies;
    assert.equal(main.percent,100);
    assert.equal(optional.length,2);
    assert.equal(new Set(row.supplies.map(s=>s.item)).size,3);
    for(const s of row.supplies)assert.ok(!items.has(s.item));
    for(let seed=0;seed<n;seed++){
      const loot=treasureRoll(seed,row);
      assert.ok(loot[0].item===row.item || loot[0].item===row.part);
      assert.equal(loot[0].count,1);
      assert.equal(loot[1].item,main.item);
      assert.equal(new Set(loot.map(c=>c.item)).size,loot.length);
      for(const c of loot){
        hits.set(c.item,(hits.get(c.item)??0)+1);
        assert.equal(c.count,c.left);
        if(c===loot[0])continue;
        const s=row.supplies.find(s=>s.item===c.item);
        assert.ok(c.count>=s.min && c.count<=s.max);
      }
    }
    for(const s of [row,...optional]){
      const p=s.percent/100,expected=n*p;
      assert.ok(Math.abs(hits.get(s.item)-expected)<6*Math.sqrt(n*p*(1-p)),row.id+' '+s.item);
    }
    assert.equal(hits.get(row.part)+hits.get(row.item),n);
  }
});

for(const version of [8,9])test('#573 · v'+version+' · eight natural chests, protection, E and one payment after reload',()=>{
  let g=fresh(version);
  assert.equal(g.treasureSites.length,8);
  for(const p of g.treasureSites){
    const row=treasureById[p.id],coins=g.coins;
    stand(g,p);
    const expected=treasureRoll(spec.seed,row);
    const prior=expected.map(c=>stockCount(g,c.item));
    assert.equal(promptFor(g)?.type,'treasure',p.id);
    assert.equal(blockTarget(g,p)?.ok,false);
    tick(g,STEP,{use:true});
    assert.equal(g.treasureLoot[row.id],undefined);
    tick(g,STEP,use);
    assert.equal(g.coins,coins+row.coins,p.id);
    assert.deepEqual(g.treasureLoot[p.id],expected);
    assert.equal(g.openLoot.id,p.id);
    assert.ok(takeTreasure(g,p.id));
    assert.deepEqual(g.treasureLoot[p.id],expected.map(c=>({...c,left:0})));
    for(const [i,c] of expected.entries())assert.equal(stockCount(g,c.item),prior[i]+c.count);
    assert.equal(nearbyTreasure(g),undefined);
    assert.equal(takeTreasure(g,p.id),0);
    g=reload(g);
    stand(g,p);
    tick(g,STEP,use);
    assert.equal(g.coins,coins+row.coins);
    assert.equal(stockCount(g,expected[0].item),1);
  }
});

test('#573 · no generation from guide, distance, jumping, noclip or death',()=>{
  const g=fresh(),p=g.treasureSites[0];
  const coins=g.coins;
  assert.equal(openTreasure(g,p.id),undefined);
  stand(g,p);
  for(const field of ['grounded','grab','hp','respawn','noclip','fallen']){
    const who=['grounded','hp','grab'].includes(field)?g.h:g,old=who[field];
    who[field]=['grounded','hp'].includes(field)?0:1;
    assert.equal(nearbyTreasure(g),undefined);
    assert.equal(openTreasure(g,p.id),undefined);
    who[field]=old;
  }
  assert.equal(openTreasure(g,'black'),undefined);
  assert.equal(takeTreasure(g,p.id),0);
  assert.equal(g.coins,coins);
  assert.deepEqual(g.treasureLoot,{});
});

test('#573 · full bag, partial stack, one slot at a time and world-bound leftovers',()=>{
  let g=fresh(),p=g.treasureSites.find(p=>p.id==='valley');
  const row=treasureById.valley,expected=treasureRoll(spec.seed,row);
  const before=stockCount(g,'torch');
  addStock(g,'torch',MAX_STACK-before-2);
  addStock(g,'sand',g.pack.cells.length*MAX_STACK);
  assert.ok(g.pack.cells.every(Boolean));
  stand(g,p);
  tick(g,STEP,use);
  assert.equal(takeTreasure(g,p.id),2);
  assert.equal(stockCount(g,'torch'),MAX_STACK);
  assert.equal(g.treasureLoot.valley[1].left,expected[1].count-2);
  assert.equal(waitingTreasures(g).length,1);
  assert.equal(takeTreasure(g,p.id),0);
  const coins=g.coins;
  g=reload(g);
  assert.equal(takeTreasure(g,p.id),0);
  const original=snapshot(g);
  for(const c of expected){
    const left=g.treasureLoot.valley.find(k=>k.item===c.item).left;
    if(!left)continue;
    assert.equal(removeStock(g,'sand',MAX_STACK),MAX_STACK);
    assert.equal(takeTreasure(g,p.id),left);
    g=reload(g);
    assert.equal(g.coins,coins);
  }
  assert.equal(waitingTreasures(g).length,0);
  assert.equal(takeTreasure(g,p.id),0);
  assert.equal(stockCount(g,expected[0].item),1);
  assert.equal(original.treasureLoot.valley[0].left,1);
  assert.deepEqual(fresh().treasureLoot,{});
});

test('#573 · migrate previously opened green cave once, including a saturated wallet',()=>{
  const old=snapshot(fresh());
  delete old.treasureSites;
  old.greenPortal.claimed=true;
  old.coins=Number.MAX_SAFE_INTEGER;
  const g=createGame(old);
  assert.equal(g.treasureSites.length,8);
  assert.equal(waitingTreasures(g)[0]?.id,'green');
  assert.ok(takeTreasure(g,'green')>0);
  assert.equal(g.coins,old.coins);
  assert.equal(takeTreasure(reload(g),'green'),0);
  const damaged=snapshot(g);
  delete damaged.treasureLoot.green;
  const recovered=createGame(damaged);
  assert.equal(takeTreasure(recovered,'green'),0);
  assert.equal(recovered.coins,old.coins);
  assert.equal(stockCount(recovered,g.treasureLoot.green[0].item),1);
  stand(g,g.treasureSites[0]);
  tick(g,STEP,use);
  assert.equal(reload(g).coins,old.coins);
  const legacy=createGame();
  assert.deepEqual(legacy.treasureSites,[]);
  assert.equal(snapshot(legacy).treasureSites,undefined);
});

test('#573 · corrupt rows, forged gates, duplicate sites and invalid stack counts fail closed',()=>{
  const g=fresh(),p=g.treasureSites[0];
  stand(g,p);
  tick(g,STEP,use);
  const save=snapshot(g);
  assert.ok(readableProgress(save));
  for(const change of [
    s=>s.treasureSites.splice(1,1,s.treasureSites[0]),
    s=>s.treasureSites.splice(0,1),
    s=>s.treasureSites[0].x=-1e9,
    s=>s.treasureSites[0].y=1.5,
    s=>s.treasureLoot.valley[0].left=2,
    s=>s.treasureLoot.valley[0].left=-1,
    s=>s.treasureLoot.valley[0].count=0,
    s=>s.treasureLoot.valley[0].item='find-green',
    s=>s.treasureLoot.valley[1].count=999,
    s=>s.treasureLoot.valley.splice(1,1),
    s=>s.treasureLoot.valley.push(s.treasureLoot.valley[0]),
    s=>s.treasureLoot.green=treasureRoll(42,treasureById.green),
    s=>s.treasureLoot.extra=[],
    s=>{s.gates=[];s.treasureLoot.black=treasureRoll(42,treasureById.black);},
  ]){
    const bad=structuredClone(save);
    change(bad);
    assert.equal(readableProgress(bad),false,String(change));
  }
});

test('#573 · permanent death clears the key and inaccessible contents without corrupting the world',()=>{
  const g=createGame(undefined,'wolf',spec,presets[3]);
  const old=snapshot(g);
  delete old.treasureSites;
  old.greenPortal.claimed=true;
  const restored=createGame(old);
  assert.ok(treasureLeft(restored.treasureLoot.green));
  restored.h.hp=0;
  tick(restored,STEP);
  assert.equal(restored.fallen,true);
  assert.equal(restored.greenPortal.claimed,false);
  assert.equal(reload(restored).fallen,true);
});

// The fixture starts at each world gate with the relevant unlocks. Beyond
// that point replay ordinary controls, including puzzles, jumps and the cart.
function reachChest(g,row){
  const p=row.id==='green'?g.greenPortal:g.gates.find(p=>String(gateId(p))===row.id);
  g.lit=true;g.forestWins=10;
  if(row.id==='gold')g.greenPortal.claimed=true;
  g.miniWins=new Set(g.gates.filter(p=>p.biome).map(p=>p.biome));
  stand(g,p);
  tick(g,STEP,use);
  assert.equal(g.expedition?.portal,p);
  assert.equal(hallTreasure(g.expedition),undefined);
  assert.equal(openTreasure(g,row.id),undefined);
  reachDungeonRoom(g);
  const s=g.expedition,c=hallTreasure(s);
  assert.equal(c.id,row.id);
  assert.equal(c.ready,!p.room);
  function step(input={},n=1){
    for(let i=0;i<n;i++)tick(g,STEP,input);
    assert.ok(g.h.hp>0 && g.expedition===s);
  }
  function go(x,jump=false,water={}){
    for(let i=0;i<1000 && Math.abs(s.x-x)>2;i++){
      const leap=jump && (s.grounded || (p.room===130 && s.y<5 && water.up));
      step({right:s.x<x,left:s.x>x,jump:!!leap,...water});
    }
    assert.ok(Math.abs(s.x-x)<=2,row.id+' at '+s.x+','+s.y+' target '+x);
  }
  if(p.room===126){
    go(-120);step(use);
    assert.ok(s.riding);
    step({},380);
    assert.equal(s.cart,168);
    assert.match(portalPrompt(g),/вагонетк|Ехать к выходу/);
  }else if(isPlatformRoom(p)){
    if(p.room===130){
      go(-96,false,{down:true});go(96,false,{down:true});
      step({up:true},100);go(184,true,{up:true});step({},180);
    }else if(p.room===134){
      go(-100,true);step({},10);go(-44,true);step({},180);go(48,true);step({},180);
      step({jump:true});step({right:true},72);step({},60);go(176,true);step({},180);
    }else{
      for(const x of p.room===135?[-80,0,80,176]:[-80,-4,72,184]){go(x,true);step({},180);}
    }
    assert.match(portalPrompt(g),/Осмотреть/);
    step(use);
    assert.ok(s.roomSeen);
  }else if(p.room && p.room!==132){
    go(-60);step({jump:true});go(112);step({},120);
    assert.equal(s.y,c.y);
    assert.match(portalPrompt(g),/заперт/);
    step(use);
    assert.ok(!g.treasureLoot[row.id]);
    go(160);step(use);
    assert.ok(s.progress&8);
    if(p.room!==136)assert.ok(s.relicTaken&8);
  }
  go(c.x);step({},36);
  assert.equal(s.y,c.y);
  assert.match(portalPrompt(g),/Открыть сундук/);
}

for(const row of treasureRows.filter(r=>!r.field))test('#573 · '+row.title+' · enter, finish, open, reload and refuse repeats',()=>{
  const g=fresh();
  if(row.id==='gold')g.treasureLoot.green=treasureRoll(spec.seed,treasureById.green);
  reachChest(g,row);
  const coins=g.coins,relics=structuredClone(g.relics);
  const expected=treasureRoll(spec.seed,row),before=expected.map(c=>stockCount(g,c.item));
  tick(g,STEP,use);
  assert.equal(g.coins,coins+row.coins);
  assert.equal(g.greenPortal.claimed,['gold','green'].includes(row.id));
  assert.deepEqual(g.relics,relics);
  assert.equal(g.openLoot.id,row.id);
  assert.deepEqual(g.treasureLoot[row.id],expected);
  assert.ok(takeTreasure(g,row.id));
  assert.equal(treasureLeft(g.treasureLoot[row.id]),false);
  for(const [i,c] of expected.entries())assert.equal(stockCount(g,c.item),before[i]+c.count);
  const next=reload(g);
  assert.match(portalPrompt(next),/Сундук пуст/);
  tick(next,STEP,use);
  assert.equal(next.coins,coins+row.coins);
  assert.equal(takeTreasure(next,row.id),0);
  assert.equal(stockCount(next,expected[0].item),1);
});
