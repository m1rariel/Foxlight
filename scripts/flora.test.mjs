import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, CELL, mine, place } from '../game/grid.js';
import { generateMap } from '../game/generator.js';
import { floraAt, cloudPlatforms, cloudFloor, drawFlora } from '../game/flora.js';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { loadWater, flow } from '../game/water.js';

function plot() {
  const g={grid:createGrid(),clock:0,mapSpec:{seed:0,generatorVersion:7}};
  g.map={west:-160,east:320,top:-640,bottom:320,ground:()=>64,
    baseAt:(x,y,layer)=>layer==='front' && y===64 ? (x===64?'stone':'dirt') : null};
  return g;
}

test('grass spreads through adjacent exposed dirt over world time, never rock or a gap',()=>{
  const g=plot();
  assert.equal(floraAt(g,0,64).grass,true);
  assert.equal(floraAt(g,16,64).grass,false);
  g.clock=12;
  assert.equal(floraAt(g,16,64).grass,true);
  assert.equal(floraAt(g,32,64).grass,false);
  g.clock=100;
  assert.equal(floraAt(g,48,64).grass,true);
  assert.equal(floraAt(g,64,64).grass,false);
  g.clock=24;
  assert.equal(floraAt(g,80,64).grass,false);
  mine(g.grid,16,64,'front',g.map.baseAt);
  assert.equal(floraAt(g,32,64).grass,false);
  place(g.grid,0,48,'stone','front',g.map.baseAt);
  assert.equal(floraAt(g,0,64).grass,false);
});

test('moss requires adjacent water; vines descend from dirt and stop at obstacles',()=>{
  const g=plot();
  assert.equal(floraAt(g,0,64).moss,false);
  g.water={cells:new Map([['-16,64',[-16,64]]])};
  assert.equal(floraAt(g,0,64).moss,true);
  assert.equal(floraAt(g,32,64).moss,false);
  assert.equal(floraAt(g,0,64).vine,1);
  g.clock=100;
  assert.equal(floraAt(g,0,64).vine,6);
  place(g.grid,0,112,'stone','front',g.map.baseAt);
  assert.equal(floraAt(g,0,64).vine,2);
  assert.equal(floraAt(g,64,64).vine,0);
});

test('clouds stay in sky, pass upward, hold downward and sweep without tunnelling',()=>{
  const mapSpec={seed:0,size:'small',generatorVersion:7};
  const g={mapSpec,map:generateMap(mapSpec),grid:createGrid(),clock:0};
  const clouds=cloudPlatforms(g);
  assert.ok(clouds.length>0);
  assert.ok(clouds.every(c=>c.y<0));
  const c=clouds[0], h={x:c.x+8,y:c.y+32};
  assert.equal(cloudFloor(g,h,c.y-32),Infinity);
  h.y=c.y-32;
  assert.equal(cloudFloor(g,h,c.y+100),c.y);
  h.y=c.y;
  assert.equal(cloudFloor(g,h,c.y),c.y);
  h.y=c.y+1;
  assert.equal(cloudFloor(g,h,c.y+2),Infinity);
  h.x=c.x-6; h.y=c.y;
  assert.equal(cloudFloor(g,h,c.y),Infinity);
  assert.equal(cloudPlatforms({...g,mapSpec:{generatorVersion:2}}).length,0);
});

test('real v7 world has growing grass, wet moss, downward vines and sky clouds without saved changes',()=>{
  const g=createGame(undefined,'fox',{seed:0,size:'small',generatorVersion:7});
  loadWater(g);
  for(let i=0;i<300;i++) flow(g,.1);
  const before=JSON.stringify(snapshot(g));
  const found={grass:null,moss:null,vine:null};
  let spreading=null;
  for(let x=g.map.west;x<g.map.east;x+=CELL) {
    const y=g.map.ground(x), initial=floraAt(g,x,y);
    g.clock=84;
    const grown=floraAt(g,x,y);
    if(grown.grass) found.grass??=[x,y];
    if(!initial.grass && grown.grass) spreading??=[x,y];
    g.clock=0;
    for(let v=y-16;v<=y+80;v+=CELL) {
      const f=floraAt(g,x,v);
      if(f.moss) found.moss??=[x,v];
    }
    for(let v=-400;v<0;v+=CELL) if(floraAt(g,x,v).vine) { found.vine??=[x,v]; break; }
  }
  assert.ok(spreading,'real adjacent dirt gains grass');
  for(const [kind,point] of Object.entries(found)) assert.ok(point,kind);
  assert.ok(cloudPlatforms(g).length);
  const b={w:640,h:360,offsetY:0,r(){}};
  drawFlora(b,g,0);
  assert.equal(JSON.stringify(snapshot(g)),before);
  console.log('Flora seed=0 small v7:',JSON.stringify({...found,spreading,cloud:cloudPlatforms(g)[0]}));
});

test('real hero jumps upward through a cloud from a placed block and lands on top',()=>{
  const g=createGame(undefined,'fox',{seed:0,size:'small',generatorVersion:7});
  const c=cloudPlatforms(g).find(c=>!g.map.baseAt(c.x,c.y+3*CELL,'front'));
  assert.ok(c);
  assert.ok(place(g.grid,c.x,c.y+3*CELL,'stone','front',g.map.baseAt).ok);
  g.h.x=c.x+CELL/2; g.h.y=c.y+3*CELL; g.h.grounded=true;
  let above=false,landed=false;
  tick(g,STEP,{jump:true});
  for(let i=0;i<240;i++) {
    tick(g,STEP);
    if(g.h.y<c.y) above=true;
    if(above && g.h.grounded && g.h.y===c.y) {landed=true;break;}
  }
  assert.ok(above,'feet pass through from below');
  assert.ok(landed,'falling hero rests on cloud');
});
