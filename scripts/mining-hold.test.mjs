import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { miningTargets, miningHold } from '../game/mining-hold.js';
import { editBlock } from '../game/terrain.js';
import { session } from '../game/session.js';
import { addStock, stockRoom } from '../game/inventory.js';
import { renderer } from '../game/render.js';
import { c } from '../game/art.js';

function scene(cells) {
  const g = createGame();
  Object.assign(g.h, { x: 8, y: 120, tool: 1 });
  g.map = { ...g.map, baseAt(x, y, layer) {
    return layer === 'back' || cells.some(([u, v]) => u === x && v === y) ? 'stone' : null;
  } };
  return g;
}

test('Sector selects nearest accessible pair horizontally, vertically and diagonally', () => {
  for (const [cursor, cells, expected] of [
    [{ x: 100, y: 104 }, [[16,96],[16,80],[32,96]], [{x:16,y:96},{x:16,y:80}]],
    [{ x: 8, y: 180 }, [[0,112],[16,112],[0,128]], [{x:0,y:112},{x:16,y:112}]],
    [{ x: 100, y: 196 }, [[16,96],[0,112],[16,112]], [{x:0,y:112},{x:16,y:96}]],
  ]) assert.deepEqual(miningTargets(scene(cells), cursor), expected);
});

test('Zero direction, other tools, full reserves, protected blocks and range cannot yield targets', () => {
  const g = scene([[16,96],[64,96]]);
  assert.deepEqual(miningTargets(g,{x:8,y:104}),[]);
  assert.deepEqual(miningTargets(g,{x:NaN,y:104}),[]);
  g.h.tool = 2;
  assert.deepEqual(miningTargets(g,{x:100,y:104}),[]);
  g.h.tool = 1;
  g.chests = [{x:24,y:96}];
  assert.deepEqual(miningTargets(g,{x:100,y:104}),[]);
  g.chests = [];
  addStock(g,'wood',stockRoom(g,'wood'));
  assert.deepEqual(miningTargets(g,{x:100,y:104}),[]);
});

test('Pair advances sequentially, rechecks sight, updates direction and stops on release or tool change', () => {
  const g = scene([[16,96],[32,96],[-16,96]]), hold = miningHold();
  const right = {x:100,y:104};
  hold.start(0,g.quickSlot);
  assert.equal(hold.next(g,right,0.1),null);
  assert.deepEqual(hold.next(g,right,0.21),{x:16,y:96});
  assert.ok(editBlock(g,{x:16,y:96}));
  assert.deepEqual(hold.next(g,right,0.01),{x:32,y:96});
  assert.ok(editBlock(g,{x:32,y:96}));
  assert.deepEqual(hold.next(g,{x:-100,y:104},0.01),{x:-16,y:96});
  hold.stop(0);
  assert.equal(hold.next(g,right,1),null);
  hold.start(0,g.quickSlot);
  g.h.tool = 0;
  assert.equal(hold.next(g,right,1),null);
  g.h.tool = 1;
  assert.equal(hold.next(g,right,1),null);
});

test('Movement refreshes the pair; blocked queued cells and empty sectors are harmless', () => {
  const g = scene([[16,96],[16,80],[32,96]]), hold = miningHold();
  hold.start(0,g.quickSlot);
  assert.deepEqual(hold.next(g,{x:100,y:104},1),{x:16,y:96});
  g.h.x = 24;
  assert.deepEqual(hold.next(g,{x:100,y:104},1),{x:32,y:96});
  assert.deepEqual(miningTargets(scene([]),{x:100,y:104}),[]);
  const one = scene([[16,96],[32,96]]);
  assert.deepEqual(miningTargets(one,{x:100,y:104}),[{x:16,y:96}]);
  const changed = miningHold();
  changed.start(0,one.quickSlot);
  assert.deepEqual(changed.next(one,{x:100,y:104},1),{x:16,y:96});
  one.chests = [{x:24,y:96}];
  assert.equal(changed.next(one,{x:100,y:104},1),null);
  assert.equal(one.bag[1],0);
});

