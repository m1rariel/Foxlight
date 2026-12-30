import {mobPose} from '../game/mob-ai.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {renderer} from '../game/render.js';
import {shoot} from '../game/jungle-shots.js';
import {slimePose} from '../game/slime-motion.js';

function scene(id,gap=40) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,500,208,'jungle');
  g.slimes=[m];
  Object.assign(g.h,{x:500+gap,y:208,face:-1,grounded:true});
  return {g,m,h:g.h};
}
function until(g,done,frames=360,input={}) {
  for(let i=0;i<frames && !done();i++) tick(g,STEP,input);
  assert.ok(done(),'condition not reached in '+frames+' frames');
}
function run(g,n,input={}) {
  for(let i=0;i<n;i++) tick(g,STEP,input);
}

test('Frog commits to a four-to-six tile leap, splashes on landing and can be punished',()=>{
  for(const gap of [40,64,80]) {
    const {g,h,m}=scene('frog',gap);
    tick(g,STEP);
    assert.ok(m.warning);
    const aim=h.x;
    until(g,()=>m.attacking);
    assert.ok(m.vy<0);
    until(g,()=>m.ai.move==='splash');
    assert.ok(m.grounded && m.x>aim);
    assert.ok(m.x>=564-1e-6 && m.x<=596+1e-6);
    assert.equal(h.hp,86);
    until(g,()=>m.ai.state==='recover');
    const face=Math.sign(m.x-h.x);
    run(g,3,{left:face<0,right:face>0});
    until(g,()=>m.hp<m.maxHp,70,{slash:true});
    assert.equal(m.hp,m.maxHp-10);
  }
});

test('Wounded frog gives a new signal before a second leap, then recovers',()=>{
  const {g,m}=scene('frog');
  m.hp=1;
  let warnings=0,landings=0;
  for(let i=0;i<540;i++) {
    tick(g,STEP);
    if(m.warning && !m.ai.time) warnings++;
    if(m.attacking && m.ai.move==='splash' && !m.ai.time) landings++;
    if(m.ai.state==='recover') break;
  }
  assert.deepEqual([warnings,landings,m.ai.state],[2,2,'recover']);
});

test('Closing in with a sword during throat inflation prevents the shot',()=>{
  const {g,m,h}=scene('frog',84);
  tick(g,STEP);
  assert.ok(m.warning && m.ai.move==='bubble');
  run(g,35,{left:true});
  until(g,()=>m.hp<m.maxHp,40,{slash:true});
  run(g,55);
  assert.equal(g.enemyShots.length,0);
  assert.equal(h.hp,100);
  assert.equal(m.ai.state,'recover');
});

test('Released bubble survives its caster and sword swings, but jumping and a wall protect the hero',()=>{
  for(const response of ['slash','jump','wall','shadow']) {
    const {g,m,h}=scene('frog',96);
    until(g,()=>g.enemyShots.length>0);
    g.slimes=[];
    const shot=g.enemyShots[0];
    assert.equal(shot.kind,'bubble');
    assert.ok(shot.vx>0 && shot.vx<80);
    if(response==='wall') g.map.baseAt=(x,y)=>y>=208 || x===544?'stone':null;
    if(response==='shadow') h.shadow=3;
    run(g,110,{slash:response==='slash'});
    tick(g,STEP,{jump:response==='jump'});
    run(g,80,{slash:response==='slash'});
    assert.equal(h.hp,['slash','shadow'].includes(response)?86:100,response);
    assert.equal(g.enemyShots.length,response==='jump'?1:0);
    run(g,240);
    assert.equal(g.enemyShots.length,0);
  }
});

test('Mud and bubbles stop at protected areas, including a newly lit beacon',()=>{
  for(const kind of ['mud','bubble']) for(const x of [270,823]) {
    const {g,h,m}=scene('frog');
    g.slimes=[];
    h.x=x;
    m.x=x+110;
    shoot(g,m,kind,h.x,h.y-16);
    g.lit=true;
    run(g,240);
    assert.equal(h.hp,100);
    assert.equal(h.conditions,null);
    assert.equal(g.enemyShots.length,0);
  }
});

test('A wounded leech takes one HP a second, capped healing, and loses its grip after three seconds',()=>{
  const {g,m,h}=scene('leech');
  m.hp=m.maxHp-1;
  until(g,()=>h.grab);
  assert.equal(h.hp,86);
  run(g,119);
  assert.deepEqual([m.hp,h.hp],[m.maxHp-1,86]);
  tick(g,STEP);
  assert.deepEqual([m.hp,h.hp],[m.maxHp,85]);
  run(g,120);
  assert.deepEqual([m.hp,h.hp],[m.maxHp,84]);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(loaded.h.hp,84);
  assert.ok(!loaded.h.grab);
  run(g,119);
  assert.ok(h.grab);
  tick(g,STEP);
  assert.ok(!h.grab && h.grabGuard===3);
  assert.ok(g.texts.some(t=>t.str==='-1'));
});

test('Two successful swings during stun protection or two takeoffs end the drain early',()=>{
  for(const action of ['slash','jump']) {
    const {g,h,m}=scene('leech');
    until(g,()=>h.grab);
    m.stunGuard=1;
    until(g,()=>!h.grab,210,{[action]:true});
    assert.ok(h.grabGuard>0);
    if(action==='slash') assert.equal(m.hp,m.maxHp-21);
    else assert.equal(m.hp,m.maxHp);
    g.slimes=[];
    const hp=h.hp;
    run(g,180);
    assert.equal(h.hp,hp);
  }
});

test('A missed lunge retreats under the surface without another strike',()=>{
  const {g,h,m}=scene('leech');
  until(g,()=>m.attacking);
  tick(g,STEP,{jump:true});
  until(g,()=>m.ai.state==='recover');
  assert.equal(m.ai.move,'hide');
  const offset=Math.abs(m.x-m.home);
  run(g,45);
  assert.ok(Math.abs(m.x-m.home)<offset);
  assert.ok(!h.grab && h.hp===100);
});

test('All six jungle species render their tell and death, with no attack from a defeated body',()=>{
  const draw=renderer(),app={mode:'play',px:-1,py:-1};
  for(const id of ['frog','leech','crab','doll','dragonfly','heron']) {
    const {g,h,m}=scene(id,32);
    if(id==='dragonfly'||id==='heron') m.y=m.homeY=172;
    until(g,()=>m.warning);
    draw(g,app);
    m.hp=1;
    if(id==='crab') until(g,()=>m.ai.state==='opening');
    until(g,()=>m.respawn>0,100,{slash:true});
    assert.equal(slimePose(m,g.t)?.state,'death',id);
    draw(g,app);
    const hp=h.hp;
    run(g,110);
    assert.equal(slimePose(m,g.t),null,id);
    assert.equal(h.hp,hp,id);
  }
});

test('Running clear avoids landing acid, while a late exit takes a single splash hit',()=>{
  for(const [delay,hp] of [[30,100],[54,86]]) {
    const {g,m,h}=scene('frog',70);
    until(g,()=>m.attacking);
    let highest=Infinity,frame,hit;
    for(let i=0;i<140;i++) {
      const before=h.hp;
      tick(g,STEP,{right:i>=delay});
      if(m.y<highest) {
        highest=m.y;
        frame=Math.floor(mobPose(m,g.t).seconds*24);
      }
      if(before!==h.hp) hit=m.ai.move;
    }
    assert.equal(h.hp,hp);
    assert.equal(hit,hp<100?'splash':undefined);
    assert.ok(frame===4 || frame===5);
  }
});
