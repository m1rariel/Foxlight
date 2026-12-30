import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { applyCondition } from '../game/conditions.js';
import { renderer } from '../game/render.js';

function duel(id='boar',species='fox'){
  const g=createGame(undefined,species);
  Object.assign(g.h,{x:500,y:g.map.ground(500),face:1,grounded:true});
  g.cam=244;
  g.combatSeed=1;
  g.slimes=[creature(id,540,g.map.ground(540),'valley',g)];
  return g;
}

function contact(g){
  const a=g.h.action;
  assert.ok(a.t>=.18 && a.t<.18+STEP*1.51);
  assert.ok(g.effects.includes(a.sweep));
  assert.ok(Math.abs(a.sweep.t-.06)<STEP*1.51);
  assert.equal(a.sweep.dir,g.h.face);
  assert.ok(g.effects.some(e=>e.id==='hit' && e.t===0));
}

test('each of three sword poses reaches the PixelFX contact arc on its own damage frame',()=>{
  const g=duel(),m=g.slimes[0],combos=[];
  for(let i=0;i<155;i++){
    const hp=m.hp;
    tick(g,STEP,{slash:true});
    if(m.hp<hp){
      contact(g);
      combos.push(g.h.combo);
    }
  }
  assert.deepEqual(combos,[1,2,3]);
});

for(const mode of ['fatigue','rage'])test('the slash tracks the blade under '+mode,()=>{
  const g=duel('boar',mode==='rage'?'wolf':'fox');
  if(mode==='rage')g.wolves.rage.value=10;
  else applyCondition(g.h,'fatigue');
  for(let i=0;i<40;i++){
    tick(g,STEP,{slash:true});
    if(g.effects.some(e=>e.id==='hit')){
      assert.ok(mode==='rage'?i<21:i>21);
      contact(g);
      return;
    }
  }
  assert.fail('no impact');
});

for(const face of [-1,1])test('face '+face+' keeps the swing but sparks only on slime contact',()=>{
  const g=duel('slime');
  g.h.face=face;
  for(let i=0;i<22;i++)tick(g,STEP,{slash:true});
  assert.ok(g.effects.some(e=>e.id==='slash' && e.dir===face));
  assert.equal(g.effects.some(e=>e.id==='hit'),face===1);
});

test('charged hit overlaps the boar warning before, during and after impact',()=>{
  const g=duel(),draw=renderer(),app={mode:'play',px:-1,py:-1};
  for(let i=0;i<=114;i++){
    tick(g,STEP,{charge:i<84});
    if(![104,105,114].includes(i))continue;
    assert.ok(g.slimes[0].warning);
    assert.ok(g.h.action.strong);
    if(i===105)contact(g);
    assert.equal(g.slimes[0].hp,i<105?70:48);
    const frame=draw(g,app).data.slice();
    const without=draw({...g,effects:g.effects.filter(e=>e.id!==(i<105?'slash':'hit'))},app).data;
    assert.ok(frame.some((p,j)=>p!==without[j]),'visible effect at frame '+i);
  }
});
