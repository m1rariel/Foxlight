import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, toggleNoclip } from '../game/world.js';
import { blocked } from '../game/terrain.js';
import { session } from '../game/session.js';

const advance = (g,input,n=30) => {
  for (let i=0;i<n;i++) tick(g,STEP,input);
};
for (const spec of [undefined,{seed:147,size:'small',generatorVersion:7}]) {
  test('Noclip exit and reload inside rock · '+(spec?.size ?? 'valley'),()=>{
    const g=createGame(undefined,'rabbit',spec);
    const before=snapshot(g);
    toggleNoclip(g);
    advance(g,{down:true,ability:true,attack:true});
    assert.ok(blocked(g,g.h.x,g.h.y));
    advance(g,{left:true});
    assert.ok(g.h.x<before.x-70);
    const saved=snapshot(g);
    assert.deepEqual(saved.grid,before.grid);
    assert.deepEqual(saved.professions,before.professions);
    assert.equal(saved.noclip,undefined);
    const next=createGame(saved);
    assert.ok(next.used && !next.noclip && !blocked(next,next.h.x,next.h.y));
    toggleNoclip(g);
    assert.deepEqual([g.h.x,g.h.y],[next.h.x,next.h.y]);
    assert.ok(!blocked(g,g.h.x,g.h.y));
    advance(g,{down:true});
    assert.equal(g.h.y,before.y);
  });
  test('Free flight, hover, bounds and gravity · '+(spec?.size ?? 'valley'),()=>{
    const g=createGame(undefined,'fox',spec);
    toggleNoclip(g);
    const {x,y}=g.h;
    advance(g,{right:true,jump:true});
    assert.ok(Math.abs(Math.hypot(g.h.x-x,g.h.y-y)-80)<1e-6);
    const air=[g.h.x,g.h.y];
    advance(g,{});
    assert.deepEqual([g.h.x,g.h.y],air);
    toggleNoclip(g);
    advance(g,{});
    assert.ok(g.h.y>air[1]);
    toggleNoclip(g);
    Object.assign(g.h,{x:g.map.west+13,y:g.map.top+33});
    advance(g,{left:true,jump:true});
    assert.deepEqual([g.h.x,g.h.y],[g.map.west+12,g.map.top+32]);
    Object.assign(g.h,{x:g.map.east-13,y:g.map.bottom-1});
    advance(g,{right:true,down:true});
    assert.deepEqual([g.h.x,g.h.y],[g.map.east-12,g.map.bottom]);
  });
}

test('N in play, continuous W, arrows, pause, backpack and demo',()=>{
  const files=new Map();
  const p=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>p.frame(now+=60);
  const tap=k=>{p.keyDown(k);p.release(k);frame();};
  const read=()=>{p.save();return JSON.parse(files.get('foxlight.valley.v1'));};
  frame();
  tap('KeyN');
  assert.equal(p.status().noclip,false);
  tap('Enter');
  const start=read();
  tap('KeyN');
  assert.equal(p.status().noclip,true);
  p.keyDown('KeyW');
  frame();frame();frame();
  p.release('KeyW');
  const up=read();
  assert.ok(up.y<start.y-45);
  p.keyDown('ArrowRight');
  frame();frame();
  p.release('ArrowRight');
  assert.ok(read().x>up.x+28);
  tap('KeyN');
  assert.equal(p.status().noclip,false);
  for(const key of ['Escape','KeyB','KeyV']) {
    tap(key);
    tap('KeyN');
    assert.equal(p.status().noclip,false);
    if(key==='KeyV') assert.ok(p.status().demo);
    tap('Escape');
    assert.equal(p.status().mode,'play');
  }
});
