import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { session } from '../game/session.js';
import { levelFor, MAX_XP } from '../game/professions.js';
import { reachDungeonRoom } from './dungeon-travel.mjs';

function atPortal(color,xp) {
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const portal=color==='green' ? g.greenPortal : g.gates.find(p=>p.color===color);
  if(color==='purple')g.forestWins=10;
  Object.assign(g.h,{x:portal.x,y:portal.y,grounded:true});
  g.professions.combat.xp=xp;
  return g;
}

for(const xp of [0,MAX_XP-1])test('#585 · purple route awards one practice per hit, including kills, from '+xp+' XP',()=>{
  const g=atPortal('purple',xp);
  tick(g,STEP,{press:true,use:true});
  const {enemies}=g.expedition;
  tick(g,STEP,{slash:true});
  assert.equal(g.h.action.tool,0);
  for(let i=0;i<60;i++)tick(g,STEP);
  assert.equal(g.professions.combat.xp,xp,'miss at the entrance');
  let hits=0;
  reachDungeonRoom(g,input=>{
    const before=enemies.map(m=>m.hp);
    tick(g,STEP,input);
    hits+=enemies.filter((m,i)=>m.hp<before[i]).length;
    assert.equal(g.professions.combat.xp,Math.min(xp+hits,MAX_XP));
  });
  assert.ok(hits>enemies.length);
  assert.ok(enemies.every(m=>!m.hp));
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(loaded.professions.combat.xp,Math.min(xp+hits,MAX_XP));
  if(xp)assert.equal(levelFor(loaded.professions.combat.xp),10);
});

function parrySlime(xp) {
  const saved=JSON.stringify(snapshot(atPortal('green',xp)));
  const data=new Map([['foxlight.world.v2',saved]]);
  let g,frames=0;
  const play=session({
    storage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),probe(){}},
    sound:{play(){},enable(){}},draw:state=>{g=state;return {};},
  });
  function step(n=1) {
    for(let i=0;i<n;i++)play.frame(frames++*STEP*1000,512,288);
  }
  function wait(done) {
    while(!done()) {
      assert.ok(frames<600,'slime did not reach the parry window');
      step();
    }
  }
  function tap(key) {
    play.keyDown(key);
    step();
    play.release(key);
  }
  step();
  tap('KeyE');
  const s=g.expedition,m=s.enemies[0];
  assert.equal(m.id,'slime');
  play.keyDown('KeyD');
  wait(()=>s.x>=m.x-25);
  play.release('KeyD');
  wait(()=>m.attack?.age>.57);
  play.keyDown('ShiftLeft');
  wait(()=>g.h.parryFlash>0);
  return {g,m,play,step,tap};
}

test('#587 · session F consumes one parry and doubles the starter sword hit',()=>{
  const {g,m,play,step,tap}=parrySlime(40);
  play.release('ShiftLeft');
  step();
  tap('KeyF');
  assert.equal(g.h.action?.counter,true);
  assert.equal(g.h.counterUntil,undefined);
  step(55);
  assert.equal(m.maxHp-m.hp,20);
  assert.equal(g.professions.combat.xp,41);
  tap('KeyF');
  assert.ok(!g.h.action,'no second counter from the same parry');
});

for(const [xp,delay,allowed] of [[39,1,false],[40,119,true],[40,120,false]])
  test('#587 · F with Shift held after '+delay+' ticks at '+xp+' XP',()=>{
    const {g,m,step,tap}=parrySlime(xp);
    step(delay);
    tap('KeyF');
    assert.equal(!!g.h.action?.counter,allowed);
    if(allowed)assert.ok(!g.h.guarding && g.h.guardHeld);
    step(30);
    assert.equal(m.maxHp-m.hp,allowed?20:0);
    assert.ok(g.h.parryTime<0);
  });
