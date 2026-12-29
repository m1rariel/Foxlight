import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { creature, tickEncounters } from '../game/encounters.js';
import { gearItems, mimicItems } from '../game/gear.js';
import { editPack } from '../game/pack-controls.js';
import { addStock, removeStock, stockCount, packSection } from '../game/inventory.js';
import { healthLimit, restoreVitals } from '../game/vitals.js';
import { swordDamage, chargeTime, chargeWeapon } from '../game/sword.js';
import { enemyCoins, mimicDrop, savedTreasure, victoryHeal } from '../game/mimic-loot.js';
import { workshopIcons } from '../game/workshop-art.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function wear(g,item,slot=gearItems[item].slots[0]) {
  const app={packFilter:'equipment'};
  const index=g.pack.cells.findIndex(c=>c?.item===item);
  assert.ok(index>=0);
  editPack(g,app,'cell:'+index);
  assert.ok(editPack(g,app,'wear:'+slot));
  assert.ok(app.packHint.includes(gearItems[item].effect));
  assert.equal(g.h[item],true);
}
function victory(seed,elite=false,necklace=false) {
  const g=createGame(),m=creature('mimic',390,208,'desert',g);
  g.combatSeed=seed;
  if(necklace){addStock(g,'mimicNecklace',1);wear(g,'mimicNecklace');}
  Object.assign(m,{hp:1,awake:true,elite});
  g.slimes=[m];
  Object.assign(g.h,{x:348,y:208,grounded:true,face:1,hp:78});
  for(let i=0;i<50 && m.hp;i++)tick(g,STEP,{slash:true});
  assert.equal(m.hp,0);
  assert.equal(g.coins,0);
  assert.equal(g.coinDrops.length,1);
  return g;
}
function collect(g) {
  Object.assign(g.h,{x:390,y:208,grounded:true});
  for(let i=0;i<15;i++)tick(g,STEP);
}

for(const [item,seed,amount] of [
  ['springBoots',0,28],['fangBlade',1,23],['mimicNecklace',3,28],
  ['goldGlove',5,18],['mimicHeart',7,24],['greedRing',8,19],
])test(item+' drops once, survives reload, equips from B and comes off',()=>{
  let g=reload(victory(seed,seed%2===1));
  assert.equal(g.coinDrops[0].treasure,item);
  assert.equal(g.coinDrops[0].amount,amount);
  collect(g);
  assert.equal(g.coins,amount);
  assert.equal(g.coinDrops.length,0);
  assert.equal(stockCount(g,item),1);
  assert.equal(packSection(item),'equipment');
  assert.equal(workshopIcons[item].length,14);
  assert.ok(workshopIcons[item].every(row=>row.length===14));
  wear(g,item);
  g=reload(g);
  collect(g);
  assert.equal(g.h[item],true);
  assert.equal(stockCount(g,item),1);
  assert.equal(g.coins,amount);
  assert.ok(editPack(g,{},'wear:'+gearItems[item].slots[0]));
  assert.ok(!g.h[item]);
  assert.equal(stockCount(g,item),1);
});

test('full backpack leaves the exact prize on the ground, coins are never repeated',()=>{
  let g=victory(7,true);
  g.pack.cells=g.pack.cells.map(c=>c??{item:'stone',count:1});
  collect(g);
  assert.equal(g.coins,24);
  assert.equal(g.coinDrops[0].coin,false);
  assert.equal(stockCount(g,'mimicHeart'),0);
  g=reload(reload(g));
  assert.equal(g.coinDrops[0].treasure,'mimicHeart');
  removeStock(g,'stone',1);
  collect(g);
  g=reload(g);
  assert.equal(g.coins,24);
  assert.equal(stockCount(g,'mimicHeart'),1);
  assert.deepEqual(g.coinDrops,[]);
});

test('natural v7 ruins encounter persists defeat and an uncollected reward together',()=>{
  let g=createGame(undefined,'fox',{size:'small',seed:147,generatorVersion:7});
  g.used=true;g.encounters.initial=0;
  Object.assign(g.h,{x:4179,y:224});g.cam=3923;g.camY=80;
  for(let i=0;i<5000;i++){
    g.slimes=[];tickEncounters(g,1/60);
    if(g.slimes[0]?.id==='mimic')break;
  }
  const m=g.slimes[0];
  assert.equal(m.id,'mimic');
  assert.equal(m.ruin,g.recipeSites.cache.x);
  Object.assign(m,{hp:1,awake:true});
  Object.assign(g.h,{x:m.x-42,y:m.y,grounded:true,face:1});
  for(let i=0;i<50 && m.hp;i++)tick(g,STEP,{slash:true});
  assert.equal(m.hp,0);
  assert.equal(g.coinDrops.length,1);
  const {treasure,amount,x,y}=g.coinDrops[0];
  g=reload(g);
  assert.ok(g.encounters.ruinUntil[m.ruin]>g.clock);
  assert.ok(!g.slimes.some(actor=>actor.id==='mimic'));
  Object.assign(g.h,{x,y,grounded:true});
  tick(g,STEP);
  g=reload(g);
  assert.equal(g.coins,amount);
  assert.equal(stockCount(g,treasure),1);
  assert.deepEqual(g.coinDrops,[]);
});

