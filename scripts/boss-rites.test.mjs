import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP } from '../game/world.js';
import { attackFrame, arenaPrompt, arenaFloor, period, restoreFight, tickArena, warningLength } from '../game/boss-fight.js';

function setup(biome,pattern,x=106) {
  const g=createGame(),s=g.expedition={portal:{biome},x,y:arenaFloor(biome,x,2),vy:0,grounded:true};
  restoreFight(s,{hp:130,phase:2,pattern,target:x,change:1,mask:3},g);
  s.boss.time=period(s.boss)-warningLength;
  return {g,s};
}
function damage(id,pattern,control,x){
  const {g,s}=setup(id,pattern,x);
  const hp=g.h.hp;
  for(let i=0;i<96;i++)tickArena(g,s,control(i),STEP);
  assert.equal(s.boss.time,0);
  return hp-g.h.hp;
}
const still=()=>({});
const jump=i=>({jump:i===22});
const walk=(dir,steps)=>i=>({[dir]:i<steps});

test('#566 · each arena teaches a signature in the first three attacks',()=>{
  const opening=new Set(),all=new Set();
  for(const id of ['valley','mushroom','sky','depths','desert','jungle','crystal','frost']){
    const {g,s}=setup(id,0);
    const m=s.boss;
    m.phase=1;
    for(let i=0;i<3;i++){
      const frame=attackFrame(m);
      if(frame.signature)opening.add(frame.signature);
      m.time=period(m)-STEP;
      tickArena(g,s,{},STEP);
    }
    m.phase=2;
    for(let pattern=0;pattern<8;pattern++){
      Object.assign(m,{pattern,time:period(m)-warningLength});
      const frame=attackFrame(m);
      if(!frame.signature)continue;
      assert.equal(arenaPrompt(g,s),frame.hint);
      assert.ok(frame.hint && frame.zones.length);
      all.add(frame.signature);
    }
  }
  assert.equal(opening.size,8);
  assert.equal(all.size,28);
});

test('#566 · roots hear footfalls and the canopy catches a jump',()=>{
  assert.equal(damage('valley',3,still),0);
  assert.ok(damage('valley',3,walk('right',78))>0);
  assert.ok(damage('valley',3,jump)>0);
  assert.equal(damage('valley',4,still),0);
  assert.ok(damage('valley',4,jump)>0);
  assert.ok(damage('valley',5,walk('left',24))>0);
  assert.equal(damage('valley',5,still),0);
  assert.equal(damage('valley',7,walk('right',35)),0);
  assert.ok(damage('valley',7,jump)>0);
});

test('#566 · facing, surviving copies and sword discipline change the mushroom fight',()=>{
  assert.ok(damage('mushroom',5,jump)>0);
  assert.equal(damage('mushroom',5,walk('left',1)),0);
  assert.ok(damage('mushroom',7,()=>({slash:true}))>0);
  assert.equal(damage('mushroom',7,still),0);
  assert.ok(damage('mushroom',4,still)>0);
  assert.equal(damage('mushroom',4,walk('right',27)),0);
  const {g,s}=setup('mushroom',6);
  assert.equal(attackFrame(s.boss).zones.length,3);
  tickArena(g,s,{left:true,slash:true},STEP);
  for(let i=1;i<25;i++)tickArena(g,s,{},STEP);
  assert.equal(attackFrame(s.boss).zones.length,2);
  assert.equal(s.boss.hp,130);
});

test('#566 · striking the furnace during the tell interrupts it even across reload',()=>{
  assert.ok(damage('depths',3,jump)>0);
  const {g,s}=setup('depths',3);
  for(let i=0;i<30;i++)tickArena(g,s,{slash:true},STEP);
  assert.ok(s.boss.interrupted);
  restoreFight(s,JSON.parse(JSON.stringify(s.boss)),g);
  assert.match(arenaPrompt(g,s),/сорван/);
  assert.deepEqual(attackFrame(s.boss).zones,[]);
  for(let i=30;i<96;i++)tickArena(g,s,{},STEP);
  assert.equal(g.h.hp,100);
  assert.ok(!s.boss.interrupted);
  assert.equal(damage('depths',5,()=>({guard:true})),0);
  assert.ok(damage('depths',5,()=>({guard:true,left:true}))>0);
  assert.ok(damage('depths',4,still,88)>0);
  assert.equal(damage('depths',4,walk('right',35),88),0);
  assert.equal(damage('depths',7,walk('right',53)),0);
  assert.ok(damage('depths',7,jump)>0);
});

test('#566 · eclipse alternates a high ceiling, moving shade, wind and a rising sun',()=>{
  assert.equal(damage('sky',4,still),0);
  assert.ok(damage('sky',4,jump)>0);
  assert.equal(damage('sky',5,walk('right',27)),0);
  assert.ok(damage('sky',5,still)>0);
  assert.ok(damage('sky',7,still)>0);
  assert.equal(damage('sky',7,jump),0);
  const {g,s}=setup('sky',3);
  for(let i=0;i<30;i++)tickArena(g,s,{},STEP);
  assert.ok(s.x<105);
  assert.equal(damage('sky',3,walk('right',46)),0);
});

test('#566 · silence punishes a released arrow, not an empty bow or a shot before impact',()=>{
  for(const [count,step,hit] of [[1,63,true],[0,63,false],[1,55,false]]){
    const {g,s}=setup('mushroom',7);
    addStock(g,'bow',1);
    if(count)addStock(g,'arrow',count);
    for(const [item,slot] of [['sword','mainHand'],['bow','offHand']]){
      const app={};
      editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
      assert.ok(editPack(g,app,'wear:'+slot));
    }
    const hp=g.h.hp;
    for(let i=0;i<96;i++)tickArena(g,s,i===step?{attack:true,press:true}:{},STEP);
    assert.equal(stockCount(g,'arrow'),0);
    assert.equal(g.h.hp<hp,hit);
  }
});
