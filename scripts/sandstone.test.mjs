import { paintStrata } from '../game/cave-art.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { landscapeAt } from '../game/biomes.js';
import { drawTerrain } from '../game/grid-art.js';
import { createGame, snapshot } from '../game/world.js';
import { act, at, reload } from './route-actions.mjs';

const world = (seed, size, generatorVersion=6) => createGame(undefined,'cat',{seed,size,generatorVersion});
const scene = (g,x,y,w,h) => {
  const b = new Screen(w,h);
  b.offsetY = -y;
  drawTerrain(b,g,x);
  return b;
};

test('Sandstone follows the desert footprint and gives way to crystal before the depths', () => {
  for (const version of [3,4,5,6]) for (const seed of [0,147,876,999999]) {
    const g = world(seed,'small',version);
    let x = 1664;
    while (x < g.map.east && g.map.biomeAt(x,0)!=='desert') x+=16;
    assert.ok(x<g.map.east);
    for (const u of [x,x+144,g.map.east-16]) {
      assert.equal(landscapeAt(g,u,g.map.ground(u)),'desert');
      assert.equal(landscapeAt(g,u,416),version>=4?'sandstone':'crystal');
      assert.equal(g.map.biomeAt(u,416),'crystal');
      assert.equal(landscapeAt(g,u,1200),'crystal');
      assert.equal(landscapeAt(g,u,1632),'depths');
    }
    assert.equal(landscapeAt(g,x-1,640),'crystal');
    assert.equal(landscapeAt(g,-8648,640),'frost');
  }
});

test('Dig down through sandstone, enter a natural hall, reload, mine and continue on every size', () => {
  for (const [size,seed,x,floor] of [
    ['small',147,7000,848], ['small',876,8264,832],
    ['medium',147,4472,736], ['medium',876,7352,960],
    ['large',147,6664,752], ['large',876,6584,800],
  ]) {
    const initial = world(seed,size);
    let g = createGame({...snapshot(initial),x,y:initial.map.ground(x)});
    assert.equal(landscapeAt(g,x,g.h.y),'desert');
    for (let i=0;i<60 && g.h.y<floor;i++) act(g,x,g.h.y);
    assert.equal(g.h.y,floor);
    assert.equal(landscapeAt(g,x,floor),'sandstone');
    assert.equal(g.map.baseAt(x,floor-48,'front'),null);
    assert.ok(g.h.grounded && g.h.hp>0);
    const image = scene(g,x-128,floor-96,256,160);
    g = reload(g);
    assert.deepEqual(scene(g,x-128,floor-96,256,160).data,image.data);
    const material = at(g,x,floor);
    const count = () => material==='stone' ? g.bag[1] : g.ore;
    const before = count();
    act(g,x,floor);
    g = reload(g);
    assert.equal(count(),before+1);
    assert.equal(at(g,x,floor),null);
    assert.equal(g.h.y,floor+16);
    act(g,x,g.h.y);
  }
});

test('Sandstone vaults, lights and both transition axes stay aligned during camera motion', () => {
  const g = world(147,'small');
  for (const [x,y] of [[7000,848],[3720,1136],[4584,1056],[7000,416]]) {
    const wide = scene(g,x-256,y-144,512,288);
    const inset = scene(g,x-163,y-59,320,160);
    for (let row=0;row<inset.h;row++) {
      const i = (row+85)*wide.w+93;
      assert.deepEqual(inset.data.subarray(row*inset.w,(row+1)*inset.w),wide.data.subarray(i,i+inset.w));
    }
  }
});

test('A narrow sandstone tip between four crystal corners still affects the blended rock', () => {
  for (const [seed,x,y] of [[0,3408,1152],[876,4064,1168]]) {
    const g = world(seed,'small');
    const draw = game => {
      const b = new Screen(16,16);
      b.offsetY = -y;
      paintStrata(b,game,'crystal',0,x,y,'stone','stone',()=>true,[],[]);
      return b.data;
    };
    for (const i of [-80,80]) for (const j of [-80,80])
      assert.equal(landscapeAt(g,x+i,y+j),'crystal');
    const plain = {...g,map:{...g.map,biomeAt:()=> 'crystal'}};
    const plainRock = draw(plain);
    assert.ok(draw(g).some((pixel,i)=>pixel!==plainRock[i]));
  }
});