test('coin fifths survive reload and removing one of the two different rings',()=>{
  let g=createGame();
  for(const item of ['greedRing','heartRing'])addStock(g,item,1);
  wear(g,'greedRing','ring2');wear(g,'heartRing','ring1');
  for(let i=0;i<4;i++)assert.equal(enemyCoins(g,1),1);
  g=reload(g);
  assert.equal(g.coinFifths,4);
  assert.equal(healthLimit(g.h),105);
  assert.ok(editPack(g,{},'wear:ring2'));
  assert.equal(enemyCoins(g,1),1);
  wear(g,'greedRing','ring2');
  assert.equal(enemyCoins(g,1),2);
  assert.equal(enemyCoins(g,10),12);
  assert.equal(enemyCoins(g,30),36);
  assert.equal(g.coins,55);
});

test('heart limit combines with soup and ring, loss of ownership clamps health',()=>{
  let g=createGame();
  for(const item of ['heartRing','mimicHeart']){addStock(g,item,1);wear(g,item);}
  assert.equal(g.h.hp,100);
  g.h.soupTime=10;
  restoreVitals(g.h);
  g=reload(g);
  assert.equal(g.h.hp,135);
  removeStock(g,'mimicHeart',1);
  assert.equal(g.h.hp,115);
  assert.equal(g.gear.accessory1,undefined);
  assert.ok(!g.h.mimicHeart);
});

test('boots change actual apex, glove changes attack clock, blade applies only after injury',()=>{
  function measure(equipped) {
    const g=createGame();
    if(equipped)for(const id of ['springBoots','goldGlove','fangBlade']){addStock(g,id,1);wear(g,id);}
    const y=g.h.y;
    let apex=y;
    for(let i=0;i<110;i++){tick(g,STEP,{jump:i===0});apex=Math.min(apex,g.h.y);}
    tick(g,STEP,{slash:true});
    const m={hp:12,maxHp:12};
    assert.equal(swordDamage(m,4,g.h),4);
    m.hp--;
    return {height:y-apex,time:g.h.action.t,damage:swordDamage(m,4,g.h)};
  }
  const plain=measure(false),boosted=measure(true);
  assert.ok(Math.abs(boosted.height/plain.height-1.15)<.01);
  assert.ok(Math.abs(boosted.time/plain.time-1.1)<1e-8);
  assert.deepEqual([plain.damage,boosted.damage],[4,5]);
});

test('necklace rolls once on victory and respects maximum HP',()=>{
  assert.equal(victory(8,false,true).h.hp,88);
  assert.equal(victory(1,false,true).h.hp,78);
  const g=createGame();
  addStock(g,'mimicNecklace',1);wear(g,'mimicNecklace');
  g.h.hp=97;
  for(let i=0;i<100 && g.h.hp<100;i++)victoryHeal(g);
  assert.equal(g.h.hp,100);
});

test('glove shortens the hold for both weapons without changing their cost',()=>{
  for(const tool of [0,6]){
    const g=createGame();
    if(tool===6)addStock(g,'bow',1);
    g.h.tool=tool;
    addStock(g,'goldGlove',1);
    wear(g,'goldGlove');
    chargeWeapon(g,true,chargeTime/1.1);
    assert.equal(g.h.charge,chargeTime);
    assert.equal(g.h.stamina,5);
    assert.equal(!!chargeWeapon(g,false,STEP),tool===6);
    if(tool===0)assert.equal(g.h.stamina,3);
  }
});

test('seeded survey gives six equal weights, both coin limits, safe saved fields',()=>{
  const g={combatSeed:42},counts=new Map(Object.keys(mimicItems).map(k=>[k,0])),amounts=new Set();
  for(let i=0;i<60000;i++){
    const {treasure,amount}=mimicDrop(g,0,0);
    counts.set(treasure,counts.get(treasure)+1);
    amounts.add(amount);
  }
  assert.equal(counts.size,6);
  for(const n of counts.values())assert.ok(n>=9500 && n<=10500);
  assert.deepEqual([...amounts].sort((a,b)=>a-b),Array.from({length:16},(_,i)=>15+i));
  assert.deepEqual(savedTreasure({treasure:'constructor',amount:31}),{});
  assert.deepEqual(savedTreasure({treasure:'mimicHeart',coin:false,amount:30}),{treasure:'mimicHeart'});
});
