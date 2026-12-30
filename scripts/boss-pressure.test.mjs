import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP} from '../game/world.js';
import {bossNames} from '../game/gates.js';
import {arenaFloor,restoreFight,tickArena,bossPosition,bossX,period,danger} from '../game/boss-fight.js';
import {tickEffects} from '../game/consumables.js';
import {prepare,counter,miniCounter} from './arena-tactics.mjs';
import {armorPoints} from '../game/armor.js';

const tiers={valley:0,jungle:0,mushroom:1,desert:1,frost:2,crystal:3,depths:4,sky:4};
function battle(biome,tier,buffs) {
  const g=createGame();
  if(tier!=null)prepare(g,tier,buffs);
  const s=g.expedition={portal:{biome},x:106,y:arenaFloor(biome,106,1),grounded:true,vy:0};
  g.h.face=1;
  restoreFight(s,{hp:1},g);
  restoreFight(s,{hp:s.boss.maxHp,target:s.x},g);
  return {g,s};
}
test('#556/#558 · first sword hit and floating number use the same HP on every arena',()=>{
  for(const biome of Object.keys(bossNames)) {
    for(const [tier,damage] of [[null,10],[0,14],[1,19],[2,25],[3,32],[4,40]]) {
      const {g,s}=battle(biome,tier,false);
      g.combatSeed=1;
      const hp=s.boss.hp;
      for(let i=0;i<30 && s.boss.hp===hp;i++)tickArena(g,s,{slash:true},STEP);
      const label=biome+' / '+(g.gear.mainHand??'starter');
      assert.equal(g.h.action.index,1,label);
      assert.equal(g.h.action.critical,false,label);
      assert.equal(hp-s.boss.hp,damage,label);
      assert.deepEqual(s.combatTexts.map(n=>n.str),['-'+damage],label);
    }
  }
});

for(const biome of Object.keys(bossNames)) {
  test('#556 '+biome+' · damage race, armor, food and potion, active defense',()=>{
    const trials=[];
    for(const [tier,buffs,evade] of [[null,false,false],[tiers[biome],false,false],[tiers[biome],true,false],[tiers[biome],true,true]]){
      const {g,s}=battle(biome,tier,buffs);
      const m=s.boss;
      let firstLoss=0,steps=0;
      for(;steps<12000 && g.h.hp && s.boss;steps++){
        g.t+=STEP;
        tickEffects(g.h,STEP);
        tickArena(g,s,evade?counter(g):{slash:true},STEP);
        if(!firstLoss)firstLoss=100-g.h.hp;
      }
      trials.push({loss:firstLoss,dealt:m.maxHp-m.hp,armor:armorPoints(g),won:!s.boss,steps});
    }
    const [starter,metal,buffed,active]=trials;
    assert.ok(!starter.won && starter.steps<12000);
    assert.ok(metal.loss<starter.loss && metal.dealt>starter.dealt,JSON.stringify(trials));
    assert.equal(buffed.armor,metal.armor+3);
    assert.ok(buffed.loss<metal.loss);
    assert.ok(active.won && active.steps*STEP<60,JSON.stringify(trials));
  });
  test('#556 '+biome+' · moving body, reload, legacy health and exact contact',()=>{
    const {g,s}=battle(biome);
    restoreFight(s,{hp:12,maxHp:18,time:2.4,target:106},g);
    const m=s.boss;
    assert.equal(m.hp,Math.ceil(m.maxHp*2/3));
    assert.equal(m.time,0);
    for(const phase of [1,2]) {
      Object.assign(m,{phase,target:0,time:period({...m,phase})-.3});
      assert.ok(danger(m));
      const x=bossPosition(m);
      assert.ok(x<=bossX-36 && x>=78);
      restoreFight(s,{...m},g);
      assert.equal(bossPosition(s.boss),x);
      Object.assign(s,{x:x-45,y:arenaFloor(biome,x-45,phase)});
      g.h.action={t:.18,face:1,tool:0,power:1};
      tickArena(g,s,{},STEP);
      assert.equal(s.boss.hp,m.hp-10);
    }
  });
}

test('#556 · narrow spore arena keeps the route in bounds and requires defense',()=>{
  const miniBoss={biome:'mushroom',arena:{left:0,right:64},x:32,y:0,phase:'idle'};
  const g={miniBoss,h:{x:65,y:0,grounded:true}};
  assert.deepEqual(miniCounter(g),{left:true,right:false});
  g.h.x=62;
  assert.equal(miniCounter(g).right,false);
  miniBoss.phase='warning';miniBoss.time=.6;
  assert.equal(miniCounter(g).guard,true);
  miniBoss.phase='attack';
  assert.equal(miniCounter(g).guard,true);
  miniBoss.hit=true;
  assert.equal(miniCounter(g).slash,true);
});

test('#562 · crossing behind the sky boss also works from its exact centre',()=>{
  for(const pattern of [1,3,6]) {
    const {g,s}=battle('sky');
    const m=s.boss;
    s.x=bossX;
    Object.assign(m,{phase:2,pattern,target:bossX});
    m.time=period(m)-.8;
    for(let i=0;i<96;i++)tickArena(g,s,counter(g),STEP);
    assert.ok(s.x>bossX);
    assert.equal(g.h.hp,100);
  }
});
