import test from 'node:test';
import assert from 'node:assert/strict';
import { remainingSeconds } from '../game/countdown.js';
import { createGame, tick, STEP } from '../game/world.js';
import { effectLabels, startEffect, tickEffects } from '../game/consumables.js';
import { Screen } from '../game/art.js';
import { hud } from '../game/ui.js';

test('#529 · labels keep the last second and change exactly at whole seconds',()=>{
  assert.equal(remainingSeconds(0),0);
  assert.equal(remainingSeconds(Number.MIN_VALUE),1);
  for(const duration of [4,12,30,60,180]){
    let left=duration;
    for(let i=0;i<duration*120;i++,left-=STEP)
      assert.equal(remainingSeconds(left),duration-Math.floor(i/120));
  }
});

test('#529 · Shadow, pack and food show whole seconds despite fractional simulation steps',()=>{
  for(const species of ['cat','wolf']){
    const g=createGame(undefined,species);
    g.slimes=[];
    tick(g,STEP,{ability:true});
    const render=()=>{
      const b=new Screen();
      hud(b,g,0,{mode:'play',px:-1,py:-1});
      return b.data;
    };
    for(let i=1;i<=480;i++){
      tick(g,STEP,{});
      if(i%120)continue;
      const timer=species==='cat'?g.h:g.wolves;
      const key=species==='cat'?i===480?'shadowCooldown':'shadow':'remaining';
      const original=timer[key];
      assert.ok(original>0 && Math.abs(original-Math.round(original))<1e-8);
      const actual=render();
      assert.equal(timer[key],original);
      timer[key]=Math.round(original);
      assert.deepEqual(actual,render());
      timer[key]=original;
    }
  }
  const h={};
  startEffect(h,'soup');
  for(let i=1;i<=180*120;i++){
    tickEffects(h,STEP);
    if(i%120===0 && i<180*120)assert.ok(effectLabels(h)[0].endsWith('· '+(180-i/120)+' с'));
  }
  assert.deepEqual(effectLabels(h),[]);
});
