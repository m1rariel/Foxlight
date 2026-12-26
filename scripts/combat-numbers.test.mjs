import {applyCondition} from '../game/conditions.js';
import {victoryHeal} from '../game/mimic-loot.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {showMobBar} from '../game/combat-feedback.js';

function duel(id='boar',gap=40) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.combatSeed=1;
  g.slimes=[creature(id,500+gap,208,'valley',g)];
  return g;
}

test('sword contact, critical and protected hits carry combat colors and start HP timers',()=>{
  for(const [seed,mods,color] of [[1,[],'fff7e2'],[1972,[],'ffce52'],[1972,['armored'],'acb4c1']]){
    const g=duel(),m=g.slimes[0];
    g.combatSeed=seed;
    m.modifiers=mods;
    assert.equal(showMobBar(m,g.t),false);
    for(let i=0;i<106;i++)tick(g,STEP,{charge:i<84});
    assert.ok(g.texts.some(n=>n.combat && n.col===color),JSON.stringify(g.texts));
    assert.ok(showMobBar(m,g.t));
    assert.ok(m.lastCombatAt>=m.damagedAt);
  }
});
test('contact, healing and poison create separate numbers that expire',()=>{
  const g=duel('slime',8);
  tick(g,STEP);
  assert.ok(g.texts.some(n=>n.combat && n.col==='ff665f' && n.str==='-10'));
  g.slimes=[];
  g.h.mimicNecklace=true;
  g.combatSeed=1972;
  assert.equal(victoryHeal(g),10);
  assert.ok(g.texts.some(n=>n.combat && n.col==='91ffc0' && n.str==='+10'));
  applyCondition(g.h,'poison');
  for(let i=0;i<125;i++)tick(g,STEP);
  assert.ok(g.texts.some(n=>n.combat && n.col==='cc91ff' && n.str==='-3'));
  for(let i=0;i<600;i++)tick(g,STEP);
  assert.ok(!g.texts.some(n=>n.combat));
});
