import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { createGrid, place, mine } from '../game/grid.js';
import { drawHero } from '../game/hero.js';
import { drawFoxMagic } from '../game/fox-art.js';
import { wispSources } from '../game/light-sources.js';

const dark=c('100c20'),core=c('fff2b9');
function game(wisps=0,face=1) {
  return {h:{species:'fox',x:112,y:96,face},wisps,t:0,decoys:[],grid:createGrid(),map:{baseAt:()=>null}};
}
function render(g,cam=0,offset=0,w=224,h=144) {
  const b=new Screen(w,h);b.data.fill(dark);b.offsetY=offset;
  drawFoxMagic(b,g,cam);return b;
}
const pixel=(b,x,y)=>b.data[y*b.w+x];

test('one through five separate flame cores remain clear of face and air for both directions and moving frames',()=>{
  for(const face of [-1,1])for(let count=1;count<=5;count++)for(const t of [0,.2,.65,1.1,2.7,10]) {
    const g=game(count,face);g.t=t;
    const b=render(g);
    const centers=[];
    for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)if(pixel(b,x,y)===core) {
      if(pixel(b,x,y-1)!==core)centers.push([x,y]);
      assert.ok((x-g.h.x)*face<=-22,'fire stays behind the face');
      assert.ok(y>g.h.y-47,'fire stays below the breathing bubbles');
    }
    assert.equal(centers.length,count,`${face}/${count}/${t}`);
    for(let i=0;i<centers.length;i++)for(let j=i+1;j<centers.length;j++)
      assert.ok(Math.hypot(centers[i][0]-centers[j][0],centers[i][1]-centers[j][1])>11);
  }
  const g=game(5),before=render(g);g.t=.65;
  assert.notDeepEqual(render(g).data,before.data,'flames drift and flicker over time');
});

test('zero, invalid counts and non-Fox species do not create lights; count never exceeds five',()=>{
  for(const count of [0,-1,NaN,Infinity,1.2,undefined,null]) {
    const g=game();g.wisps=count;
    assert.ok(render(g).data.every(pixel=>pixel===dark));
  }
  assert.deepEqual(render(game(6)).data,render(game(5)).data);
  const g=game(5);g.h.species='cat';g.decoys=[{x:80,y:96,face:1,remaining:2}];
  assert.ok(render(g).data.every(pixel=>pixel===dark));
});

test('fire illuminates cave pixels, foreground blocks cast shadows and background walls do not',()=>{
  const g=game(1),before=render(g);
  // First flame is at (84,70); the wall is between it and this remote pixel.
  assert.notEqual(pixel(before,48,70),dark);
  assert.ok(place(g.grid,64,64,'stone','back',g.map.baseAt).ok);
  assert.deepEqual(render(g).data,before.data);
  assert.ok(place(g.grid,64,64,'stone','front',g.map.baseAt).ok);
  const blocked=render(g);
  assert.equal(pixel(blocked,48,70),dark);
  assert.notEqual(pixel(blocked,72,70),dark,'the exposed wall face receives light');
  assert.ok(mine(g.grid,64,64,'front',g.map.baseAt).ok);
  assert.deepEqual(render(g).data,before.data);
});

test('#612 · wisps stay in a narrow shaft and cannot jump through its walls',()=>{
  const g=game(5);
  for(const face of [-1,1]) for(const t of [0,.5,1.3,2.1]) {
    Object.assign(g.h,{x:112,face});
    g.t=t;
    g.map.baseAt=()=>null;
    const free=wispSources(g);
    for(const solid of [true,false]) {
      g.map.baseAt=(x,y,layer)=>layer==='front' && (solid ? x<96 || x>=128 : x===80 || x===128) ? 'stone':null;
      const points=wispSources(g);
      assert.equal(points.length,5);
      for(const [x] of points) assert.ok(x>=96 && x<128);
      const b=render(g);
      for(let y=0;y<b.h;y++) for(let x=0;x<b.w;x++)
        if(x<80 || x>=144) assert.equal(pixel(b,x,y),dark);
    }
    g.map.baseAt=(x,y,layer)=>layer==='back'?'stone':null;
    assert.deepEqual(wispSources(g),free);
  }
});

test('#612 · compressed trail keeps all five cores apart at the wall',()=>{
  const g=game(5,-1);
  g.h.x=102;
  g.map.baseAt=(x,y)=>x<96 || x>=128 || y<64 || y>=96?'stone':null;
  for(const t of [49/120,3.4]) {
    g.t=t;
    const points=wispSources(g);
    for(const [i,[x,y]] of points.entries()) for(const [u,v] of points.slice(i+1))
      assert.ok(Math.hypot(u-x,v-y)>=6);
  }
});

test('decoy is the stationary existing Fox silhouette blended translucently in its saved direction',()=>{
  for(const face of [-1,1]) {
    const g=game();g.decoys=[{x:96,y:96,face,remaining:2}];
    const actual=render(g),opaque=new Screen(224,144);
    drawHero(opaque,{species:'fox',face,grounded:true,vx:0,vy:0,stride:0,tool:0,
      action:null,charge:0,hurt:0,land:0},96,96,0);
    let changed=0;
    for(let i=0;i<actual.data.length;i++) {
      assert.equal(actual.data[i]!==dark,opaque.data[i]!==0,'same silhouette as drawHero');
      if(actual.data[i]!==dark) {
        assert.notEqual(actual.data[i],opaque.data[i],'not an opaque second player');
        changed++;
      }
    }
    assert.ok(changed>400);
    g.t=10;g.h.x=160;g.h.face=-face;g.h.vx=190;g.h.action={tool:0,t:.2};
    assert.deepEqual(render(g).data,actual.data,'real player movement does not animate or relocate decoy');
    g.decoys[0].remaining=.1;
    const fading=render(g);
    assert.notDeepEqual(fading.data,actual.data);
    g.decoys[0].remaining=0;
    assert.ok(render(g).data.every(pixel=>pixel===dark));
  }
});

test('malformed and expired decoys do not create a silhouette',()=>{
  const g=game();
  g.decoys=[null,{x:40,y:96,remaining:-1},{x:40,y:96,remaining:NaN},
    {x:Infinity,y:96,remaining:1},{x:40,y:NaN,remaining:1}];
  assert.ok(render(g).data.every(pixel=>pixel===dark));
});

test('flames, shadows and decoys preserve world positions under both camera axes and clipping',()=>{
  const g=game(5);g.t=.65;
  g.decoys=[{x:160,y:96,face:-1,remaining:1}];
  assert.ok(place(g.grid,48,64,'stone','front',g.map.baseAt).ok);
  const before=JSON.stringify(g),baseAt=g.map.baseAt,large=render(g,-64,64,352,272);
  for(const [cam,offset] of [[0,0],[17,-31],[74,16],[110,-75],[-32,-8]]) {
    const small=render(g,cam,offset,112,96);
    for(let y=0;y<small.h;y++)for(let x=0;x<small.w;x++)
      assert.equal(pixel(small,x,y),pixel(large,x+cam+64,y-offset+64),`${cam}/${offset}/${x},${y}`);
  }
  assert.equal(JSON.stringify(g),before,'drawing does not alter charges, decoys, hero or grid');
  assert.equal(g.map.baseAt,baseAt);
});
