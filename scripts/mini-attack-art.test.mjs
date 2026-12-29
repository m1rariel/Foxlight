import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { createGrid } from '../game/grid.js';
import { createMiniBoss, drawMiniAttack, tickMiniBoss } from '../game/mini-boss.js';
import { miniBar, drawMiniBoss } from '../game/mini-boss-art.js';

const biomes=['valley','sky','frost','jungle','crystal','desert','depths','mushroom'];
const cam=384,step=1/120;
function encounter(biome,dir=1) {
  const g={grid:createGrid(),map:{west:0,east:2000,top:0,bottom:600,ground:()=>208,
    baseAt:(x,y)=>y>=208 || biome==='crystal' && (dir>0?x>=752:x<528)?'stone':null},
    h:{x:640+dir*64,y:208,hp:100}};
  g.miniBoss=createMiniBoss(g,{biome,x:640,y:208,offset:0});
  advanceTo(g,'warning');
  return g;
}
function advanceTo(g,phase) {
  for(let i=0;i<300 && g.miniBoss.phase!==phase;i++) tickMiniBoss(g,step);
  assert.equal(g.miniBoss.phase,phase);
}
function frame(g,pan=0,offset=0) {
  const b=new Screen();
  b.offsetY=offset;
  drawMiniAttack(b,g.miniBoss,cam+pan,0,g);
  return b;
}
const at=(b,x,y)=>b.data[Math.round(y)*b.w+Math.round(x-cam)];
function pixels(b) {
  const out=[];
  b.data.forEach((c,i)=>{if(c)out.push([i%b.w+cam,Math.floor(i/b.w)]);});
  return out;
}

for(const biome of biomes) test(biome+' preparations and attacks animate in both directions and leave HP, eyes and state intact',()=>{
  for(const dir of [-1,1]) {
    const g=encounter(biome,dir),m=g.miniBoss;
    for(const phase of ['warning','attack']) {
      advanceTo(g,phase);
      tickMiniBoss(g,.1);
      const state=structuredClone(m),b=frame(g),points=pixels(b);
      assert.ok(points.length>=12,phase+' visible');
      assert.ok(new Set(b.data.filter(Boolean)).size>=3,phase+' distinct tones');
      assert.deepEqual(frame(g).data,b.data);
      assert.deepEqual(m,state);
      const shifted=frame(g,9,-4);
      for(const [x,y] of points) assert.equal(at(shifted,x-9,y-4),at(b,x,y));
      const body=new Screen();
      drawMiniBoss(body,g,cam);
      const painted=body.data.slice();
      drawMiniAttack(body,m,cam,0,g);
      const x=Math.round(m.x),y=Math.round(m.y);
      for(let u=-miniBar.half;u<=miniBar.half;u++) for(let v=miniBar.top-3;v<=miniBar.top;v++)
        assert.equal(at(body,x+u,y-v),painted[(y-v)*body.w+x+u-cam]);
      for(let u=-7;u<=7;u++) for(let v=8;v<=22;v++)
        assert.equal(at(b,x+u,y-v),0,phase+' body centre');
      tickMiniBoss(g,.08);
      assert.notDeepEqual(frame(g).data,b.data,phase+' motion');
    }
    advanceTo(g,'recover');
    assert.ok(!frame(g).data.some(Boolean),'no residual attack');
  }
});

test('a new wall clips only the live vine or beam, removing an occluded reflection without changing the committed path',()=>{
  for(const biome of ['jungle','crystal']) for(const dir of [-1,1]) {
    const g=encounter(biome,dir),m=g.miniBoss;
    const old=g.map.baseAt,original=structuredClone(m.attack),before=frame(g);
    g.map.baseAt=(x,y)=>x===(dir>0?672:592)?'stone':old(x,y);
    assert.deepEqual(frame(g).data,before.data);
    advanceTo(g,'attack');
    const points=pixels(frame(g));
    assert.ok(points.length>0);
    assert.ok(points.every(([x])=>dir*(x-640)<=32 && dir*(x-640)>0),biome+' '+dir);
    assert.deepEqual(m.attack,original);
  }
});

test('both optical segments and the impact at the real surface persist across phases',()=>{
  for(const dir of [-1,1]) {
    const g=encounter('crystal',dir),a=g.miniBoss.attack;
    const {x,y}=a.reflection,exit=a.points[2];
    for(const phase of ['warning','attack']) {
      advanceTo(g,phase);
      const b=frame(g);
      assert.ok(at(b,x,y) && at(b,x,y-2) && at(b,x,y+2));
      assert.ok(at(b,exit.x,exit.y));
      assert.ok(pixels(b).every(([u])=>(u-x)*dir<=0));
    }
  }
});

