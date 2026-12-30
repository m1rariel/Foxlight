import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP } from '../game/world.js';
import { restoreFight, tickArena, attackFrame, period, warning } from '../game/boss-fight.js';
import { restoreField, fieldRules } from '../game/boss-field.js';
import { bossNames } from '../game/gates.js';

function fight(biome,x,y){
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  const portal=g.gates.find(p=>p.biome===biome);
  g.miniWins.add(biome);
  const s=g.expedition={portal,x,y,vy:0,grounded:true};
  restoreFight(s,{hp:130,phase:2,change:1,field:{x:130,y:0,age:0}},g);
  return {g,s};
}

test('#569 · high jumps, falls and moving footholds round-trip through a real portal save',()=>{
  for(const [id,x,y,ticks] of [['sky',0,-74,72],['depths',162,-116,101]]){
    const {g,s}=fight(id,x,y);
    if(id==='sky')Object.assign(g.h,{springBoots:true,jewels:{jump:12}});
    for(let i=0;i<ticks;i++)tickArena(g,s,{jump:!i,left:id==='depths',down:id==='depths'},STEP);
    assert.ok(id==='sky'?s.y< -192:s.vy>360);
    const save=snapshot(g);
    const before=structuredClone(s.boss.field);
    tickArena(g,s,{},STEP);
    const back=createGame(JSON.parse(JSON.stringify(save))).expedition;
    assert.deepEqual(back.boss.field,before);
    assert.equal(back.y,save.greenPortal.inside.y);
    assert.equal(back.vy,save.greenPortal.inside.vy);
  }
});

test('#569 · a burrow interrupts the previous attack and gives a new tell on surfacing',()=>{
  const {g,s}=fight('desert',-100,0);
  const m=s.boss;
  m.field.age=3.999;
  m.time=period(m)-.31;
  tickArena(g,s,{},STEP);
  assert.equal(m.field.burrow,1);
  assert.ok(!warning(m));
  assert.deepEqual(attackFrame(m).zones,[]);
  for(let i=0;i<202 && m.field.burrow;i++)tickArena(g,s,{right:true},STEP);
  assert.equal(m.field.burrow,0);
  assert.ok(period(m)-m.time>.78);
  assert.equal(g.h.hp,100);
});

test('#569 · the trunk and the hero must overlap vertically on raised roots',()=>{
  const wild=fieldRules('valley');
  const giant=()=>({arena:'valley',phase:2,field:{age:8,x:50,y:0,tree:1,lift:3.099,dir:1}});
  for(const [y,hit] of [[0,false],[-34,true],[-65,false]])
    assert.equal(wild.stepField(giant(),{x:112,y},{},STEP),hit);
});

test('#569 · every route moves against a stationary target and survives field validation',()=>{
  for(const id of Object.keys(bossNames)){
    const field={x:130,y:0,age:0},m={arena:id,phase:2,change:1,field,mask:3,plant:true};
    const s={x:106,y:0,grounded:true};
    let lo=Infinity,hi=-Infinity;
    for(let i=0;i<6000;i++){
      field.age+=STEP;
      fieldRules(id).stepField(m,s,{},STEP);
      if(i%71===0)assert.deepEqual(restoreField(id,JSON.parse(JSON.stringify(field))),field,id);
      if(i>3600){lo=Math.min(lo,field.x);hi=Math.max(hi,field.x);}
    }
    assert.ok(hi-lo>40,id);
  }
});
