import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, STEP, hop} from '../game/world.js';
import {place, mine} from '../game/grid.js';
import {blocked, solid} from '../game/terrain.js';

function setup() {
  const g = createGame(), m = g.slimes[2];
  g.slimes = [m];
  Object.assign(m, {phase:0, grounded:true, y:208, vy:0});
  Object.assign(g.h, {x:436, y:g.map.ground(436), inv:100});
  return {g,m};
}

function advance(g,m,seconds) {
  for (let i=0; i<Math.round(seconds/STEP); i++) {
    tick(g,STEP);
    assert.equal(blocked(g,m.x,m.y-hop(m),12,17),false);
  }
}

test('A wall blocks pursuit until the upper block is mined, then the slime hops over the step',()=>{
  const {g,m} = setup();
  for (const y of [192,176])
    assert.ok(place(g.grid,384,y,'stone','front',g.map.baseAt).ok);
  advance(g,m,1.8);
  const stopped = m.x;
  advance(g,m,1.2);
  assert.ok(m.grounded && !m.attacking && !m.warning);
  assert.equal(m.x,stopped);
  assert.ok(m.x+12<=384);
  advance(g,m,0.6);
  assert.ok(mine(g.grid,384,176,'front',g.map.baseAt).ok);
  advance(g,m,3.6);
  assert.ok(m.x-12>=400);
});

for (const dir of [-1,1]) {
  test('Pursuit climbs two single steps, direction '+dir,()=>{
    const {g,m} = setup();
    Object.assign(g.h,{x:354+dir*65,y:176});
    for (let i=0;i<4;i++) {
      const x = dir>0 ? 384+i*16 : 320-i*16;
      for (const y of i===0 ? [192] : [192,176])
        if (!solid(g,x,y)) assert.ok(place(g.grid,x,y,'stone','front',g.map.baseAt).ok);
    }
    advance(g,m,1.8);
    assert.equal(m.y-hop(m),192);
    advance(g,m,1.8);
    assert.equal(m.y-hop(m),176);
    assert.ok(Math.abs(g.h.x-m.x)<18);
  });
}
