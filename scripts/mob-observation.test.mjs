import test from 'node:test';
import assert from 'node:assert/strict';
import { observeHero } from '../game/mob-observation.js';
const visible={engaged:true,visible:true},hidden={engaged:true,visible:false};
function setup() {
  const m={x:0},h={x:100,y:100,grounded:true,action:null};
  return {m,h,step:(dt=.1,p=visible)=>observeHero(m,h,p,dt)};
}
test('standing needs .2 seconds of visible stillness; observed displacement drives retreat',()=>{
  const {h,step}=setup();assert.equal(step().still,false);
  assert.equal(step().still,false);assert.equal(step().still,true);
  h.vx=-999;h.vy=-999;h.x+=10;
  const moving=step();assert.equal(moving.vx,100);assert.equal(moving.vy,0);
  assert.equal(moving.retreating,true);assert.equal(moving.still,false);
  h.x-=10;assert.equal(step().retreating,false);
  h.x=-100;step();h.x-=10;assert.equal(step().retreating,true);
});
test('hidden and disengaged observations never read hero or bridge position gaps',()=>{
  const {m,h,step}=setup();step();h.x+=10;assert.equal(step().vx,100);
  const secret=new Proxy({}, {get(){throw new Error('hidden hero read');}});
  assert.deepEqual(observeHero(m,secret,hidden,.1),{still:false,retreating:false,jumping:false,flurry:false,vx:0,vy:0});
  h.x+=100;assert.equal(step().vx,0);assert.equal(step().still,false);
  observeHero(m,secret,{engaged:false},.1);assert.equal(m.observation,null);
  assert.equal(step().vx,0);assert.equal(step().flurry,false);
});
test('two observed upward ground departures count, falling and repeated airborne frames do not',()=>{
  const {h,step}=setup();step();h.grounded=false;h.y-=10;
  assert.equal(step().jumping,false);h.y-=10;assert.equal(step().jumping,false);
  h.grounded=true;h.y+=20;step();h.grounded=false;h.y+=5;
  assert.equal(step().jumping,false);h.grounded=true;step();h.grounded=false;h.y-=10;
  assert.equal(step().jumping,true);
  for(let i=0;i<31;i++)step();assert.equal(step().jumping,false);
});
test('distinct sword swings form a short series without storing action references',()=>{
  const {m,h,step}=setup();h.action={tool:0,t:.1,input:{secret:true}};
  assert.equal(step().flurry,false);assert.equal(step().flurry,false);
  h.action={tool:1,t:.1};assert.equal(step().flurry,false);
  h.action={tool:0,t:.1};assert.equal(step().flurry,true);
  assert.equal(JSON.stringify(m.observation).includes('secret'),false);
  h.action=null;for(let i=0;i<13;i++)step();assert.equal(step().flurry,false);
});
test('loss of sight breaks jump edges, expires series and resets standing',()=>{
  const {h,step}=setup();step();step();assert.equal(step().still,true);
  step(.1,hidden);h.grounded=false;h.y-=15;assert.equal(step().jumping,false);
  h.action={tool:0};step();step(.1,hidden);
  h.action=null;for(let i=0;i<15;i++)step(.1,hidden);
  h.action={tool:0};assert.equal(step().flurry,false);
});
test('reappearing during the same sword swing cannot invent a second swing',()=>{
  const {h,step}=setup();h.action={tool:0};step();step(.1,hidden);
  assert.equal(step().flurry,false);
  step(.1,hidden);assert.equal(step().flurry,false);
  h.action={tool:0};assert.equal(step().flurry,true);
});
test('teleports, long gaps and invalid timesteps cannot generate extreme predictions',()=>{
  const {h,step}=setup();step();h.x+=1000;
  assert.equal(step().vx,0);assert.equal(step().retreating,false);
  h.x+=10;assert.equal(step(1).vx,0);
  for(const dt of [0,-1,NaN,Infinity]) {h.x+=10;const o=step(dt);assert.equal(o.vx,0);assert.equal(o.still,false);}
  h.x=NaN;assert.equal(step().vx,0);h.x=100;assert.equal(step().vx,0);
});
