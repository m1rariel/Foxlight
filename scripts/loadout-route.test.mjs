import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP,promptFor} from '../game/world.js';
import {addStock,stockCount,spendArrow} from '../game/inventory.js';
import {take} from '../game/chest-transfer.js';
import {creature} from '../game/encounters.js';
import {equippedBow,bowTool} from '../game/bow.js';
import {editPack} from '../game/pack-controls.js';
import {makeFixture} from '../game/craft.js';
import {BEACON} from '../game/valley.js';
import {manaLimit,restoreVitals} from '../game/vitals.js';
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const run=(g,n,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};
function scene(){
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  g.used=true;g.slimes=[];
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.workbenches.push({x:280,y:208});
  return g;
}
function select(g,item,slot=g.pack.cells.findIndex(c=>c?.item===item)){
  const app={};
  editPack(g,app,'cell:'+slot);
  assert.equal(app.packSelection.item,item);
  return app;
}
function wear(g,item,slot,index){
  assert.ok(editPack(g,select(g,item,index),'wear:'+slot));
}
function craftBow(g){
  addStock(g,'plank',4);addStock(g,'fiber',2);
  assert.ok(makeFixture(g,'bow'));
}
test('100 shots across both arrow types, refusal and exact repair from pack and chest',()=>{
  let g=scene();
  craftBow(g);
  wear(g,'bow','mainHand');
  const id=g.equippedBowId;
  const shot=kind=>tick(g,STEP,{cast:{x:420,y:140,kind}});
  shot('arrow');
  assert.equal(equippedBow(g).durability??100,100);
  addStock(g,'arrow',100);addStock(g,'poisonArrow',1);
  for(let i=0;i<99;i++)shot('arrow');
  assert.equal(equippedBow(g).durability,1);
  shot('poisonArrow');
  assert.equal(stockCount(g,'poisonArrow'),0);
  assert.equal(equippedBow(g).durability,0);
  g=reload(g);
  assert.equal(g.equippedBowId,id);
  assert.equal(g.h.tool,bowTool);
  shot('arrow');
  assert.equal(stockCount(g,'arrow'),1);
  const app=select(g,'bow');
  addStock(g,'plank',1);
  assert.equal(editPack(g,app,'repairBow'),false);
  assert.equal(stockCount(g,'plank'),1);
  assert.equal(equippedBow(g).durability,0);
  const slots=Array(40).fill(null);
  slots[0]={item:'fiber',count:2};
  g.chests.push({id:1,x:248,y:208,slots});
  g.h.x=100;
  assert.equal(editPack(g,app,'repairBow'),false);
  assert.equal(slots[0].count,2);
  g.h.x=264;
  assert.ok(editPack(g,app,'repairBow'));
  assert.equal(equippedBow(g).durability,100);
  assert.equal(equippedBow(g).bowId,id);
  assert.equal(editPack(g,select(g,'bow'),'repairBow'),false);
  assert.equal(slots[0].count,1);
  assert.equal(stockCount(g,'plank'),0);
  shot('arrow');
  assert.equal(equippedBow(g).durability,99);
});
test('sword and bow in combat, second bow survives sorting and reload in the chosen hand',()=>{
  let g=scene();craftBow(g);craftBow(g);
  const idx=g.pack.cells.findLastIndex(c=>c?.item==='bow');
  wear(g,'sword','mainHand');
  wear(g,'bow','offHand',idx);
  const id=g.equippedBowId;
  editPack(g,{},'sort');
  g=reload(g);
  assert.equal(g.equippedBowId,id);
  assert.deepEqual(g.gear,{mainHand:'sword',offHand:'bow'});
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature('slime',540,208,'valley');
  Object.assign(m,{hp:80,freeze:60});
  g.slimes=[m];
  tick(g,STEP,{press:true,attack:true});run(g,80);
  assert.ok(m.hp<80);
  const hp=m.hp;
  editPack(g,{},'wear:offHand',true);
  assert.equal(g.h.tool,bowTool);
  addStock(g,'arrow',2);m.x=608;
  tick(g,STEP,{press:true,attack:true,bowAim:{x:608,y:192}});run(g,80);
  assert.equal(m.hp,hp-10);
  assert.equal(equippedBow(g).durability,99);
  assert.equal(g.pack.cells.find(c=>c?.item==='bow'&&c.bowId!==id).durability??100,100);
  editPack(g,{},'wear:mainHand',true);
  assert.equal(g.h.tool,0);
});
test('lit beacon lens research, jewelry crafting, +5 mana and +5% ground speed independently',()=>{
  let g=scene();
  addStock(g,'lens',1);addStock(g,'cloth',2);addStock(g,'cobalt',1);
  Object.assign(g.h,{x:BEACON,y:g.map.ground(BEACON)});
  assert.equal(promptFor(g).type,'beacon');
  assert.ok(!g.knownRecipes.has('R120'));
  g.lit=g.knowsSpark=true;
  assert.equal(promptFor(g).type,'studyLens');
  tick(g,STEP,{press:true,use:true});run(g,80);
  assert.ok(g.knownRecipes.has('R120'));
  assert.equal(stockCount(g,'lens'),1);
  Object.assign(g.h,{x:264,y:208});
  g.stations.push({item:'jeweler',x:248,y:208});
  assert.ok(makeFixture(g,'ribbon'));assert.ok(makeFixture(g,'beaconLens'));
  wear(g,'ribbon','accessory1');wear(g,'beaconLens','accessory3');
  restoreVitals(g.h);g=reload(g);
  assert.equal(g.h.mana,10);
  run(g,24,{right:true});const fast=g.h.vx;
  assert.ok(editPack(g,{},'wear:accessory1'));
  run(g,10,{right:true});
  assert.ok(fast>0 && Math.abs(fast/g.h.vx-1.05)<1e-8);
  assert.equal(manaLimit(g.h),10);
  assert.ok(editPack(g,{},'wear:accessory3'));
  assert.equal(g.h.mana,5);
});

