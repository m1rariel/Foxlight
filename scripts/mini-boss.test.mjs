import {miniHP} from '../game/combat-scale.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid } from '../game/grid.js';
import { blocked } from '../game/terrain.js';
import { createMiniBoss, tickMiniBoss, drawMiniAttack } from '../game/mini-boss.js';
import { Screen } from '../game/art.js';

const biomes=['valley','mushroom','desert','frost','jungle','crystal','depths','sky'];
const dt=1/120;
function scene(biome,wall=false) {
  const g={grid:createGrid(),map:{west:0,east:2000,top:0,bottom:600,ground:()=>208,
    baseAt:(x,y)=>y>=208 || wall&&x>=784?'stone':null},
    h:{x:700,y:208,hp:100},t:0};
  g.miniBoss=createMiniBoss(g,{biome,x:620,y:208});
  assert.ok(g.miniBoss);
  return g;
}
function advance(g,count=1) {
  let hits=0;
  for(let i=0;i<count;i++) {g.t+=dt;if(tickMiniBoss(g,dt))hits++;}
  return hits;
}
function until(g,predicate,max=1600) {
  let hits=0;
  for(let i=0;i<max && !predicate();i++) hits+=advance(g);
  assert.ok(predicate(),g.miniBoss.biome+': '+g.miniBoss.phase);
  return hits;
}
for(const biome of biomes) {
  test(`${biome}: a committed tell precedes exactly one hit, recovery is safe, state serializes`,()=>{
    const g=scene(biome,biome==='crystal'),m=g.miniBoss;
    assert.equal(m.hp,miniHP(biome));
    assert.equal(until(g,()=>m.phase==='warning'),0);
    assert.ok(m.attack);
    const before=JSON.stringify(m.attack),b=new Screen();
    drawMiniAttack(b,m,500,g.t);
    assert.ok(b.data.some(v=>v!==0),'warning has visible geometry');
    advance(g,12);
    assert.equal(JSON.stringify(m.attack),before,'warning geometry is committed');
    assert.equal(until(g,()=>m.phase==='attack'),0);
    const hits=until(g,()=>m.phase==='recover');
    assert.equal(hits,1,'only one hit for this complete attack');
    assert.equal(advance(g,24),0,'recovery has no remaining hit box');
    assert.deepEqual(JSON.parse(JSON.stringify(m)),m);
    assert.equal(blocked(g,m.x,m.y,12,24),false);
    m.hp=0;assert.equal(advance(g,100),0);
  });
  test(`${biome}: leaving the committed danger zone misses and exposes recovery`,()=>{
    const g=scene(biome,biome==='crystal'),m=g.miniBoss;
    until(g,()=>m.phase==='warning');
    const target=m.attack.targetX;
    g.h.x=m.arena.left+8;g.h.y=120;
    assert.equal(until(g,()=>m.phase==='recover'),0);
    assert.equal(m.hit,false);
    assert.equal(advance(g,30),0);
    if(biome==='desert')assert.equal(m.x,target,'eruption stays at its marked side');
    if(biome==='sky')assert.equal(m.y,208,'missed dive lands before recovery');
  });
}

test('arena follows traversable support and creation refuses a cramped or unsupported sign',()=>{
  const g=scene('valley');
  const m=g.miniBoss;
  assert.ok(m.arena.left<620 && m.arena.right>620);
  g.map.baseAt=(x,y)=>x>=600&&x<648&&y>=208?'stone':null;
  assert.equal(createMiniBoss(g,{biome:'valley',x:620,y:208}),null);
  g.map.baseAt=()=>null;
  assert.equal(createMiniBoss(g,{biome:'sky',x:620,y:208}),null);
  assert.equal(createMiniBoss(g,{biome:'unknown',x:620,y:208}),null);
});

test('an exited arena, noclip, respawn or dead hero cancels damage and cannot start another attack',()=>{
  for(const reason of ['outside','noclip','respawn','dead']) {
    const g=scene('mushroom'),m=g.miniBoss;
    until(g,()=>m.phase==='warning');
    if(reason==='outside')g.h.x=m.arena.right+1;
    if(reason==='noclip')g.noclip=true;
    if(reason==='respawn')g.respawn=1;
    if(reason==='dead')g.h.hp=0;
    assert.equal(advance(g,600),0);
    assert.equal(m.phase,'recover');
    assert.equal(m.attack,null);
  }
});

