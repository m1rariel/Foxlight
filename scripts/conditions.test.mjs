import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCondition, tickConditions, movementRate, attackRate, copyConditions } from '../game/conditions.js';
import { createGame, tick, STEP, snapshot } from '../game/world.js';


const hero = () => ({hp:100});
const advance = (g, frames, input) => {
  for (let i=0; i<frames; i++) tick(g, STEP, input);
};

for (const [id, seconds, total] of [
  ['poison',4,12], ['burn',3,18], ['bleed',3,12], ['slow',2,0], ['blind',1.5,0], ['vulnerable',3,0],
]) test(id+' refreshes without stacking and expires after its last pulse', () => {
  for (const hz of [60,120]) {
    const h=hero();
    applyCondition(h,id);
    tickConditions(h,.25);
    applyCondition(h,id);
    let damage=0;
    for (let frame=1; frame<=seconds*hz; frame++) {
      damage+=tickConditions(h,1/hz);
      assert.equal(!!h.conditions,frame<seconds*hz);
      if (total && frame===hz/4) assert.equal(damage,id==='burn'?3:0);
      if (total && frame===3*hz/4) assert.equal(damage,id==='burn'?6:id==='bleed'?4:3);
    }
    assert.equal(damage,total);
    assert.equal(tickConditions(h,1),0);
  }
});

test('Vulnerability affects each pulse through its deadline, independent of insertion order',()=>{
  for (const order of [['vulnerable','poison','burn','bleed'],['burn','bleed','poison','vulnerable']]) {
    const h=hero();
    for (const id of order) applyCondition(h,id);
    assert.equal(tickConditions(h,4.1),3*4+6*4+3*5+3);
    assert.equal(h.conditions,null);
  }
});

test('Frost caps at three, refreshes at cap and recedes one step per three seconds',()=>{
  const h=hero();
  for (const level of [1,2,3,3]) {
    applyCondition(h,'frost');
    assert.equal(h.conditions.frost.level,level);
    assert.equal(movementRate(h),1-level*.1);
    assert.equal(attackRate(h),level === 3 ? .7 : 1);
    tickConditions(h,2.99);
  }
  tickConditions(h,.01);
  assert.equal(h.conditions.frost.level,2);
  assert.equal(attackRate(h),1);
  tickConditions(h,3);
  assert.equal(h.conditions.frost.level,1);
  tickConditions(h,3);
  assert.equal(h.conditions,null);
});

test('Movement and sword input use the strongest slow and only frost III slows swings',()=>{
  const baseline = createGame();
  advance(baseline,30,{right:true});
  const runSpeed = baseline.h.vx;
  assert.ok(runSpeed > 0);
  for (const [levels,slow,rate] of [[0,true,.7],[1,false,.9],[2,false,.8],[3,true,.7]]) {
    const g=createGame();
    for(let i=0;i<levels;i++) applyCondition(g.h,'frost');
    if(slow) applyCondition(g.h,'slow');
    advance(g,30,{right:true});
    assert.equal(g.h.vx,runSpeed*rate);
    advance(g,12,{slash:true});
    assert.ok(Math.abs(g.h.action.t-(levels === 3 ? .07 : .1))<1e-8);
  }
});

test('Save keeps independent timers and pulse phases, invalid entries are ignored',()=>{
  const g=createGame();
  for(const id of ['burn','poison','bleed','frost','frost','blind','slow','vulnerable']) applyCondition(g.h,id);
  advance(g,59);
  const save=snapshot(g);
  const loaded=createGame(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(loaded.h.conditions,g.h.conditions);
  advance(g,1);
  assert.equal(g.h.hp,96);
  assert.equal(g.texts.at(-1).col,'cc91ff');
  assert.deepEqual(save.conditions,loaded.h.conditions);
  advance(loaded,1);
  assert.equal(loaded.h.hp,96);
  assert.equal(copyConditions({burn:{remaining:1,next:0},poison:{remaining:5,next:1},
    frost:{remaining:1,level:4},slow:{remaining:Infinity},bogus:{remaining:1}}),null);
});

test('Lethal pulses use normal defeat, including cat lives, and clear on respawn',()=>{
  for (const species of ['fox','cat']) {
    const g=createGame(undefined,species);
    const lives=g.lives;
    g.h.hp=3;
    applyCondition(g.h,'poison');
    advance(g,120);
    if(species==='cat') {
      assert.equal(g.h.hp,1);
      assert.equal(g.lives,lives-1);
      assert.equal(g.respawn,0);
    } else {
      assert.ok(g.respawn>0);
      assert.equal(snapshot(g).conditions,undefined);
      advance(g,160);
      assert.equal(g.h.hp,100);
      assert.equal(g.h.conditions,null);
    }
  }
});

test('Saving on any pulse or frost step keeps the timer within its valid range',()=>{
  for (const hz of [30,60,120,144]) {
    for (const id of ['poison','burn','bleed','frost']) {
      const h=hero();
      for (let i=0;i<3;i++) applyCondition(h,id);
      for (let i=0;i<10*hz && h.conditions;i++) {
        tickConditions(h,1/hz);
        assert.deepEqual(copyConditions(h.conditions),h.conditions,id+' at '+hz+' Hz, frame '+(i+1));
      }
      assert.equal(h.conditions,null);
    }
  }
});
