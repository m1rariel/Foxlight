import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { dashProtected, spend, recoverStamina } from '../game/vitals.js';

function scene(wall=false) {
  const g=createGame();g.slimes=[];
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208 || wall && x===544?'stone':null};
  Object.assign(g.h,{x:500,y:208,grounded:true,face:1});
  return g;
}
function run(g,n) {for(let i=0;i<n;i++)tick(g,STEP);}
test('dash travels exactly four cells over 180 ms on ground and in air with a fractional last step',()=>{
  for(const air of [false,true])for(const dt of [STEP,1/60,.03,.18]) {
    const g=scene();if(air)Object.assign(g.h,{y:144,grounded:false});
    for(let i=0;i<Math.ceil(.18/dt);i++)tick(g,dt,{dash:i===0});
    assert.ok(Math.abs(g.h.x-564)<1e-7,String(g.h.x));assert.equal(g.h.dash,0);
    assert.equal(g.h.stamina,4);assert.equal(g.h.hp,100);
  }
});
test('dash does not tunnel through a wall or grant protection during the last 60 ms',()=>{
  const g=scene(true);
  tick(g,.119,{dash:true});assert.ok(dashProtected(g.h));assert.equal(g.h.x,538);
  tick(g,.001);assert.ok(!dashProtected(g.h));assert.ok(g.h.dash>0);
  tick(g,.06);assert.equal(g.h.x,538);assert.equal(g.h.dash,0);
});
test('in-flight projectiles hit during vulnerable dash frames but not protected ones',()=>{
  for(const frame of [13,14]) {
    const g=scene();tick(g,STEP,{dash:true});run(g,frame-1);
    g.enemyShots.push({x:g.h.x+3,y:192,vx:-1,vy:0,gravity:0,life:.3,kind:'bubble'});
    tick(g,STEP);assert.equal(g.h.hp,frame===13?100:80);
  }
});
test('a save preserves delay and interval progress, a second spend restarts the delay',()=>{
  let g=scene();
  tick(g,STEP,{dash:true});run(g,60);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));g.slimes=[];
  assert.equal(g.h.dash,0);assert.equal(g.h.stamina,4);
  run(g,119);assert.equal(g.h.stamina,4);tick(g,STEP);assert.equal(g.h.stamina,5);
  assert.ok(spend(g.h,'stamina',2));run(g,140);
  g=createGame(snapshot(g));g.slimes=[];
  run(g,40);assert.equal(g.h.stamina,4);run(g,83);assert.equal(g.h.stamina,4);
  assert.ok(spend(g.h,'stamina',1));run(g,179);assert.equal(g.h.stamina,3);
  tick(g,STEP);assert.equal(g.h.stamina,4);
  run(g,84);assert.equal(g.h.stamina,5);
});
test('zero stamina refuses dash and regeneration pauses under guard',()=>{
  const g=scene();spend(g.h,'stamina',5);
  tick(g,STEP,{dash:true});assert.equal(g.h.x,500);assert.equal(g.h.stamina,0);
  g.h.guarding=true;recoverStamina(g.h,5);assert.equal(g.h.stamina,0);
  g.h.guarding=false;recoverStamina(g.h,5);assert.equal(g.h.stamina,5);
});

test('arena dash covers four cells in either direction even on fractional frames',()=>{
  for(const face of [-1,1])for(const dt of [STEP,1/60,.03,.18]){
    const g=scene();g.h.face=face;
    const s=g.expedition={portal:{biome:'jungle',color:'red'},x:0,y:0,vy:0,grounded:true};
    for(let i=0;i<Math.ceil(.18/dt);i++)tick(g,dt,{dash:i===0});
    assert.ok(Math.abs(s.x-face*64)<1e-7,JSON.stringify({dt,face,x:s.x}));
    assert.equal(g.h.dash,0);
    tick(g,dt);
    assert.ok(Math.abs(s.x-face*64)<1e-7);
  }
});
