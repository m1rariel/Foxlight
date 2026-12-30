import test from 'node:test';
import assert from 'node:assert/strict';
import { creature } from '../game/encounters.js';
import { characters } from '../game/characters.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { session } from '../game/session.js';
import { BEACON, ground } from '../game/valley.js';
import { healthLimit, manaLimit } from '../game/vitals.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const generated={generatorVersion:9,size:'small',seed:42};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function useItem(g,item,action){
  const app={};
  const slot=g.pack.cells.findIndex(c=>c?.item===item);
  assert.ok(slot>=0);
  editPack(g,app,'cell:'+slot);
  assert.equal(app.packSelection?.item,item);
  assert.ok(editPack(g,app,action));
}

// Exercise the same two storage keys and key events as the macOS session.
function resume(data){
  const key=data.version===1?'foxlight.valley.v1':'foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(data)],['foxlight.active',key]]);
  const play=session({
    storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}},
  });
  let now=0;
  const frame=()=>play.frame(now+=1000/30);
  frame();
  play.point(376,90);
  assert.equal(play.status().mode,'play');
  return (code,frames)=>{
    play.keyDown(code);
    for(let i=0;i<frames;i++)frame();
    play.release(code);
    play.save();
    return JSON.parse(files.get(key));
  };
}
for(const {id} of characters)for(const spec of [undefined,generated]){
  const label=id+' / '+(spec?'v9':'valley');
  test(label+' migrates hearts once and preserves paid healing, equipped limits and soup expiry',()=>{
    const old=snapshot(createGame(undefined,id,spec));
    delete old.hpUnit;
    Object.assign(old,{hp:3,coins:19,mana:2,stamina:3});
    let g=createGame(old);
    assert.equal(g.h.hp,60);
    for(const item of ['heartRing','beaconLens','soup','healingPotion'])
      addStock(g,item,item==='healingPotion'?3:1);
    useItem(g,'heartRing','wear:ring2');
    useItem(g,'beaconLens','wear:accessory1');
    useItem(g,'soup','consume');
    g=reload(g);
    assert.deepEqual([healthLimit(g.h),manaLimit(g.h),g.h.hp,g.h.mana,g.h.stamina],[115,10,60,2,3]);
    assert.equal(stockCount(g,'soup'),0);
    for(const hp of [80,100,115]){
      useItem(g,'healingPotion','consume');
      g=reload(g);
      assert.equal(g.h.hp,hp);
      assert.equal(g.h.species,id);
      assert.equal(g.coins,19);
    }
    assert.equal(stockCount(g,'healingPotion'),0);
    // Start the simulation one tick before expiry, including a save boundary.
    g.h.soupTime=STEP;
    g=reload(g);
    tick(g,STEP);
    g=reload(g);
    assert.deepEqual([g.h.hp,healthLimit(g.h),g.h.soupTime],[105,105,undefined]);
    assert.ok(editPack(g,{},'wear:ring2'));
    assert.equal(g.h.hp,100);
    useItem(g,'heartRing','wear:ring1');
    g=reload(g);
    assert.deepEqual([g.h.hp,healthLimit(g.h),g.h.mana,g.h.stamina],[100,105,2,3]);
  });

  test(label+' legacy lit beacon teaches K once, without spending a spark or resetting HP',()=>{
    const old=snapshot(createGame(undefined,id,spec));
    delete old.hpUnit;
    delete old.knowsSpark;
    Object.assign(old,{x:BEACON,y:ground(BEACON),hp:2,coins:19,lit:true,bag:[1,1,1,2]});
    const press=resume(old);
    const before=press('KeyK',2);
    assert.deepEqual([before.species,before.hp,before.hpUnit,before.mana,before.knowsSpark],[id,40,'hp',5,false]);
    const learned=press('KeyE',18);
    assert.equal(learned.knowsSpark,true);
    assert.deepEqual(learned.bag,old.bag);
    const again=resume(learned)('KeyE',18);
    assert.equal(again.knowsSpark,true);
    assert.deepEqual(again.bag,old.bag);
    assert.equal(again.mana,5);
    const after=resume(again)('KeyK',8);
    assert.deepEqual([after.species,after.coins,after.hp,after.mana,after.knowsSpark],[id,19,40,4,true]);
    assert.deepEqual(after.bag,old.bag);
    const restored=reload(createGame(after));
    assert.equal(stockCount(restored,'spark'),2);
    assert.equal(restored.professions.magic.xp,1);
  });
}

for(const {id} of characters)test(id+' lethal hit: reload and live return agree on equipment and temporary HP',()=>{
  const g=createGame(undefined,id,generated);
  for(const [item,action] of [['heartRing','wear:ring1'],['trailRing','wear:ring2'],
      ['beaconLens','wear:accessory1'],['soup','consume']]){
    addStock(g,item,1);
    useItem(g,item,action);
  }
  g.used=true;
  if(id==='cat')g.lives=0;
  Object.assign(g.h,{hp:1,mana:1,stamina:1,conditions:{poison:{remaining:2,next:STEP}}});
  tick(g,STEP);
  assert.ok(g.respawn>0);
  const mid=reload(g);
  for(let i=0;i<200 && g.respawn>0;i++)tick(g,STEP);
  for(const world of [mid,g,reload(g)]){
    const h=world.h;
    assert.equal(h.species,id);
    assert.deepEqual([h.hp,h.mana,h.stamina,h.soupTime],[105,10,10,undefined]);
    assert.equal(stockCount(world,'soup'),0);
    if(id==='cat')assert.equal(world.lives,0);
  }
});

test('survival perks with both bonuses persist once across repeated loads',()=>{
  for(const id of ['cat','fox']){
    let g=createGame(undefined,id);
    addStock(g,'heartRing',1);
    addStock(g,'soup',1);
    useItem(g,'heartRing','wear:ring1');
    useItem(g,'soup','consume');
    if(id==='fox')g.wisps=5;
    Object.assign(g.h,{hp:1,conditions:{poison:{remaining:2,next:STEP}}});
    tick(g,STEP);
    for(let i=0;i<3;i++){
      g=reload(g);
      assert.equal(healthLimit(g.h),115);
      assert.equal(g.h.hp,id==='fox'?58:1);
      assert.equal(id==='fox'?g.wisps:g.lives,id==='fox'?0:8);
    }
  }
});

for(const {id} of characters)test(id+' sword chain and charged release land on a live boar and preserve spent reserves',()=>{
  for(const charged of [false,true]){
    const g=createGame(undefined,id);
    Object.assign(g.h,{x:500,y:g.map.ground(500),face:1,grounded:true});
    const boar=creature('boar',540,g.map.ground(540),'valley',g);
    g.slimes=[boar];
    g.combatSeed=1;
    const hits=[];
    for(let frame=0;frame<190;frame++){
      const before=boar.hp;
      tick(g,STEP,charged?{charge:frame<84}:{slash:true});
      if(frame<84 && charged)assert.equal(g.h.stamina,5);
      if(boar.hp<before) hits.push([g.h.action.index,before-boar.hp]);
    }
    assert.deepEqual(hits,charged?[[0,22]]:[[1,10],[2,11],[3,15]]);
    assert.ok(g.h.hp>0 && g.h.hp<100);
    assert.equal(g.h.stamina,charged?3:5);
    const next=reload(g);
    assert.deepEqual([next.h.species,next.h.hp,next.h.mana,next.h.stamina,next.combatSeed],
      [id,g.h.hp,5,g.h.stamina,g.combatSeed]);
  }
});