test('dash and flying body stop at newly placed walls without tunnelling',()=>{
  for(const biome of ['valley','sky']) {
    const g=scene(biome),m=g.miniBoss;
    until(g,()=>m.phase==='warning');
    const wall=m.x+20;
    g.map.baseAt=(x,y)=>y>=208 || x>=wall&&x<wall+16?'stone':null;
    g.h.x=wall+40;
    assert.equal(until(g,()=>m.phase==='recover'),0);
    assert.ok(m.x<=wall-12);
    assert.equal(blocked(g,m.x,m.y,12,24),false);
  }
});

test('projectiles and vines cannot hit through cover inserted after their warning',()=>{
  for(const biome of ['frost','jungle','crystal']) {
    const g=scene(biome),m=g.miniBoss;
    until(g,()=>m.phase==='warning');
    const wall=m.x+12;
    g.map.baseAt=(x,y)=>y>=208 || x>=wall&&x<wall+16?'stone':null;
    g.h.x=wall+32;
    assert.equal(until(g,()=>m.phase==='recover'),0,biome);
  }
});

test('crystal warning marks a real reflection and both committed segments are independently dangerous',()=>{
  const g=scene('crystal',true),m=g.miniBoss;
  until(g,()=>m.phase==='warning');
  assert.ok(m.attack.reflection);
  assert.equal(m.attack.points.length,3);
  const [origin,wall,end]=m.attack.points;
  assert.ok(wall.x>origin.x && end.x<wall.x);
  assert.ok(g.map.baseAt(wall.x+2,wall.y));
  g.h.x=(wall.x+end.x)/2;g.h.y=wall.y+16;
  assert.equal(until(g,()=>m.phase==='recover'),1);
});

test('cloud and hot patch expire completely before the next preparation',()=>{
  for(const biome of ['mushroom','depths']) {
    const g=scene(biome),m=g.miniBoss;
    until(g,()=>m.phase==='warning');
    const {targetX,targetY}=m.attack;
    g.h.x=m.arena.left+8;g.h.y=120;
    until(g,()=>m.phase==='recover');
    g.h.x=targetX;g.h.y=biome==='mushroom'?targetY+16:targetY;
    assert.equal(advance(g,100),0);
    const b=new Screen();drawMiniAttack(b,m,500,g.t);
    assert.ok(b.data.every(v=>v===0),'expired attack renders no live danger');
  }
});

test('substeps keep projectile contacts stable at larger frame intervals and reject invalid dt',()=>{
  const g=scene('frost');
  for(const n of [0,-1,NaN,Infinity])assert.equal(tickMiniBoss(g,n),false);
  until(g,()=>g.miniBoss.phase==='attack');
  assert.ok(tickMiniBoss(g,.3));
  assert.equal(tickMiniBoss(g,.3),false);
});

test('frost shards expire at their displayed endpoints instead of extending the volley unseen',()=>{
  const g=scene('frost'),m=g.miniBoss;
  until(g,()=>m.phase==='warning');
  const ends=m.attack.shards.map(shard=>({...shard.end}));
  g.h.x=m.arena.left+8;g.h.y=120;
  until(g,()=>m.phase==='recover');
  for(const [i,shard] of m.attack.shards.entries()) {
    assert.equal(shard.alive,false);
    assert.ok(Math.hypot(shard.x-ends[i].x,shard.y-ends[i].y)<1e-6);
  }
});

test('jumping over the warned valley rush avoids contact and a newly dug gap stops its body',()=>{
  for(const gap of [false,true]) {
    const g=scene('valley'),m=g.miniBoss;
    until(g,()=>m.phase==='warning');
    g.h.y=160;
    const start=m.x;
    if(gap)g.map.baseAt=(x,y)=>y>=208&&!(x>=start+24&&x<start+72)?'stone':null;
    assert.equal(until(g,()=>m.phase==='recover'),0);
    if(gap)assert.ok(m.x<Math.ceil((start+24)/16)*16);
    else assert.ok(m.x>start+50);
  }
});

test('#271 · an empty column needs at most one terrain sample per tile row',()=>{
  const g=scene('valley');
  let reads=0;
  g.map.baseAt=()=>{reads++;return null;};
  for(const y of [208,208.25,215,223.5]) {
    reads=0;
    assert.equal(createMiniBoss(g,{biome:'valley',x:620,y}),null);
    assert.ok(reads>0 && reads<=5,`sampled ${reads} times at ${y}`);
  }
});
