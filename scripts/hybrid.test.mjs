import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { addStock, stockCount } from '../game/inventory.js';

function scene(){
  const g=createGame(undefined,'fox');
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:1000,y:208,grounded:true,face:1});
  g.knowsSpark=true;g.slimes=[];
  return g;
}
function incoming(g){
  const m=creature('slime',g.h.x+8,208,'valley');
  m.phase=.9;g.slimes=[m];return m;
}
const arm={guard:true,parrySpark:true};
test('one fox combines sword and magic, archery and summoning, stealth and a barrier',()=>{
  const g=scene(),h=g.h;
  tick(g,STEP,arm);
  assert.equal(h.mana,5);
  const first=incoming(g);
  tick(g,STEP,{guard:true});
  assert.equal(h.hp,100);assert.equal(h.stamina,3);assert.ok(first.stun>0);
  assert.equal(g.sparks.length,1);assert.equal(h.mana,4);
  const hp=first.hp;
  for(let i=0;i<100;i++)tick(g,STEP);
  assert.ok(first.hp<hp);
  g.knowsSummon=g.knowsBarrier=true;
  addStock(g,'bow',1);addStock(g,'arrow',1);
  const target=creature('boar',1100,208,'valley');
  target.freeze=4;g.slimes=[target];
  tick(g,STEP,{cast:{kind:'summon'}});
  tick(g,STEP,{cast:{kind:'arrow',x:1100,y:192}});
  assert.ok(g.spirit);assert.equal(stockCount(g,'arrow'),0);
  assert.ok(g.sparks.some(s=>s.kind==='arrow'));
  for(let i=0;i<120;i++)tick(g,STEP);
  assert.ok(target.hp<target.maxHp);
  const rear=creature('boar',h.x+40,208,'valley');
  rear.dir=1;rear.hp=1;g.slimes=[rear];
  const before=g.wisps;
  tick(g,STEP,{sneak:true,cast:{kind:'barrier'}});
  assert.ok(h.barrier>0 && h.sneaking);
  for(let i=0;i<100 && rear.hp;i++)tick(g,STEP,{sneak:true,slash:true});
  assert.equal(rear.hp,0);assert.equal(g.wisps,before+1);
  assert.ok(g.texts.some(t=>t.col==='ffce52'));
  for(let i=0;i<100;i++)tick(g,STEP);
  tick(g,STEP,{dash:true});
  assert.equal(h.species,'fox');assert.equal(g.decoys.length,1);
});

test('Spark needs a learned spell, mana and a newly armed successful parry',()=>{
  for(const reason of ['ordinary','unknown','empty','late','released','contact']){
    const g=scene();
    if(reason==='unknown')g.knowsSpark=false;
    if(reason==='empty')g.h.mana=0;
    const mana=g.h.mana;
    tick(g,STEP,reason==='ordinary'?{guard:true}:arm);
    if(reason==='late')for(let i=0;i<23;i++)tick(g,STEP,{guard:true});
    if(reason==='released')tick(g,STEP);
    const m=incoming(g);
    if(reason==='contact')m.phase=0;
    tick(g,STEP,{guard:true});
    assert.equal(g.sparks.length,0,reason);
    assert.equal(g.h.mana,mana,reason);
    assert.equal(g.h.hp===100,!['late','contact'].includes(reason),reason);
  }
});
