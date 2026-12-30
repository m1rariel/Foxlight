import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { ground, WEST, EAST } from '../game/valley.js';
import { CELL, mine, createGrid } from '../game/grid.js';
import { baseAt, WORLD_BOTTOM, blocked, horizontal, vertical } from '../game/terrain.js';
import { renderer } from '../game/render.js';

test('Both edges keep hero and shaken camera inside the valley after resize', () => {
  const draw = renderer(), app = { mode: 'play' };
  for (const left of [true, false]) {
    const x = left ? WEST + 12 : EAST - 12;
    const g = createGame({ ...snapshot(createGame()), x, y: ground(x) });
    for (let i = 0; i < 100; i++) tick(g, STEP, { left, right: !left });
    assert.equal(g.h.x, x);
    for (const width of [512, 699, 1024]) {
      g.shake = 0.13;
      g.t = (left ? 1.5 : 0.5) * Math.PI / 127;
      draw(g, app, width, 320);
      assert.equal(app.cam, left ? WEST : EAST - width);
    }
  }
});

test('A full shaft cannot outrun the camera or drop the hero past the floor', () => {
  const draw = renderer(), app = { mode: 'play' };
  const g = createGame();
  g.h.x += CELL / 2;
  for (let y = g.h.y; y < WORLD_BOTTOM; y += CELL)
    assert.ok(mine(g.grid, g.h.x, y, 'front', baseAt).ok);
  for (let i = 0; i < 230; i++) {
    tick(g, STEP);
    assert.ok(g.h.y - g.camY <= 288 && g.h.y - g.camY >= 32);
    assert.ok(g.camY >= 0 && g.camY <= WORLD_BOTTOM - 288);
  }
  assert.equal(g.h.y, WORLD_BOTTOM);
  assert.ok(g.h.grounded && !blocked(g, g.h.x, g.h.y));
  for (const height of [288, 384]) {
    const b = draw(g, app, 512, height);
    assert.equal(height - app.viewTop, WORLD_BOTTOM);
    assert.ok(app.hits.every(hit => hit.y + hit.h <= height - 48));
    assert.ok(b.data.every(pixel => pixel >>> 24 === 255));
  }
  const reloaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(reloaded.h.y, WORLD_BOTTOM);
  assert.equal(reloaded.camY, WORLD_BOTTOM - 288);
});

test('Generated worlds stop the hero and resized camera at both banks and the floor', () => {
  const draw = renderer(), app = { mode: 'play' };
  for (const [size, width, height] of [['small',1200,500], ['medium',2400,900], ['large',4800,1800]]) {
    const base = createGame(undefined, 'fox', { seed: 754, size, generatorVersion: 2 });
    const { west, east, bottom, ground, baseAt } = base.map;
    assert.equal(east - west, width * CELL);
    assert.equal(bottom, height * CELL);
    for (const left of [true, false]) {
      const x = left ? west + 12 : east - 12;
      const edge = createGame({ ...snapshot(base), x, y: ground(x) });
      for (let i = 0; i < 80; i++) tick(edge, STEP, { left, right: !left });
      assert.equal(edge.h.x, x);
      for (const w of [512, 1024]) {
        draw(edge, app, w, 320);
        assert.equal(app.cam, left ? west : east - w);
      }
    }
    const x = west + CELL * 10 + CELL / 2;
    for (let y = bottom - CELL * 3; y < bottom; y += CELL)
      mine(base.grid, x, y, 'front', baseAt);
    const deep = createGame({ ...snapshot(base), x, y: bottom - CELL });
    for (let i = 0; i < 60; i++) tick(deep, STEP);
    assert.equal(deep.h.y, bottom);
    assert.ok(deep.h.grounded);
    draw(deep, app, 640, 384);
    assert.equal(384 - app.viewTop, bottom);
  }
});

test('#273 · landing checks only reachable rows and still catches the foot of a ramp',()=>{
  const rows=[];
  const g={grid:createGrid(),map:{top:-256,bottom:512,baseAt(x,y){
    rows.push(y);
    return y===16?'platform':null;
  }}};
  assert.equal(vertical(g,{x:8,y:4},210),16);
  assert.deepEqual(rows,[0,16]);
  assert.equal(vertical(g,{x:8,y:4},210,6,32,true),Infinity);
  for(const [slope,x] of [['slopeLeft',22],['slopeRight',-6]]){
    g.map.baseAt=(left,top)=>top===-32 && left===0?slope:null;
    // The leading edge lies barely inside the tile at its lowest end.
    const inset=slope==='slopeLeft'?-1e-8:1e-8;
    const floor=vertical(g,{x:x+inset,y:-16+1e-8},-15);
    assert.ok(Math.abs(floor+16)<1e-7);
  }
});

test('#317 · a flush wall stops movement without refining the same contact again',()=>{
  for(const edge of [-64,0,96])for(const dir of [-1,1])for(const [width,height] of [[6,32],[12,17]]){
    const wall=dir===1?edge:edge-CELL;
    let reads=0;
    const g={grid:createGrid(),map:{top:-64,bottom:512,baseAt:(x,y)=>{
      reads++;
      return x===wall && y===0?'stone':null;
    }}};
    const body={x:edge-dir*width,y:16};
    assert.equal(horizontal(g,body,body.x+dir*.8,width,height),body.x);
    assert.ok(reads<=10,'unnecessary wall probes: '+reads);
    assert.ok(mine(g.grid,wall,0,'front',g.map.baseAt).ok);
    assert.equal(horizontal(g,body,body.x+dir*.8,width,height),body.x+dir*.8);
  }
});

test('#322 · a three-cell retreat checks a clear strip once, but stops at a newly placed wall',()=>{
  for(const x of [-120.25,-48,-.01,0,24.5,160])for(const dir of [-1,1]){
    let reads=0,wall=null;
    const g={grid:createGrid(),map:{top:-64,bottom:512,baseAt:(left,y)=>{
      reads++;
      return y>=208 || (left===wall && y===192)?'stone':null;
    }}};
    const h={x,y:208},target=x+dir*3*CELL;
    assert.equal(horizontal(g,h,target),target);
    assert.ok(reads<=10,'clear strip reads: '+reads);
    wall=Math.floor((x+dir*2*CELL)/CELL)*CELL;
    assert.equal(horizontal(g,h,target),dir>0?wall-6:wall+CELL+6);
  }
});

test('#389 · flat contact ends a row but a lower ramp must not hide a higher neighbour',()=>{
  for(const first of ['stone','slopeLeft','platform']) {
    const columns=[];
    const g={grid:createGrid(),map:{top:-64,bottom:512,baseAt(x,y){
      if(y!==16)return null;
      columns.push(x);
      return x===0?first:'stone';
    }}};
    assert.equal(vertical(g,{x:16,y:8},48),16);
    assert.deepEqual(columns,first==='slopeLeft'?[0,16]:[0]);
    columns.length=0;
    assert.equal(vertical(g,{x:16,y:8},48,6,32,true),16);
    assert.deepEqual(columns,first==='stone'?[0]:[0,16]);
  }
});
