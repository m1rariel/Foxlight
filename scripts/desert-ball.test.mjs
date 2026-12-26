import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame,tick,STEP,snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { place } from '../game/grid.js';
import { rollBall, tickBalls } from '../game/desert-ball.js';
import { renderer } from '../game/render.js';

function arena(ground=()=>208) {
  const g=createGame();
  g.map={...g.map,ground,baseAt:(x,y)=>y>=ground(x)?'stone':null};
  g.slimes=[];
  Object.assign(g.h,{x:810,y:ground(810),grounded:true,face:-1});
  return g;
}
function run(g,n,input={}) {
  for(let i=0;i<n;i++) tick(g,STEP,input);
}

test('the same ball slows up a step and accelerates down, mirrored in both directions',()=>{
  for(const dir of [-1,1]) for(const slope of [-16,0,16]) {
    const g=arena(x=>208+((dir>0?x>=640:x<640)?slope:0));
    const ball=rollBall(g,{x:640-dir*48,y:208},dir,false);
    const initial=Math.abs(ball.vx);
    tickBalls(g,.7,()=>assert.fail('unexpected impact'));
    assert.equal(g.balls.length,1);
    assert.ok((ball.x-640)*dir>0);
    assert.equal(ball.y,208+slope);
    assert.equal(Math.sign(Math.abs(ball.vx)-initial),Math.sign(slope));
    assert.equal(Math.sign(ball.angle),dir);
  }
});

test('a built wall shatters the ball toward the near side only, without mining blocks',()=>{
  const draw=renderer();
  for(const protectedSide of [false,true]) {
    const g=arena();
    for(const y of [192,176,160])assert.ok(place(g.grid,688,y,'stone','front',g.map.baseAt).ok);
    const grid=JSON.stringify(snapshot(g).grid);
    g.h.x=protectedSide?710:640;
    rollBall(g,{x:638,y:208},1,true);
    run(g,22);assert.equal(g.balls.length,0);
    assert.equal(g.enemyShots.length,3);
    assert.ok(g.enemyShots.every(s=>s.kind==='shard' && s.vx<0));
    draw(g,{mode:'play',px:-1,py:-1});
    run(g,100);
    assert.equal(g.h.hp,protectedSide?100:80);
    assert.equal(g.enemyShots.length,0);
    assert.equal(JSON.stringify(snapshot(g).grid),grid);
  }
});

test('a sword cannot stop a launched scarab ball, a timed jump clears it',()=>{
  for(const jump of [false,true]) {
    const g=arena(),m=creature('scarab',620,208,'desert');
    g.slimes=[m];g.h.x=704;
    for(let i=0;i<200 && !g.balls.length;i++)tick(g,STEP);
    assert.equal(g.balls.length,1);
    renderer()(g,{mode:'play',px:-1,py:-1});
    run(g,8);
    tick(g,STEP,{jump,slash:!jump});
    run(g,14,{slash:!jump});
    if(!jump)assert.ok(g.h.action && g.balls[0].vx>0);
    run(g,48);
    assert.equal(g.h.hp,jump?100:60);
    if(jump)assert.ok(g.balls[0].x>g.h.x);
  }
});

test('a released ball outlives its source, expires on entering protected ground and cannot survive reload',()=>{
  const g=arena();
  g.h.x=250;
  rollBall(g,{x:348,y:208},-1,false);
  assert.deepEqual(createGame(snapshot(g)).balls,[]);
  run(g,25);assert.equal(g.balls.length,1);
  run(g,80);assert.equal(g.balls.length,0);
  assert.equal(g.h.hp,100);assert.equal(g.enemyShots.length,0);
});
