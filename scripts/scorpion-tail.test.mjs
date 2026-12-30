import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { drawCreature } from '../game/creature-art.js';
import { drawVenom, venomContact } from '../game/desert-venom.js';
import { articulated } from '../game/scorpion-tail.js';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { mobPose } from '../game/mob-ai.js';
import { CELL } from '../game/grid.js';
import { renderer } from '../game/render.js';
import { applyElite } from '../game/elite.js';
import { hop } from '../game/slime-motion.js';

const x=96,y=80;
function setup(dir,cycle,wounded=false) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,py)=>py>=208?'stone':null};
  const m=creature('scorpion',500,208,'desert');
  g.slimes=[m];
  m.hp=wounded?m.maxHp/2:m.maxHp;
  m.ai={state:'idle',time:0,venomCycle:cycle};
  Object.assign(g.h,{x:m.x+dir*(cycle===2?108:48),y:208,grounded:true,face:-dir});
  function until(check) {
    for(let i=0;i<400;i++) {
      tick(g,STEP,{});
      if(check())return;
    }
    assert.fail(JSON.stringify([m.ai.state,m.ai.venomMove,g.h.hp]));
  }
  return {g,m,until};
}
function paint(m,body=false) {
  const b=new Screen(192,96);
  if(body) {
    const pose=mobPose(m,0);
    drawCreature(b,m.id,pose.state,pose.seconds,x,y,m.dir,true,articulated(m));
  }
  drawVenom(b,m,x,y);
  return b;
}
function connected(b,dir) {
  const start=x-dir*12+(y-13)*b.w;
  assert.ok(b.data[start]);
  const seen=new Set([start]);
  for(const i of seen)for(const d of [1,-1,b.w,-b.w,b.w-1,b.w+1,-b.w-1,1-b.w])
    if(b.data[i+d])seen.add(i+d);
  assert.ok(seen.size>250,'solid chain of plates');
  assert.ok([...seen].some(i=>b.data[i]===c('fff6d8')),'stinger attached to abdomen');
  assert.ok(!b.data.includes(c('e5b851')),'no gold guide lines');
}
for(const dir of [-1,1]) {
  test('venom separates at actual ballistic origin, facing '+dir,()=>{
    const {g,m,until}=setup(dir,2);
    until(()=>m.warning && m.ai.time>.98);
    assert.ok(articulated(m));
    const charged=paint(m);
    assert.ok(charged.data.includes(c('b4ea39')));
    assert.ok(!g.enemyShots.length);
    until(()=>m.attacking);
    const shot=g.enemyShots[0];
    assert.equal(shot.kind,'venomArc');
    assert.deepEqual([shot.x,shot.y],[m.x,m.y-14]);
    const release=paint(m);
    assert.equal(release.data[(y-14)*release.w+x],c('fff6d8'));
    assert.ok(!release.data.includes(c('b4ea39')));
    assert.equal(Math.sign(shot.vx),dir);
    tick(g,STEP,{});
    assert.ok((shot.x-m.x)*dir>0 && shot.y<m.y-14);
    until(()=>m.ai.state==='recover');
    assert.ok(articulated(m));
    until(()=>m.ai.time>.37);
    assert.ok(!articulated(m));
  });

  test('double sting reaches the contact edge twice, facing '+dir,()=>{
    const {m,until}=setup(dir,0,true);
    for(const follow of [false,true]) {
      until(()=>m.warning);
      assert.equal(m.ai.follow,follow);
      connected(paint(m),dir);
      until(()=>m.attacking);
      const b=paint(m);
      connected(b,dir);
      assert.equal(b.data[(y-12)*b.w+x+dir*5*CELL],c('fff6d8'));
      for(const gap of [8,80,81,-8])assert.equal(venomContact({h:{x:m.x+dir*gap,y:m.y}},m),gap===8||gap===80);
      until(()=>m.ai.state==='recover');
      assert.ok(articulated(m));
    }
  });

  test('heavy sting remains attached through hold and retracts, facing '+dir,()=>{
    const {m,until}=setup(dir,4);
    until(()=>m.warning && m.ai.time>.6);
    const tell=paint(m,true);
    until(()=>m.attacking);
    assert.notDeepEqual(paint(m,true).data,tell.data);
    until(()=>m.ai.state==='recover');
    for(const t of [0,.3,1,1.2,1.28]) {
      if(t)until(()=>m.ai.time>=t);
      const b=paint(m);
      assert.ok(m.ai.stuck);
      connected(b,dir);
      assert.equal(b.data[y*b.w+x+dir*80]===c('fff6d8'),t<=1);
    }
    until(()=>m.ai.state==='idle');
    assert.ok(!articulated(m));
  });
}
test('no phantom strike on loss of sight and no tail overlay on stunned, buried or dead bodies',()=>{
  const {m,g,until}=setup(1,0);
  until(()=>m.warning);
  g.h.shadow=3;
  until(()=>!m.warning);
  assert.equal(articulated(m),false);
  for(const overrides of [{stun:.3},{freeze:.2},{hp:0},{respawn:1},{id:'cobra'}])
    assert.equal(articulated({...m,warning:true,...overrides}),false);
  assert.equal(articulated({...m,warning:true,ai:{...m.ai,hiddenSand:true}}),false);
});

test('showing the health bar keeps every pixel of a winding scorpion tail visible',()=>{
  const draw=renderer(), app={mode:'play',px:-1,py:-1};
  for(const giant of [false,true]) {
    const {g,m,until}=setup(giant?-1:1,4);
    if(giant) applyElite(m,['giant']);
    g.cam=258;
    for(const phase of [0,.74]) {
      m.hp=m.maxHp;
      until(()=>m.warning && m.ai.time>=phase*m.ai.windup);
      const full=draw(g,app).data.slice();
      m.hp--;m.damagedAt=g.t;
      const b=draw(g,app);
      const u=Math.round(m.x-app.cam), v=Math.round(m.y-hop(m))+app.viewTop;
      const tail=new Screen(b.w,b.h);
      drawVenom(tail,m,u,v,app.cam,g);
      assert.ok(tail.data.includes(c('fff6d8')));
      let healthBar=false;
      for(let i=0;i<tail.data.length;i++) {
        if(tail.data[i])assert.equal(b.data[i],full[i],'health bar occludes tail');
        if(b.data[i]===c('ff646f') && full[i]!==b.data[i])healthBar=true;
      }
      assert.ok(healthBar);
    }
  }
});
