import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP } from '../game/world.js';
import { clockAtMinute } from '../game/calendar.js';
import { BEACON, ground } from '../game/valley.js';
import { confirmRareCall, rareCallOptions, selectRareCall } from '../game/rare-event-call.js';
import { dailyRareEvent, rareDayOccupied, rareEventAt, rareManaTime } from '../game/rare-event.js';

const spec={size:'small',seed:42,generatorVersion:9};
const at=(day,hour)=>clockAtMinute(day*1440+hour*60);
const reloaded=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function ready(clock=at(1,15)) {
  const g=createGame(undefined,'cat',spec);
  Object.assign(g.h,{x:BEACON,y:ground(BEACON)});
  Object.assign(g,{clock,lit:true,knowsSpark:true,coins:60});
  g.professions.magic.xp=90;
  return g;
}

test('selection at dawn and dusk follows the exact allowed intervals',()=>{
  const day=['eclipse','magicFog'],night=['shower','aurora','bloodMoon'];
  for(const [clock,ids] of [[at(1,6)-STEP,night],[at(1,6),day],[at(1,20)-STEP,day],
                           [at(1,20),night],[at(2,0),night],[at(2,6),day]]) {
    assert.deepEqual(rareCallOptions(clock),ids);
  }
});

test('confirmation revalidates world, hero, funds, date, phase and current occupation',()=>{
  const trials=[
    ['different date within the same night',at(1,22),'shower',g=>{g.clock=at(2,2);}],
    ['dusk',at(1,19),'eclipse',g=>{g.clock=at(1,20);}],
    ['dawn',at(1,4),'aurora',g=>{g.clock=at(1,6);}],
    ['clock rolled back',at(1,15),'eclipse',g=>{g.clock-=1;}],
    ['a natural start',at(2,5),'shower',g=>{g.clock=at(2,6);}],
    ['outside beacon',at(1,15),'eclipse',g=>{g.h.x=BEACON+40;}],
    ['expedition',at(1,15),'eclipse',g=>{g.expedition={};}],
    ['unlit beacon',at(1,15),'eclipse',g=>{g.lit=false;}],
    ['missing Spark',at(1,15),'eclipse',g=>{g.knowsSpark=false;}],
    ['lower skill',at(1,15),'eclipse',g=>{g.professions.magic.xp=89;}],
    ['insufficient balance',at(1,15),'eclipse',g=>{g.coins=19;}],
  ];
  for(const [label,clock,id,mutate] of trials) {
    const g=ready(clock), choice=selectRareCall(g,id);
    assert.ok(choice,label);
    mutate(g);
    const coins=g.coins;
    assert.ok(confirmRareCall(g,choice),label);
    assert.equal(g.coins,coins,label);
    assert.equal(g.rareCall,undefined,label);
  }
  const g=ready();
  const first=selectRareCall(g,'eclipse'), second=selectRareCall(g,'magicFog');
  assert.equal(confirmRareCall(g,first),'');
  assert.ok(confirmRareCall(g,second));
  assert.equal(g.coins,40);
  assert.equal(rareEventAt(g).id,'eclipse');
});

test('an overnight call ends at a new date’s scheduled dawn event without overwriting it',()=>{
  const g=ready(at(1,23));
  assert.equal(confirmRareCall(g,selectRareCall(g,'aurora')),'');
  g.clock=at(2,6);
  const copy=reloaded(g);
  assert.equal(rareEventAt(copy).id,dailyRareEvent(42,2).id);
  assert.equal(rareDayOccupied(copy),true);
  assert.ok(Math.abs(rareManaTime(copy,STEP)-2*STEP)<1e-9);
  assert.equal(copy.coins,40);
});

test('call restoration validates phase, timestamps and ID and drops expired history',()=>{
  const g=ready(at(1,12));
  assert.equal(confirmRareCall(g,selectRareCall(g,'eclipse')),'');
  const saved=snapshot(g),call=saved.rareCall;
  for(const damaged of [{id:'__proto__'},{day:2},{begins:Infinity},{begins:call.begins+STEP},
                         {ends:call.ends+1},{id:'aurora'}]) {
    assert.equal(createGame({...saved,rareCall:{...call,...damaged}}).rareCall,undefined);
  }
  const expired=createGame({...saved,clock:at(1,22)});
  assert.equal(rareEventAt(expired),null);
  assert.equal(rareDayOccupied(expired),true);
  assert.deepEqual(snapshot(expired).rareCall,call);
  const next=createGame({...saved,clock:at(2,0)});
  assert.equal(rareDayOccupied(next),false);
  assert.equal(snapshot(next).rareCall,undefined);
});
