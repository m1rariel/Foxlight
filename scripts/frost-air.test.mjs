import test from 'node:test';
import assert from 'node:assert/strict';
import { frostAirStep, frostAirContact, drawFrostAir } from '../game/frost-air.js';
import { mobStats, tickMob } from '../game/mob-ai.js';
import { createGrid } from '../game/grid.js';
import { blocked, horizontal, vertical } from '../game/terrain.js';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';

const dt=1/120;
function scene(id='owl',cycle=0) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),slimes:[],
    h:{x:550,y:208,hp:100,shadow:0,face:1},
    map:{west:-1000,east:2000,top:0,bottom:512,ground:()=>208,
      baseAt:(_,y)=>y>=208||y<64?'stone':null}};
  const s=mobStats[id],m={id,x:510,y:144,home:510,homeY:144,hp:s.hp,maxHp:s.hp,
    dir:1,respawn:0,hurt:0,warning:false,attacking:false,ai:{state:'idle',time:0,frostAirCycle:cycle}};
  const p={visible:true,engaged:true,returning:false,reaction:1};
  const shots=[];
  const ops={
    stage(m,state){Object.assign(m.ai,{state,time:0});m.warning=state==='warning';m.attacking=state==='attack';},
    launch(m){ops.stage(m,'attack');m.didHit=false;},
    finish(m){ops.stage(m,'recover');},
    shoot(g,m,kind,x,y){shots.push({kind,x,y});},
    move(g,m,dx,dy){
      const next=horizontal(g,m,m.x+dx,12,17),wall=Math.abs(next-m.x-dx)>.001;
      m.x=next;
      const edge=vertical(g,m,m.y+dy,12,17);
      m.y=dy>=0?Math.min(m.y+dy,edge):Math.max(m.y+dy,edge);
      return wall;
    },
    travel(g,m,s,dt,x,y){const dx=x-m.x,dy=y-m.y,len=Math.hypot(dx,dy)||1;
      ops.move(g,m,dx/len*Math.min(len,119*dt),dy/len*Math.min(len,119*dt));},
  };
  g.slimes=[m];
  function advance(n=1) {
    let hits=0;
    for(let i=0;i<n;i++) {
      g.t+=dt;m.ai.time+=dt;
      frostAirStep(g,m,s,dt,p,{},ops);
      if(m.attacking&&!m.didHit&&frostAirContact(g,m)) {hits++;m.didHit=true;}
      assert.equal(blocked(g,m.x,m.y,12,17),false);
    }
    return hits;
  }
  function until(predicate,n=2500) {for(let i=0;i<n;i++){advance();if(predicate())return;}assert.fail(JSON.stringify(m.ai));}
  return {g,m,s,p,ops,shots,advance,until};
}

test('owl signals a locked dive, a separately warned second pass, then gains height',()=>{
  const q=scene();q.until(()=>q.m.warning);
  assert.equal(q.m.ai.frostAirMove,'dive');
  const target=[q.m.ai.targetX,q.m.ai.targetY],origin=[q.m.x,q.m.y];
  q.advance(20);assert.deepEqual([q.m.x,q.m.y],origin);
  q.until(()=>q.m.attacking);q.g.h.x+=100;
  assert.deepEqual([q.m.ai.targetX,q.m.ai.targetY],target);
  q.until(()=>q.m.warning&&q.m.ai.frostAirFollow);
  assert.equal(q.m.ai.frostAirMove,'spin');
  const second=[q.m.x,q.m.y];q.advance(10);assert.deepEqual([q.m.x,q.m.y],second);
  q.until(()=>q.m.ai.state==='recover');
  const low=q.m.y;q.advance(30);assert.ok(q.m.y<low);
});

test('owl feather tell emits exactly three locked straight fan directions',()=>{
  const q=scene('owl',2);q.until(()=>q.m.warning);
  assert.equal(q.m.ai.frostAirMove,'feathers');
  q.until(()=>q.m.attacking);assert.equal(q.shots.length,3);
  assert.ok(q.shots.every(p=>p.kind==='feather'));
  const angles=q.shots.map(p=>Math.atan2(p.y-(q.m.y-14),p.x-q.m.x));
  assert.ok(Math.abs(angles[1]-angles[0]-.22)<1e-8);
  assert.ok(Math.abs(angles[2]-angles[1]-.22)<1e-8);
  assert.equal(frostAirContact(q.g,q.m),false);
  q.advance(20);assert.equal(q.shots.length,3);
});

test('bat swoops with a changing vertical trajectory and can be dodged after its tell',()=>{
  const q=scene('bat');q.m.y=180;
  q.until(()=>q.m.attacking);const y=q.m.y;
  const target=q.m.ai.targetY;q.g.h.x=700;
  assert.equal(q.advance(60),0);
  assert.equal(q.m.ai.targetY,target);assert.notEqual(q.m.y,y);
  assert.equal(q.m.ai.state,'recover');
});

