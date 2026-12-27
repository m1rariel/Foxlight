import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {loadWater,wet,fluidAt,flow} from '../game/water.js';
import {maxVitals} from '../game/vitals.js';
import {addStock} from '../game/inventory.js';
import {editBlock} from '../game/terrain.js';

const setup=type=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
  g.used=true;
  Object.assign(g.h,{x:264,y:208,grounded:true});
  loadWater(g,{water:Array.from({length:11},(_,i)=>[224+16*i,192,type])});
  return g;
};
const step=(g,n,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};

test('lava reduces health and triggers normal defeat, poison refreshes without resetting damage pulses',()=>{
  const lava=setup('lava');
  step(lava,1);
  assert.ok(lava.h.hp<maxVitals.hp);
  lava.h.hp=1;
  step(lava,60);
  assert.equal(lava.h.hp,0);
  assert.ok(lava.respawn>0);
  const poison=setup('poison');
  step(poison,120);
  assert.ok(poison.h.conditions.poison);
  assert.equal(poison.h.hp,maxVitals.hp-3);
  poison.h.x=200;
  step(poison,500);
  assert.ok(!poison.h.conditions?.poison);
});

test('honey slows, heals to the cap and stops on exit',()=>{
  const g=setup('honey');
  g.h.hp=96;
  step(g,60,{right:true});
  assert.ok(g.h.vx>0 && g.h.vx<100);
  assert.ok(g.h.hp>96 && g.h.hp<=100);
  step(g,300);
  assert.equal(g.h.hp,100);
  g.h.x=160;g.h.hp=80;
  step(g,30,{right:true});
  assert.equal(g.h.vx,140);
  assert.equal(g.h.hp,80);
});

test('dew restores missing mana and never overfills',()=>{
  const g=setup('dew');
  g.h.mana=0;
  step(g,1);
  assert.equal(g.h.mana,maxVitals.mana);
  step(g,200);
  assert.equal(g.h.mana,maxVitals.mana);
});

for(const type of ['lava','poison','honey','dew']) test(type+' retains type in motion and on save without becoming water',()=>{
  const g=setup(type);
  loadWater(g,{water:[[288,176,type],[272,176,'invalid']]});
  flow(g,.1);
  assert.equal(g.water.cells.size,1);
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(fluidAt(next,288,192),type);
  assert.equal(wet(next,288,192),false);
  addStock(next,'dirt',1);
  assert.equal(editBlock(next,{x:288,y:192,material:'dirt',place:true}),null);
});
