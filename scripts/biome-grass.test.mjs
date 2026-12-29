import test from 'node:test';
import assert from 'node:assert/strict';
import { CELL, createGrid, mine, place } from '../game/grid.js';
import { drawFlora, floraAt } from '../game/flora.js';
import { createGame, snapshot } from '../game/world.js';
import { drawTerrain } from '../game/grid-art.js';
import { Screen, c } from '../game/art.js';

const ordinaryGrass = new Set(['548449','80aa58']);
const regional = ['mushroom','frost','desert'];

test('the painted rim survives the flora pass at both camera positions',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
  g.clock=840;
  for(const [x,y,color] of [[-8992,144,'dcffff'],[-3280,208,'e1aecf'],[4192,224,'ffeda1']]) {
    for(const shift of [0,13]) {
      const b=new Screen(256,160), cam=x-128+shift;
      b.offsetY=64-y;
      drawTerrain(b,g,cam);
      const start=64*b.w+x-cam;
      const rim=b.data.slice(start,start+CELL);
      assert.ok(rim.includes(c(color)));
      drawFlora(b,g,cam);
      assert.deepEqual(b.data.slice(start,start+CELL),rim);
    }
  }
});

function strokes(g,cam=0,offsetY=0,w=512,h=192) {
  const out=[];
  drawFlora({w,h,offsetY,r(x,y,width,height,color) {
    out.push({x:x+cam,y,w:width,h:height,color});
  }},g,cam);
  return out;
}

function plot(biomeAt) {
  return {
    grid:createGrid(),clock:84,mapSpec:{seed:0,generatorVersion:7},
    map:{west:-256,east:512,top:0,bottom:256,ground:()=>64,biomeAt,
      baseAt:(x,y,layer)=>layer==='front' && y>=64 && y<96?'dirt':null},
  };
}

test('mature grass leaves the native fungal, snow and sand rims uncovered',()=>{
  for (const biome of regional) {
    const g=plot(()=>biome);
    assert.ok(floraAt(g,0,64).grass,'soil growth still follows #74');
    const before=JSON.stringify(g.grid);
    for (const clock of [0,12,84,86400]) {
      g.clock=clock;
      assert.equal(strokes(g).filter(s=>ordinaryGrass.has(s.color)).length,0,`${biome}, age ${clock}`);
    }
    assert.equal(JSON.stringify(g.grid),before,'drawing never edits terrain');
  }
});

test('the cell biome controls rims at biome joins and edited ledges',()=>{
  for (const biome of regional) {
    const g=plot(x=>x<0?'valley':biome);
    // Leave an exposed lower ledge, a gap and an ordinary stone block.
    mine(g.grid,128,64,'front',g.map.baseAt);
    mine(g.grid,144,64,'front',g.map.baseAt);
    mine(g.grid,144,80,'front',g.map.baseAt);
    mine(g.grid,160,64,'front',g.map.baseAt);
    place(g.grid,160,64,'stone','front',g.map.baseAt);
    const green=strokes(g,-128).filter(s=>ordinaryGrass.has(s.color));
    assert.ok(green.length>0,'valley keeps its blades');
    assert.ok(green.every(s=>s.x+s.w<=0),'green stops at the exact regional cell boundary');
    assert.ok(floraAt(g,128,80).grass,'newly exposed regional ledge retains soil growth');
    assert.equal(floraAt(g,144,80).grass,false);
    assert.equal(floraAt(g,160,64).grass,false);
  }
});

test('valley growth and legacy maps keep ordinary grass; moss and vines remain separate',()=>{
  for (const biomeAt of [undefined,()=> 'valley']) {
    const g=plot(biomeAt);
    g.clock=0;
    assert.equal(floraAt(g,16,64).grass,false);
    assert.equal(strokes(g).some(s=>s.x===16 && s.color==='548449'),false);
    g.clock=12;
    assert.equal(floraAt(g,16,64).grass,true);
    assert.ok(strokes(g).some(s=>s.x===16 && s.color==='548449'));
  }
  const g=plot(()=> 'mushroom');
  mine(g.grid,0,80,'front',g.map.baseAt);
  g.water={cells:new Map([['-16,64',[-16,64]]])};
  const drawn=strokes(g);
  assert.ok(drawn.some(s=>s.color==='43896b'),'wet moss is still drawn');
  assert.ok(drawn.some(s=>s.color==='49794b'),'hanging vine is still drawn');
  assert.ok(drawn.every(s=>!ordinaryGrass.has(s.color)));
});

test('camera motion translates the same cell decoration at horizontal and vertical edges',()=>{
  const g=plot(x=>x<0?'valley':'mushroom');
  const a=strokes(g,-97,-47,256,96);
  const b=strokes(g,-94.5,-49.5,256,96);
  const shared=s=>s.x>=-80 && s.x+s.w<150 && s.y>=50 && s.y+s.h<128;
  assert.deepEqual(a.filter(shared),b.filter(shared));
  assert.ok(a.filter(shared).some(s=>ordinaryGrass.has(s.color)));
  assert.ok(a.filter(shared).filter(s=>ordinaryGrass.has(s.color)).every(s=>s.x+s.w<=0));
});

test('generated regional rims stay clear after world growth and save reload on nine maps',()=>{
  const examples={};
  for (const seed of [0,42,147]) for (const size of ['small','medium','large']) {
    const g=createGame(undefined,'fox',{seed,size,generatorVersion:7});
    g.clock=840;
    const found={};
    for(let x=g.map.west;x<g.map.east;x+=CELL) {
      const y=g.map.ground(x), biome=g.map.biomeAt(x,y);
      if(regional.includes(biome) && !found[biome] && x>=g.map.west+256 &&
          g.map.biomeAt(x-128,y)===biome && g.map.biomeAt(x+128,y)===biome &&
          floraAt(g,x,y).grass) found[biome]={x,y};
      if(Object.keys(found).length===3) break;
    }
    for(const biome of regional) assert.ok(found[biome],`${seed}/${size}: ${biome} has mature soil`);
    const saved=snapshot(g), restored=createGame(saved);
    for(const [biome,{x,y}] of Object.entries(found)) {
      const before=strokes(g,x,-y+48,16,96);
      const after=strokes(restored,x,-y+48,16,96);
      assert.ok(before.every(s=>!ordinaryGrass.has(s.color)),`${seed}/${size}/${biome}`);
      assert.deepEqual(after,before,`${seed}/${size}/${biome}: reload`);
      assert.deepEqual(floraAt(restored,x,y),floraAt(g,x,y));
    }
    assert.deepEqual(snapshot(g),saved,'decoration does not change the save');
    if(seed===42 && size==='small') Object.assign(examples,found);
  }
  console.log('Regional rim checks: v7 small seed=42 clock=840',JSON.stringify(examples));
});
