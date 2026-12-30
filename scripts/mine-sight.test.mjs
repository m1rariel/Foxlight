import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../game/world.js';
import { renderer } from '../game/render.js';
import { c, Screen } from '../game/art.js';
import { mineSight } from '../game/mine-sight.js';
import { drawFoxMagic } from '../game/fox-art.js';
import { wispSources } from '../game/light-sources.js';
import { drawTorches } from '../game/torch-light.js';
import { ORES } from '../game/ore-veins.js';
import { blockTarget } from '../game/terrain.js';

const dark=c('080711');
function shaft() {
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x:252,y:504,tool:1});
  Object.assign(g,{cam:0,camY:352,wisps:0,decor:[]});
  g.map={...g.map,ground:()=>192,baseAt:(x,y,layer)=>layer==='front' && x===288 && y===480 ? g.rock : null};
  return g;
}

test('#578 · darkness conceals every vein and the pick tooltip, torch reveals the face',()=>{
  const g=shaft(), draw=renderer(),app={mode:'play',px:296,py:136};
  function tile(rock) {
    g.rock=rock;
    const b=draw(g,app);
    return Array.from({length:256},(_,i)=>b.data[(480+app.viewTop+(i>>4))*b.w+288-app.cam+(i%16)]);
  }
  assert.ok(tile('stone').every(p=>p===dark));
  for(const ore of ['ore','rareOre',...ORES]) assert.ok(tile(ore).every(p=>p===dark),ore);
  assert.ok(blockTarget(g,{x:296,y:488}).hint);
  const hover=draw(g,app).data.slice();
  app.px=-1;
  assert.deepEqual(draw(g,app).data,hover);
  const torch={item:'torch',x:272,y:480};
  g.decor.push(torch);
  assert.notDeepEqual(tile('stone'),tile('titaniumOre'));
  torch.out=1;
  assert.ok(tile('ore').every(p=>p===dark));
  g.decor.pop();
  assert.ok(tile('ore').every(p=>p===dark));
});

test('#578 · offscreen light, wall edits and odd camera offsets follow world coordinates',()=>{
  const g=shaft();
  g.h.x=96;
  g.decor.push({item:'torch',x:256,y:480});
  function sample(cam,top) {
    const b=new Screen(99,73);
    b.offsetY=-top;
    b.data.fill(c('ffffff'));
    b.mineSight=mineSight(b,g,cam);
    drawTorches(b,g,cam);
    b.mineSight.apply();
    return b.data[(488-top)*b.w+312-cam];
  }
  const lit=sample(240,448);
  assert.notEqual(lit,dark);
  assert.equal(sample(277,457),lit);
  g.rock='stone';
  assert.equal(sample(277,457),dark);
  g.rock=null;
  assert.equal(sample(277,457),lit);
});

test('#578 · daylight fades under the surface and close vision stays local',()=>{
  const g=shaft(), b=new Screen(128,384);
  b.data.fill(c('ffffff'));
  b.offsetY=-161;
  mineSight(b,g,201).apply();
  const pixel=(x,y)=>b.data[(y-161)*b.w+x-201];
  assert.equal(pixel(208,192),c('ffffff'));
  assert.ok(pixel(208,216)>dark && pixel(208,216)<c('ffffff'));
  assert.equal(pixel(208,224),dark);
  assert.equal(pixel(252,504),c('ffffff'));
  assert.equal(pixel(208,488),dark);
});

function litShaft(g,cam,top,width,height) {
  const b=new Screen(width,height);
  b.data.fill(c('ffffff'));
  b.offsetY=-top;
  b.mineSight=mineSight(b,g,cam);
  drawFoxMagic(b,g,cam);
  b.mineSight.apply();
  return (x,y)=>b.data[(y-top)*width+x-cam];
}

test('#612 · the moving outer wisp has a continuous radial fade for one to five lights',()=>{
  const g=shaft();
  for(const face of [-1,1]) for(let count=1;count<=5;count++) for(let frame=0;frame<4;frame++) {
    Object.assign(g.h,{x:252+face*frame,y:504-frame,face});
    g.wisps=count;
    g.t=frame*.32;
    const [x,y]=wispSources(g).sort(([a],[b])=>face*(a-b))[0];
    const sample=litShaft(g,117+frame,389-frame,272,160);
    const ray=d=>sample(x-face*d,y)&255;
    assert.equal(ray(33),255);
    for(let d=34;d<=58;d++) {
      const step=ray(d-1)-ray(d);
      assert.ok(step>0 && step<=14,`face ${face}, ${count} wisps, frame ${frame}, distance ${d}, step ${step}`);
    }
    assert.equal(ray(58),dark&255);
    if(count===1) for(const [u,v] of [[30,40],[40,30],[40,-30],[30,-40]])
      assert.equal(sample(x-face*u,y+v),sample(x-face*50,y));
  }
});

test('#612 · clipped, overlapping halos keep the same gradient under camera motion',()=>{
  const g=shaft();
  g.wisps=5;
  const large=litShaft(g,96,352,256,256);
  for(const [cam,top] of [[139,423],[163,431],[207,458]]) {
    const crop=litShaft(g,cam,top,91,83);
    for(let x=cam;x<cam+91;x++) for(let y=top;y<top+83;y++)
      assert.equal(crop(x,y),large(x,y));
  }
});
