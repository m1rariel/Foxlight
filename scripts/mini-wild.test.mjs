import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { createGrid } from '../game/grid.js';
import { createMiniBoss, tickMiniBoss, drawMiniAttack } from '../game/mini-boss.js';
import { pairs } from '../game/mini-wild.js';

const dt=1/120;
function fight(biome,index,dir,d=64,vx=0,wall=false) {
  const g={grid:createGrid(),wall,map:{west:0,east:2000,top:0,bottom:600,ground:()=>208,
    baseAt:(x,y)=>y>=208 || g.wall && x===(dir>0?528:480)?'stone':null},
    h:{x:512+dir*d,y:208,hp:100,grounded:true}};
  g.wall=false;
  const m=g.miniBoss=createMiniBoss(g,{biome,x:512,y:208,offset:0});
  g.wall=wall;
  m.time=.24;
  m.read={turn:2,nextSignature:index,vx:vx*dir,air:0,still:0,pressure:0,
    x:g.h.x,hp:m.hp,last:'native',stride:0,miss:false,walking:false};
  tickMiniBoss(g,dt);
  assert.equal(m.phase,'warning');
  assert.equal(m.attack.kind,pairs[biome][index]);
  return g;
}
function picture(g) {
  const b=new Screen();
  drawMiniAttack(b,g.miniBoss,256,0,g);
  assert.ok(b.data.some(Boolean));
  return b.data;
}
function finish(g) {
  let hits=0;
  for(let i=0;i<300&&g.miniBoss.phase!=='recover';i++)
    if(tickMiniBoss(g,dt))hits++;
  assert.equal(g.miniBoss.phase,'recover');
  return hits;
}

for(const [biome,kinds] of Object.entries(pairs))for(const [index,kind] of kinds.entries()) {
  test('#610 · '+kind+' · committed tell, strike, defence and terrain in both directions',()=>{
    for(const dir of [-1,1]) {
      const scene=()=>fight(biome,index,dir);
      const g=scene(),m=g.miniBoss,a=m.attack;
      assert.ok(a.name&&a.hint&&a.name.length+a.hint.length<=50);
      const warning=picture(g),locked=JSON.stringify(a);
      assert.equal(tickMiniBoss(g,a.warning),false);
      assert.equal(JSON.stringify(a),locked);
      assert.equal(m.phase,'attack');
      const early=tickMiniBoss(g,a.active*.5);
      assert.notDeepEqual(picture(g),warning);
      assert.equal(Number(early)+finish(g),1);
      assert.equal(tickMiniBoss(g,.2),false);
      const counter=scene();
      if(kind==='stomp')counter.h.y-=29;
      else if(kind==='skipcap')counter.h.x+=dir*47;
      else if(kind==='prismgate')counter.h.x-=dir*21;
      else counter.h.x=512-dir*18;
      assert.deepEqual(picture(counter),warning);
      assert.equal(finish(counter),0,'escape');
      const cover=scene();
      cover.wall=true;
      assert.equal(finish(cover),0,'new wall');
      const blocked=fight(biome,index,dir,64,0,true);
      blocked.wall=false;
      assert.equal(finish(blocked),0,'demolition cannot extend the tell');
    }
  });
}

test('#610 · prediction stays inside the arena and the crystal opening is wide enough',()=>{
  for(const [biome,kinds] of Object.entries(pairs))for(const index of kinds.keys())
    for(const dir of [-1,1]) {
      const g=fight(biome,index,dir,158,180),m=g.miniBoss,a=m.attack;
      const path=a.shots.flatMap(s=>s.points).concat(a.rays.flatMap(s=>[s.p,s.q]));
      assert.ok(path.length>0,a.kind);
      for(const p of path)assert.ok(p.x>=m.arena.left&&p.x<=m.arena.right,a.kind);
      if(a.kind==='pendulum')for(const {p,q} of a.rays)
        assert.ok(Math.abs(Math.hypot(p.x-q.x,p.y-q.y)-60)<1e-8);
      if(a.kind==='prismgate') {
        assert.equal(a.rays[1].p.x-a.rays[0].p.x,42);
        g.h.x=a.rays[0].p.x+21;
        assert.equal(finish(g),0);
      }
    }
});

test('#610 · flying attacks never revive after hitting a temporary wall',()=>{
  for(const [biome,index] of [['valley',1],['mushroom',1],['jungle',0]])
    for(const dir of [-1,1]) {
      const g=fight(biome,index,dir),a=g.miniBoss.attack;
      tickMiniBoss(g,a.warning);
      g.wall=true;
      assert.equal(tickMiniBoss(g,a.active*.38),false);
      assert.ok(a.shots.some(s=>s.stopped),a.kind);
      g.wall=false;
      assert.equal(finish(g),0,a.kind);
    }
});
