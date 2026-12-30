import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { createGrid } from '../game/grid.js';
import { createMiniBoss, tickMiniBoss, drawMiniAttack } from '../game/mini-boss.js';
import { pairs } from '../game/mini-tempest.js';

const dt=1/120;
function scene(biome,index,dir,d,cover=false,vx=0) {
  const g={grid:createGrid(),map:{west:0,east:1024,top:0,bottom:512,ground:()=>208,
    baseAt:(x,y)=>y>=208 || (g.cover && x>=g.wall && x<g.wall+16)?'stone':null},
    h:{x:512+dir*d,y:208,hp:100,grounded:true}};
  const m=g.miniBoss=createMiniBoss(g,{biome,x:512,y:208,offset:0});
  g.cover=cover;g.wall=dir>0?528:480;
  m.time=.24;
  m.read={turn:2,nextSignature:index,last:'native',vx,still:0,air:0,pressure:0,miss:false,
    x:g.h.x,hp:m.hp,stride:0,walking:false,facing:dir};
  assert.equal(tickMiniBoss(g,dt),false);
  assert.equal(m.phase,'warning');
  assert.equal(m.attack.kind,pairs[biome][index]);
  return g;
}

function frame(g) {
  const b=new Screen();
  drawMiniAttack(b,g.miniBoss,256,0,g);
  assert.ok(b.data.some(Boolean));
  return b.data;
}

for(const [biome,moves] of Object.entries(pairs)) for(const [index,kind] of moves.entries()) {
  test(kind+': committed tell, counterplay, early and late cover on both flanks',()=>{
    for(const dir of [-1,1]) for(const trial of ['hit','escape','wall','removed']) {
      const d=kind==='wingbeat'?50:86;
      const g=scene(biome,index,dir,d,trial==='removed'),m=g.miniBoss,a=m.attack;
      assert.ok(a.name && a.hint && a.name.length+a.hint.length<=50);
      assert.equal(a.melee,kind==='wingbeat');
      const warning=frame(g),frozen=JSON.stringify(a);
      if(trial==='escape') {
        if(kind==='dunes') g.h.x=512+dir*(d-30);
        else if(kind==='wingbeat') g.h.x=512+dir*94;
        else if(kind!=='icewheel' && kind!=='sandbed') g.h.x=512-dir*42;
      }
      g.cover=trial==='wall';
      assert.deepEqual(frame(g),warning);
      assert.equal(tickMiniBoss(g,a.warning),false);
      assert.equal(m.phase,'attack');
      assert.equal(JSON.stringify(a),frozen);
      let hits=0;
      for(let i=0;i<130 && m.phase==='attack';i++) {
        if(trial==='escape' && ['icewheel','sandbed'].includes(kind)) {
          const s=i*dt+(kind==='sandbed'?.13:0);
          g.h.y=208-Math.max(0,282*s-348*s*s);
        }
        if(tickMiniBoss(g,dt)) hits++;
        if(i===12 && trial==='hit') assert.notDeepEqual(frame(g),warning);
      }
      assert.equal(m.phase,'recover');
      assert.equal(hits,trial==='hit'?1:0,trial+' dir '+dir);
      assert.equal(m.read.miss,trial!=='hit');
      assert.equal(m.read.last,kind);
      assert.equal(m.read.nextSignature,null);
      assert.deepEqual(JSON.parse(JSON.stringify(a)),a);
    }
  });
}

test('forecasts and swept strokes stay within arena, including an outward sprint',()=>{
  for(const [biome,moves] of Object.entries(pairs)) for(const index of moves.keys()) for(const dir of [-1,1]) {
    const g=scene(biome,index,dir,159,false,dir*210),m=g.miniBoss,a=m.attack;
    for(const {p,q} of a.shot?[a.shot]:a.points) for(const {x} of [p,q]) {
      assert.ok(x>=m.arena.left && x<=m.arena.right,a.kind);
    }
    if(a.kind==='wingbeat') assert.equal(a.melee,false);
    assert.ok(tickMiniBoss(g,a.warning+a.active+.02),a.kind);
  }
});

test('projectiles cannot resume after hitting temporary cover',()=>{
  for(const biome of ['frost','sky']) {
    const g=scene(biome,1,1,120),m=g.miniBoss,a=m.attack;
    g.cover=true;
    assert.equal(tickMiniBoss(g,a.warning+a.active*.45),false);
    assert.equal(a.shot.dead,true);
    g.cover=false;
    assert.equal(tickMiniBoss(g,a.active*.56),false);
  }
});

test('a runner turning in a corner can still use the gap between dunes',()=>{
  for(const dir of [-1,1]) {
    const g=scene('desert',1,dir,156,false,-dir*50),a=g.miniBoss.attack;
    const crests=a.points.filter(s=>s.lo===0);
    assert.equal(crests.length,2);
    g.h.x=(crests[0].p.x+crests[1].p.x)/2;
    assert.equal(tickMiniBoss(g,a.warning+a.active+.02),false);
  }
});

test('#610 · the first contact of the crescent overlaps a painted blade pixel',()=>{
  for(const dir of [-1,1]) for(const feet of [180,208]) {
    const g=scene('sky',1,dir,86),m=g.miniBoss;
    g.h.y=feet;
    tickMiniBoss(g,m.attack.warning);
    while(m.phase==='attack' && !tickMiniBoss(g,dt)) {}
    assert.ok(m.hit);
    const b=new Screen();
    drawMiniAttack(b,m,256,0,g);
    let contact=false;
    for(let y=feet-32;y<=feet;y++)for(let dx=-6;dx<=6;dx++)
      if(b.data[y*b.w+g.h.x+dx-256])contact=true;
    assert.ok(contact,'blade at '+feet+' dir '+dir);
  }
});
