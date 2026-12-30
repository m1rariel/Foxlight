import test from 'node:test';
import assert from 'node:assert/strict';
import { armorPoints } from '../game/armor.js';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { defend } from '../game/defense.js';
import { creature } from '../game/encounters.js';
import { gearItems } from '../game/gear.js';
import { addStock } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { loadWater } from '../game/water.js';
import { gearPanel } from '../game/gear-ui.js';
import { Screen } from '../game/art.js';
import { text, width } from '../game/type.js';

const slots=['head','body','gloves','legs','feet','cloak'];
const suit=tier=>Object.fromEntries(slots.map((slot,i)=>[slot,'gearR'+String(79+6*tier+i).padStart(3,'0')]));
const jewelry={ring2:'gearR112',amulet:'gearR117',accessory3:'gearR122'};

function equip(g,gear){
  const app={};
  for(const [slot,item] of Object.entries(gear)){
    if(!g.pack.cells.some(c=>c?.item===item))assert.equal(addStock(g,item,1),1);
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot),item);
  }
}

test('#53 · all 30 parts use their own slots and stack without a set bonus',()=>{
  const values=[[2,3,1,2,1,1],[3,5,2,3,2,1],[4,7,2,4,3,2],[5,9,3,5,3,3],[6,11,4,6,4,3]];
  for(const [tier,row] of values.entries()){
    const gear=suit(tier);
    for(const [i,slot] of slots.entries()){
      assert.deepEqual(gearItems[gear[slot]].slots,[slot]);
      assert.equal(armorPoints({gear:{[slot]:gear[slot]}}),row[i]);
    }
    assert.equal(armorPoints({gear}),row.reduce((a,b)=>a+b));
  }
  assert.equal(armorPoints({gear:{...suit(4),...jewelry,mainHand:'sword'}}),37);
  assert.equal(armorPoints({}),0);
});

test('#53 · mix, swap, reload, remove and re-equip from the same inventory',()=>{
  let g=createGame();
  const items=['gearR079','gearR092','gearR103'];
  equip(g,{head:items[0],body:items[1]});
  assert.equal(armorPoints(g),9);
  equip(g,{head:items[2]});
  assert.equal(g.gear.body,items[1]);
  assert.equal(armorPoints(g),13);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(g.gear.head,items[2]);
  assert.equal(g.gear.body,items[1]);
  assert.equal(defend(g,null,null,false,1,100),87);
  assert.ok(editPack(g,{},'wear:head'));
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(armorPoints(g),7);
  assert.equal(g.gear.body,items[1]);
  for(const item of items) assert.equal(g.pack.cells.filter(c=>c?.item===item).length,1);
  equip(g,{head:items[2]});
  assert.equal(armorPoints(g),13);
  equip(g,jewelry);
  assert.equal(defend(g,null,null,false,1,100),84);
});

test('#53 · iron reduces strikes and projectiles before a single final rounding',()=>{
  const g=createGame();
  g.gear=suit(2);
  const hit=(damage,dx=-1)=>defend(g,null,null,false,dx,damage);
  assert.equal(hit(20),16);
  Object.assign(g.h,{face:1,guarding:true,stamina:5});
  assert.equal(hit(20,1),16);
  assert.equal(hit(20),5);
  assert.equal(hit(19),4); // Rounding 14.82 to 15 before blocking would give 5.
  assert.equal(hit(20),16);
  assert.equal(g.h.stamina,0);
  g.h.stamina=2;
  assert.equal(hit(0),0);
  assert.equal(hit(1),1);
  assert.equal(g.h.stamina,0);
});

test('#53 · actual contact, strike, difficulty, block and parry',()=>{
  for(const [strike,guard,damage,loss] of [
    [false,false,100,5],[true,false,100,9],[true,false,150,14],
    [false,true,100,1],[true,true,100,0],
  ]){
    const g=createGame();
    equip(g,suit(2));
    g.rules={...g.rules,damage};
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
    const m=creature('slime',508,208,'valley');
    if(strike)m.phase=.9;
    g.slimes=[m];
    tick(g,STEP,{guard});
    assert.equal(g.h.hp,100-loss);
    assert.equal(g.h.stamina,guard?3:5);
    if(!loss)assert.ok(g.h.parryFlash>0 && m.stun>0);
  }
});

test('#53 · lava and periodic poison bypass armor',()=>{
  for(const type of ['lava','poison']){
    function loss(gear){
      const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
      equip(g,gear);
      g.used=true;
      Object.assign(g.h,{x:264,y:208,grounded:true});
      loadWater(g,{water:Array.from({length:11},(_,i)=>[224+16*i,192,type])});
      for(let i=0;i<(type==='lava'?1:120);i++)tick(g,STEP);
      return 100-g.h.hp;
    }
    const base=loss({});
    assert.ok(base>0);
    assert.equal(loss(suit(4)),base);
  }
});

test('#53 · protection and excess fit outside the equipment controls',()=>{
  const g=createGame();
  // Current legal loadouts reach 37. Exercise the future cap without changing item stats.
  g.gear={...suit(4),...jewelry,extra1:'gearR098',extra2:'gearR092'};
  assert.equal(armorPoints(g),53);
  assert.equal(defend(g,null,null,false,-1,100),55);
  const b=new Screen(), hits=[];
  gearPanel(b,g,{},(_,app,id,x,y,w,h)=>hits.push({x,y,w,h}),0,0);
  assert.equal(hits.length,16);
  const expected=new Screen();
  for(const [label,x,y,color] of [['Защита',22,1,'fff1c8'],['45%',22,10,'a4e6cc'],
    ['Избыток',155,1,'fff1c8'],['+8%',155,10,'ffcb62']]){
    const left=Math.round(x-width(label)/2), right=left+width(label);
    assert.ok(left>=0 && right<=178);
    assert.ok(hits.every(r=>right<=r.x || left>=r.x+r.w || y+8<=r.y || y>=r.y+r.h));
    text(expected,label,x,y,color,.5);
  }
  for(const [i,pixel] of expected.data.entries())if(pixel)assert.equal(b.data[i],pixel);
});

test('#53 · giant contact keeps fractional difficulty and vulnerability through armor and guard',()=>{
  for (const [damage,vulnerable,guard,loss] of [
    [50,false,false,4],[150,false,false,11],[50,true,false,5],[150,true,false,14],
    [50,true,true,1],[150,true,true,4],
  ]){
    const g=createGame();
    equip(g,{head:'gearR079'});
    g.rules={...g.rules,damage};
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
    if(vulnerable)g.h.conditions={vulnerable:{remaining:1}};
    const m=creature('slime',508,208,'valley');
    m.modifiers=['giant'];
    g.slimes=[m];
    tick(g,STEP,{guard});
    assert.equal(100-g.h.hp,loss,JSON.stringify({damage,vulnerable,guard}));
  }
});

import { restoreFight, tickArena } from '../game/boss-fight.js';
test('#53 · vulnerability is not rounded before armor on a boss strike',()=>{
  const g=createGame();
  equip(g,{body:'gearR098',head:'gearR085'});
  assert.equal(armorPoints(g),12);
  g.h.conditions={vulnerable:{remaining:1}};
  const s={portal:{biome:'valley'},x:0,y:0,vy:0,grounded:true};
  restoreFight(s,{hp:320,time:1.35,target:0},g);
  tickArena(g,s,{},STEP);
  assert.equal(g.h.hp,75);
});