test('bat wave travels in its warned direction, hits once, relays a visible snapshot and rests below ceiling',()=>{
  const q=scene('bat',1);q.m.y=184;
  const ally={id:'bat',x:590,y:144,hp:2,respawn:0};
  const distant={...ally,x:900},dead={...ally,hp:0},other={...ally,id:'owl'};q.g.slimes.push(ally,distant,dead,other);
  q.until(()=>q.m.attacking);
  assert.equal(q.m.ai.frostAirMove,'wave');
  assert.equal(ally.heard.x,q.g.h.x);assert.equal(distant.heard,undefined);assert.equal(dead.heard,undefined);
  assert.equal(other.heard,undefined);
  const snapshot=ally.heard.x;assert.equal(q.advance(70),1);
  q.g.h.x=700;assert.equal(ally.heard.x,snapshot);
  q.until(()=>q.m.ai.state==='recover');q.advance(40);
  assert.ok(q.m.y<184);assert.ok(q.m.y>=81);
});

test('wave has open sides, a retreat can outrun it, and the bat turns ears toward noise',()=>{
  for(const dodge of ['side','retreat']) {
    const q=scene('bat',1);q.m.y=184;q.until(()=>q.m.attacking);
    if(dodge==='side') q.g.h.y=120;
    if(dodge==='retreat') q.g.h.x=700;
    assert.equal(q.advance(95),0,dodge);
  }
  const q=scene('bat');q.p.visible=false;q.p.targetX=450;
  q.m.heard={x:450,y:208,until:2};q.advance();
  assert.equal(q.m.ai.frostAirEarDir,-1);assert.ok(q.m.ai.frostAirEarsUntil>q.g.t);
  assert.equal(q.m.warning,false);
});

test('warnings cancel on lost sight and pack reservation prevents either bird launching',()=>{
  for(const id of ['owl','bat']) {
    const q=scene(id);q.until(()=>q.m.warning);q.p.visible=false;q.advance();
    assert.equal(q.m.ai.state,'recover');assert.equal(q.shots.length,0);
    const held=scene(id);held.m.pack={canAttack:false,x:640,y:144};held.advance(120);
    assert.equal(held.m.warning,false);assert.equal(held.m.attacking,false);
    assert.equal(held.shots.length,0);
  }
});

test('walls stop flight; actual shared freeze and stun suppress attacks',()=>{
  for(const id of ['owl','bat']) {
    const q=scene(id);q.until(()=>q.m.attacking);
    const edge=Math.ceil((q.m.x+12)/16)*16;
    q.g.map.baseAt=(x,y)=>y>=208||y<64||x>=edge&&x<edge+16?'stone':null;
    q.advance(100);assert.ok(q.m.x<=edge-12+.01);
    const frozen=scene(id);frozen.m.freeze=.3;
    const time=frozen.m.ai.time;
    tickMob(frozen.g,frozen.m,dt);
    assert.equal(frozen.m.ai.time,time);assert.equal(frozen.m.attacking,false);
    frozen.m.freeze=0;frozen.m.stun=.3;
    assert.equal(tickMob(frozen.g,frozen.m,dt),false);
  }
});

test('draws owl wedge, rotating pass and bat pixel rings; death and stun remove overlays',()=>{
  for(const [id,cycle] of [['owl',0],['owl',1],['bat',1]]) {
    const q=scene(id,cycle);q.until(()=>q.m.warning);
    let lines=0;const b={line(){lines++;}};
    drawFrostAir(b,q.m,q.m.x,q.m.y,0,q.g);assert.ok(lines>0);
    q.until(()=>q.m.attacking);q.advance(10);lines=0;
    drawFrostAir(b,q.m,q.m.x,q.m.y,0,q.g);assert.ok(lines>0);
    for(const key of ['hp','stun','freeze']) {
      const value=q.m[key];q.m[key]=key==='hp'?0:1;lines=0;
      drawFrostAir(b,q.m,q.m.x,q.m.y,0,q.g);assert.equal(lines,0);q.m[key]=value;
    }
  }
});

function worldScene(id,cycle,y) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208||y<64?'stone':null};
  const m=creature(id,510,y,'frost');
  m.ai={state:'idle',time:0,frostAirCycle:cycle};g.slimes=[m];
  Object.assign(g.h,{x:550,y:208,grounded:true,face:1});
  function until(predicate,max=2500) {
    for(let i=0;i<max;i++){tick(g,STEP);if(predicate())return;}
    assert.fail(id+': '+JSON.stringify(m.ai));
  }
  return {g,m,until};
}

test('shared simulation launches three owl feathers and actual impact applies frost',()=>{
  const q=worldScene('owl',2,144);q.until(()=>q.m.attacking);
  assert.equal(q.g.enemyShots.length,3);
  assert.ok(q.g.enemyShots.every(p=>p.kind==='feather'&&Math.abs(Math.hypot(p.vx,p.vy)-145)<1e-8));
  q.until(()=>q.g.h.conditions?.frost);
  assert.ok(q.g.h.hp<100);
});

test('shared bat wave damages and slows once; real running input escapes its committed front',()=>{
  const hit=worldScene('bat',1,184);hit.until(()=>hit.m.attacking);
  hit.until(()=>hit.g.h.conditions?.slow);assert.ok(hit.g.h.hp<100);
  const dodge=worldScene('bat',1,184);dodge.until(()=>dodge.m.attacking);
  const angle=dodge.m.ai.frostAirAngle;
  for(let i=0;i<95;i++) tick(dodge.g,STEP,{right:true});
  assert.equal(dodge.g.h.hp,100);assert.equal(dodge.g.h.conditions?.slow,undefined);
  assert.equal(dodge.m.ai.frostAirAngle,angle);
});