test('the three marked ice paths become individual projectiles and vanish on impact',()=>{
  for(const dir of [-1,1]) {
    const g=encounter('frost',dir),a=g.miniBoss.attack;
    const b=frame(g);
    for(const {end} of a.shards) assert.ok(at(b,end.x,end.y));
    advanceTo(g,'attack');
    tickMiniBoss(g,.12);
    const volley=frame(g);
    for(const shard of a.shards) assert.ok(at(volley,shard.x,shard.y));
    tickMiniBoss(g,.1);
    const later=frame(g);
    for(const shard of a.shards) assert.equal(!!at(later,shard.x,shard.y),shard.alive);
  }
});

test('sand, heat and spore effects respect the marked footprint throughout the live phase',()=>{
  for(const biome of ['desert','depths','mushroom']) {
    const g=encounter(biome),a=g.miniBoss.attack;
    for(const phase of ['warning','attack']) {
      advanceTo(g,phase);
      for(let i=0;i<6;i++) {
        const b=frame(g),points=pixels(b);
        const w=a.radius??a.width/2,h=a.height??46,x=a.targetX,y=a.targetY;
        if(biome==='mushroom') {
          assert.ok(points.every(([u,v])=>Math.hypot(u-x,v-y)<=w+.71));
          for(const sign of [-1,1]) assert.ok(at(b,x+sign*w,y) && at(b,x,y+sign*w));
        } else {
          assert.ok(points.every(([u,v])=>Math.abs(u-x)<=w && v>=y-h && v<=y));
          for(const sign of [-1,1]) assert.ok(at(b,x+sign*w,y) && at(b,x+sign*w,y-h));
        }
        tickMiniBoss(g,.045);
      }
    }
  }
});

test('a vertical dive has two warning edges, the landing outline and an unobstructed centre',()=>{
  const g=encounter('sky'),m=g.miniBoss,a=m.attack;
  a.targetX=a.startX;a.points[1].x=a.startX;
  const b=frame(g);
  for(const side of [-1,1]) {
    assert.ok(at(b,a.targetX+12*side,a.targetY));
    assert.ok(pixels(b).filter(([x,y])=>x===a.targetX+12*side && y<a.targetY-24).length>12);
  }
  assert.ok(!at(b,a.targetX,a.targetY-32));
});

test('steep and shallow vine strikes keep their tipped end and the six-pixel strike corridor',()=>{
  for(const dir of [-1,1]) for(const rise of [-110,-50,0]) {
    const g=encounter('jungle',dir),m=g.miniBoss;
    m.phase='idle';m.time=0;m.attack=null;
    g.h.y=208+rise;
    advanceTo(g,'warning');
    const [p,q]=m.attack.points,dx=q.x-p.x,dy=q.y-p.y;
    assert.ok(at(frame(g),q.x,q.y));
    advanceTo(g,'attack');
    tickMiniBoss(g,.04);
    const b=frame(g);
    assert.ok(at(b,q.x,q.y));
    for(const [x,y] of pixels(b)) {
      const distance=Math.abs((x-p.x)*dy-(y-p.y)*dx)/Math.hypot(dx,dy);
      assert.ok(distance<=m.attack.width/2+.71);
    }
  }
});

test('crystal floor reflection keeps its two angled segments and the contact spark above the floor',()=>{
  const g=encounter('crystal'),m=g.miniBoss;
  m.phase='idle';m.time=0;m.attack=null;
  g.map.baseAt=(x,y)=>y>=208?'stone':null;
  advanceTo(g,'warning');
  const [origin,surface,end]=m.attack.points;
  assert.ok(surface.y>origin.y && end.y<surface.y);
  for(const phase of ['warning','attack']) {
    advanceTo(g,phase);
    const b=frame(g);
    assert.ok(at(b,surface.x,surface.y) && at(b,end.x,end.y));
    assert.ok(at(b,surface.x-2,surface.y) && at(b,surface.x+2,surface.y));
  }
});

test('a rising vine crosses the former floating health bar without a break',()=>{
  const g=encounter('jungle'),m=g.miniBoss;
  m.phase='idle';m.time=0;m.attack=null;
  g.h.x=m.x+10;g.h.y=m.y-96;
  advanceTo(g,'attack');
  tickMiniBoss(g,.04);
  const b=frame(g);
  for(let dy=72;dy<=79;dy++) {
    assert.ok(pixels(b).some(([x,y])=>Math.abs(x-m.x)<=12 && y===m.y-dy),'vine row '+dy);
  }
});
