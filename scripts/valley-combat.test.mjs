import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, tick, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { renderer } from '../game/render.js';
import { slimePose } from '../game/slime-motion.js';

function fight(id,gap=30) {
  const g=createGame(),fly=['magpie','wasp'].includes(id);
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,620,fly?160:208,'valley');
  g.slimes=[m];
  Object.assign(g.h,{x:620+gap,y:208,grounded:true,face:-1});
  return {g,m,h:g.h};
}

for(const [id,moves] of [['magpie',['pass']],['boar',['charge','charge']],['stump',['claw','wave','roots']]]) {
  test(id+' can be evaded with movement input through the end of its attack sequence',()=>{
    const {g,m,h}=fight(id,id==='stump'?21:30);
    if(id==='boar') m.hp=1;
    const map=JSON.stringify(snapshot(g).grid);
    const launches=[],draw=renderer();
    let attacking=false,crack;
    for(let i=0;i<1100;i++) {
      const a=m.ai,move=a?.move??a?.airMove;
      const jump=m.warning && move!=='roots' && move!=='wake' && a.time>=a.windup-.13;
      const right=m.warning && move==='roots' && a.time>.78 && a.time<.94;
      if(m.warning && move==='roots') crack=a.rootX;
      if(m.warning && a.time===0) draw(g,{mode:'play',px:-1,py:-1});
      tick(g,STEP,{jump,right});
      if(m.attacking && !attacking) {
        launches.push(m.ai.move??m.ai.airMove);
        draw(g,{mode:'play',px:-1,py:-1});
        if(m.ai.move==='roots') assert.ok(Math.abs(h.x-crack)>18 && crack===m.ai.rootX);
      }
      attacking=m.attacking;
      if(launches.length===moves.length && m.ai.state==='recover') break;
    }
    assert.deepEqual(launches,moves);
    assert.equal(m.ai.state,'recover');
    assert.equal(h.hp,100);
    assert.equal(JSON.stringify(snapshot(g).grid),map);
  });
}

test('All six valley species play their death clip once, then disappear without a live attack',()=>{
  const draw=renderer();
  for(const id of ['slime','hedgehog','wasp','magpie','boar','stump']) {
    const {g,h,m}=fight(id,24);
    m.y=208;m.hp=1;
    for(let i=0;i<100 && !m.respawn;i++) tick(g,STEP,{slash:true});
    assert.ok(m.respawn>0,id);
    assert.equal(slimePose(m,g.t)?.state,'death',id);
    draw(g,{mode:'play',px:-1,py:-1});
    const hp=h.hp;
    for(let i=0;i<110;i++)tick(g,STEP);
    assert.equal(slimePose(m,g.t),null,id);
    assert.equal(h.hp,hp,id);
  }
});