import {session} from '../game/session.js';
import {reachDungeonRoom} from './dungeon-travel.mjs';
function portalScene(g,p){
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  if(p.biome)g.miniWins.add(p.biome);
  tick(g,STEP,{use:true,press:true});
  assert.equal(g.expedition.portal,p);
}
test('ribbon works across all room movement modes including an arena',()=>{
  for(const route of ['green',128,134,'sky']){
    const walk=wearRibbon=>{
      const g=scene();
      if(wearRibbon){addStock(g,'ribbon',1);wear(g,'ribbon','accessory2');}
      const p=route==='green'?g.greenPortal:g.gates.find(p=>p.room===route || p.biome===route);
      portalScene(g,p);
      if(route!=='sky')reachDungeonRoom(g);
      run(g,2);const x=g.expedition.x;
      run(g,15,{right:true});
      return g.expedition.x-x;
    };
    const normal=walk(false);
    assert.ok(normal>0 && Math.abs(walk(true)/normal-1.05)<1e-8,String(route));
  }
});
test('arena J, click, Z and V fire the equipped bow in local coordinates',()=>{
  const g=scene();
  craftBow(g);wear(g,'bow','mainHand');
  addStock(g,'arrow',4);addStock(g,'poisonArrow',1);
  portalScene(g,g.gates.find(p=>p.biome==='sky'));
  run(g,69,{right:true});tick(g,STEP,{press:true,use:true});
  // Take position during the entrance and fire on the first low pass.
  run(g,166,{right:true});run(g,4);
  assert.equal(g.expedition.boss.hp,1440);
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const p=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let time=1;
  const frame=()=>p.frame(time+=50,512,288);
  frame();p.point(386,192);
  for(const k of ['KeyJ',0,'KeyZ','KeyV']){
    if(k)p.keyDown(k);else p.pointerDown(0,386,192,false,false);
    frame();p.release(k);
    for(let i=0;i<9;i++)frame();
  }
  p.save();
  const loaded=createGame(JSON.parse(files.get(key)));
  assert.equal(equippedBow(loaded).durability,96);
  assert.equal(stockCount(loaded,'arrow'),1);
  assert.equal(stockCount(loaded,'poisonArrow'),0);
  assert.equal(loaded.expedition.boss.hp,1400);
  run(loaded,130);assert.equal(loaded.expedition.boss.hp,1390);
});

test('duplicate bow IDs in a save cannot change hands when looting, sorting or reloading',()=>{
  for(const spec of [undefined,{seed:71,size:'small',generatorVersion:9}])for(const hand of ['mainHand','offHand']){
    const g=createGame(undefined,'fox',spec);
    const bow=(durability,bowId=17)=>({item:'bow',count:1,bowId,durability});
    g.gear[hand]='bow';
    g.equippedBowId=17;
    g.pack.cells[20]=bow(81);
    g.pack.cells[21]={...bow(39),wearQuarter:2};
    g.pack.quick[9]={slot:21};
    const slots=Array(40).fill(null);
    slots[0]={...bow(0),count:3};
    slots[1]=bow(55,1);
    g.chests=[{id:1,x:264,y:208,slots}];
    addStock(g,'arrow',3);
    const data=JSON.parse(JSON.stringify(snapshot(g)));
    const before=structuredClone(data);
    let h=createGame(data);
    assert.deepEqual(data,before);
    assert.equal(h.gear[hand],'bow');
    assert.equal(equippedBow(h).durability,81);
    assert.equal(take(h,h.chests[0],0),3);
    assert.equal(equippedBow(h).durability,81);
    assert.equal(spendArrow(h,'arrow'),null);
    assert.equal(equippedBow(h).durability,80);
    wear(h,'bow',hand,h.pack.quick[9].slot);
    assert.equal(equippedBow(h).durability,39);
    assert.equal(equippedBow(h).wearQuarter,2);
    assert.ok(![1,17].includes(h.equippedBowId));
    editPack(h,{},'sort');
    h=reload(h);
    assert.equal(h.gear[hand],'bow');
    assert.equal(equippedBow(h),h.pack.cells[h.pack.quick[9].slot]);
    assert.equal(equippedBow(h).durability,39);
    assert.equal(equippedBow(h).wearQuarter,2);
    assert.equal(h.pack.cells.find(c=>c?.bowId===17).durability,80);
    assert.equal(h.pack.cells.find(c=>c?.item==='bow'&&c.durability===0).count,3);
    assert.deepEqual(h.chests[0].slots[1],bow(55,1));
  }
});
