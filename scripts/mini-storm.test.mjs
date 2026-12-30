import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { createGrid } from '../game/grid.js';
import { createMiniBoss, tickMiniBoss, drawMiniAttack } from '../game/mini-boss.js';
import { plan } from '../game/mini-storm.js';

const dt=1/120;
const cases=[
  ['desert','mandibles',42,-24],
  ['desert','sirocco',88,-25],
  ['frost','icicles',86,64],
  ['frost','rime',47,-20],
  ['depths','cinders',62,62,true],
  ['depths','magma',112,65],
  ['sky','skim',72,72,true],
  ['sky','quills',87,-25,false,{still:1}],
];

function scene(biome,dir,d,habits,wall) {
  const g={grid:createGrid(),map:{west:0,east:1024,top:0,bottom:512,ground:()=>208,
    baseAt:(x,y)=>y>=208 || (g.wall && x>=g.wall && x<g.wall+16)?'stone':null},
    h:{x:512+dir*d,y:208,hp:100,grounded:true}};
  const m=g.miniBoss=createMiniBoss(g,{biome,x:512,y:208,offset:0});
  g.wall=wall;
  m.time=.24;
  m.read={turn:1,last:'native',vx:0,still:0,air:0,pressure:0,miss:false,
    x:g.h.x,hp:m.hp,stride:0,walking:false,facing:dir,...habits};
  assert.equal(tickMiniBoss(g,dt),false);
  assert.equal(m.phase,'warning');
  return g;
}

function frame(g) {
  const b=new Screen();
  drawMiniAttack(b,g.miniBoss,256,0,g);
  assert.ok(b.data.some(Boolean));
  return b.data;
}

for(const [biome,kind,d,escape,jump,habits] of cases) {
  test(kind+': committed warning, strike, escape and new cover, both directions',()=>{
    for(const dir of [-1,1]) for(const trial of ['hit','escape','wall']) {
      const g=scene(biome,dir,d,habits),m=g.miniBoss,a=m.attack;
      assert.equal(a.kind,kind);
      assert.ok(a.name && a.hint && a.name.length+a.hint.length<=50);
      assert.ok(a.warning>=.46 && a.warning<=1 && a.active>=.18 && a.active<=1 && a.recovery>=.4 && a.recovery<=1);
      assert.equal(Boolean(a.melee),['mandibles','skim'].includes(kind));
      const warning=frame(g),frozen=JSON.stringify(a);
      if(trial==='escape') g.h.x=512+dir*escape;
      if(trial==='wall') g.wall=dir>0?528:480;
      assert.deepEqual(frame(g),warning);
      for(let i=0;i<130 && m.phase==='warning';i++) assert.equal(tickMiniBoss(g,dt),false);
      assert.equal(m.phase,'attack');
      assert.equal(JSON.stringify(a),frozen);
      let hits=0;
      for(let i=0;i<130 && m.phase==='attack';i++) {
        if(trial==='escape' && jump) {
          const seconds=i*dt;
          g.h.y=208-Math.max(0,282*seconds-348*seconds**2);
        }
        if(tickMiniBoss(g,dt)) hits++;
        if(i===12 && trial==='hit') assert.notDeepEqual(frame(g),warning);
      }
      assert.equal(m.phase,'recover');
      assert.equal(hits,trial==='hit'?1:0,trial+' dir '+dir);
      assert.equal(m.read.miss,trial!=='hit');
      assert.equal(m.read.last,kind);
      assert.equal(tickMiniBoss(g,dt),false);
      assert.deepEqual(JSON.parse(JSON.stringify(m.attack)),m.attack);
    }
  });
}

test('pre-existing cover clips committed geometry even after removal',()=>{
  for(const [biome,kind,d,,,habits] of cases) {
    const g=scene(biome,1,d,habits,528),m=g.miniBoss;
    assert.equal(m.attack.kind,kind);
    const warning=frame(g);
    delete g.wall;
    assert.deepEqual(frame(g),warning);
    assert.equal(tickMiniBoss(g,m.attack.warning+m.attack.active+.02),false,kind);
  }
});

test('a late return to the marked path is caught by the returning vortex',()=>{
  const g=scene('desert',1,88),m=g.miniBoss;
  g.h.x=480;
  assert.equal(tickMiniBoss(g,m.attack.warning+m.attack.active*.51),false);
  g.h.x=600;
  assert.equal(tickMiniBoss(g,m.attack.active*.49),true);
});

test('planning reacts to habits, never repeats a move and keeps a flank through a crossing',()=>{
  for(const [biome,kind,d,,,habits] of cases) {
    const {miniBoss:m,h}=scene(biome,1,d,habits);
    const read={...m.read,last:kind};
    assert.notEqual(plan(m,h,read).kind,kind);
    assert.equal(plan(m,h,{...read,turn:0}).kind,'native');
    for(const dir of [-1,1]) {
      const action=plan(m,{x:dir>0?m.arena.right:m.arena.left},{...read,vx:dir*210});
      assert.ok(action.goal>=m.arena.left && action.goal<=m.arena.right && action.speed>0);
    }
  }
  const {miniBoss:m,h}=scene('sky',1,72);
  const read={...m.read,miss:true,facing:1};
  assert.equal(plan(m,h,read).kind,'skim');
  assert.equal(plan(m,h,{...read,air:.65}).kind,'quills');
  const goal=plan(m,h,read).goal;
  assert.ok(goal>h.x);
  m.x=h.x+6;m.dir=-1;
  assert.equal(plan(m,h,read).goal,goal);
});
