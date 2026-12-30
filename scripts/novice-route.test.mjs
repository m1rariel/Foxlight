import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP,promptFor,ready} from '../game/world.js';
import {createGuide,guideTarget,guideGoal} from '../game/guide.js';
import {walk,run} from './material-route.mjs';
import {use} from './finale-route.mjs';

// Follow live pointers with ordinary inputs, including when the hero overshoots a target.
function route(g) {
  g.guide=createGuide();
  const go=id=>walk(g,guideTarget(g,id).x);
  go('plant');use(g,'plant');
  run(g,1160);use(g,'pick');
  go('stone');use(g,'ore');use(g,'ore');
  go('wood');
  for(let i=0;i<420 && !g.bag[2];i++)tick(g,STEP,{use:true,press:i===0});
  assert.ok(g.bag[2],g.toast);
  for(let i=0;i<2400 && !ready(g);i++){
    const m=guideTarget(g,'spark');
    if(!m){tick(g,STEP);continue;}
    const dx=m.x-g.h.x;
    tick(g,STEP,{right:dx>22,left:dx<-22,slash:true,aim:m.x,
      down:g.h.y<m.y-24 && Math.abs(dx)<35,jump:g.h.grounded && Math.abs(dx)>43});
  }
  assert.ok(ready(g),'supplies '+g.bag);
  const beacon=guideTarget(g,'beacon');
  for(let i=0;i<1800 && !g.lit;i++){
    const dx=beacon.x-g.h.x, near=promptFor(g)?.type==='beacon';
    const interact=near && !g.h.action;
    tick(g,STEP,{right:!near && dx>5,left:!near && dx<-5,
      jump:!near && g.h.grounded,press:interact,use:interact});
  }
  assert.ok(g.lit,'beacon '+[g.h.x,g.h.y,g.h.hp]);
  tick(g,STEP,{cast:{x:g.h.x+50,y:g.h.y-20}});
  assert.equal(guideGoal(g),'next');
}
for(const seed of [0,1,42,147,999999])for(const hero of ['fox','cat','wolf','rabbit','raccoon'])
  test('#621 · v9 '+seed+' '+hero,()=>route(createGame(undefined,hero,{seed,size:'small',generatorVersion:9})));