function launch(data = { ...snapshot(createGame()), x:264, y:208 }) {
  const files = new Map([['foxlight.valley.v1', JSON.stringify(data)]]);
  const play = session({ storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}},fullscreen(){} });
  let now=1;
  const frame=()=>play.frame(now+=80,512,288);
  const advance=(n=12)=>{for(let i=0;i<n;i++)frame();};
  const read=()=>{play.save();return JSON.parse(files.get('foxlight.valley.v1'));};
  frame();play.keyDown('Digit2');play.release('Digit2');frame();
  return {play,frame,advance,read};
}

test('Session short click leaves the block intact; held click continues through successive targets', () => {
  const click=launch();
  click.play.pointerDown(0,256,216,false,false);
  click.play.release(0);click.advance(30);
  assert.equal(click.read().dirt,0);
  const held=launch();
  held.play.pointerDown(0,256,280,false,false);
  held.advance(60);
  held.play.release(0);held.advance();
  const saved=held.read();
  assert.ok(saved.dirt + saved.bag[1] > 2);
  assert.ok(saved.y > 208);
  held.advance(20);
  assert.deepEqual(held.read().grid,saved.grid);
  const reload=launch(saved);reload.advance(20);
  assert.deepEqual(reload.read().grid,saved.grid);
});

for (const stop of ['blur','pause','pack','tool','wheel','leave']) test('Session hold stops on '+stop,()=>{
  const p=launch();
  p.play.pointerDown(0,256,280,false,false);
  p.advance(15);
  if(stop==='blur')p.play.blur();
  if(stop==='pause')p.play.keyDown('Escape');
  if(stop==='pack')p.play.keyDown('KeyB');
  if(stop==='tool')p.play.keyDown('Digit1');
  if(stop==='wheel')p.play.wheel(1);
  if(stop==='leave')p.play.point(-1,-1);
  if(['blur','pause','pack'].includes(stop)) {p.play.keyDown('Escape');p.frame();}
  p.advance();
  const before=p.read();p.advance(20);
  assert.deepEqual(p.read().grid,before.grid);
  p.play.keyDown('Digit2');p.frame();p.advance(20);
  assert.deepEqual(p.read().grid,before.grid);
});

test('Switching away and back before contact cancels the old pick strike',()=>{
  const p=launch();
  p.play.pointerDown(0,256,216,false,false);p.frame();
  p.play.keyDown('Digit1');p.play.keyDown('Digit2');p.advance(20);
  assert.equal(p.read().dirt,0);
});

test('Held mining highlights its accessible action target instead of the distant cursor',()=>{
  const g=createGame({...snapshot(createGame()),x:264,y:208});
  g.h.tool=1;
  const app={mode:'play',px:256,py:280,miningTarget:{x:256,y:208}};
  const draw=renderer();
  let screen=draw(g,app,512,288);
  const pixel=()=>screen.data[Math.round(208+app.viewTop)*512+Math.round(256-app.cam)];
  assert.equal(pixel(),c('d5f39a'));
  app.miningTarget=null;
  screen=draw(g,app,512,288);
  assert.notEqual(pixel(),c('d5f39a'));
});

for(const stop of ['release','leave']) test('Auto swing stops before first contact on '+stop,()=>{
  const p=launch();
  p.play.pointerDown(0,256,280,false,false);
  p.advance(4);
  const before=p.read();
  assert.equal(before.dirt,0);
  if(stop==='leave')p.play.point(-1,-1);
  else p.play.release(0);
  p.advance();
  assert.deepEqual(p.read().grid,before.grid);
  assert.equal(p.read().dirt,0);
});

test('#579 · releasing between strikes discards progress, even after another key release',()=>{
  const p=launch();
  p.play.pointerDown(0,256,216,false,false);
  p.advance(5);
  p.play.release('KeyA');
  p.advance(4);
  p.play.release(0);
  p.advance(12);
  assert.equal(p.read().dirt,0);
  p.play.pointerDown(0,256,216,false,false);
  p.advance(6);
  assert.equal(p.read().dirt,0);
  p.advance(5);
  p.play.release(0);
  p.advance(12);
  assert.equal(p.read().dirt,1);
});
