import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { paintDiscoveries } from '../game/discovery-art.js';
import { paintVillageBackdrop } from '../game/village-art.js';

function scene(item,t=0,recipe,age) {
  const site={x:40,y:60,item};
  const workshop=['farmer','herbalist'].includes(item);
  return {
    t, workshopSites:workshop ? [site] : [], recipeSites:workshop ? {} : {[item]:site},
    knownRecipes:new Set(recipe?[recipe]:[]),
    villageFx:age==null ? null : {type:item,start:t-age},
  };
}

function render(g,paint=g.recipeSites.villager ? paintDiscoveries : paintVillageBackdrop) {
  const b=new Screen(128,72);
  paint(b,g,0);
  return b.data;
}

test('five distinct residents animate without moving the soles or changing discovery state',()=>{
  const portraits=new Set();
  for (const id of ['dyer','villager','carpenter','farmer','herbalist']) {
    const g=scene(id);
    const before=structuredClone(g);
    const first=render(g,paintDiscoveries);
    assert.deepEqual(g,before);
    const feet=first.slice(59*128+35,59*128+45);
    assert.ok(feet.some(Boolean),id);
    portraits.add(first.join(','));
    const frames=new Set();
    for (let i=0;i<24;i++) {
      g.t=i/10;
      const next=render(g,paintDiscoveries);
      assert.deepEqual(next.slice(59*128+35,59*128+45),feet,id);
      frames.add(next.join(','));
    }
    assert.ok(frames.size>=5,id);
  }
  assert.equal(portraits.size,5);
});

test('only the corresponding recipe changes each village scene',()=>{
  for (const [item,id] of Object.entries({
    dyer:'R038',villager:'R154',carpenter:'R150',herbalist:'R124',farmer:'R129',
  })) {
    const waiting=render(scene(item));
    assert.ok(waiting.some(Boolean),item);
    assert.deepEqual(render(scene(item,0,'R153')),waiting,item);
    assert.notDeepEqual(render(scene(item,0,id)),waiting,item);
  }
});

test('a berry splash reveals a fox and one sign turns east, then both settle to their loaded state',()=>{
  for (const [item,id] of [['dyer','R038'],['villager','R154']]) {
    const settled=render(scene(item,3,id));
    assert.deepEqual(render(scene(item,3,id,1)),settled,item);
    assert.notDeepEqual(render(scene(item,3,id,.15)),settled,item);
    const waiting=render(scene(item,3));
    if (item==='dyer') {
      assert.equal(waiting.includes(c('c4253c')),false);
      assert.equal(settled.filter(pixel=>pixel===c('c4253c')).length,22);
    } else {
      const pixel=(data,x,y)=>data[y*128+x];
      assert.equal(pixel(waiting,26,13),c('ffeb8d'));
      assert.equal(pixel(settled,34,13),c('ffeb8d'));
      assert.deepEqual(waiting.slice(0,9*128),settled.slice(0,9*128));
    }
  }
});

test('the fox and the turning arrow remain visible above the interacting hero',async()=>{
  const {createGame}=await import('../game/world.js');
  const {renderer}=await import('../game/render.js');
  const g=createGame(), draw=renderer(), app={mode:'play',px:-1,py:-1};
  for (const [site,dx,id] of [['dyer',14,'R038'],['villager',-10,'R154']]) {
    const {x,y}=g.recipeSites[site];
    g.h.x=x+dx;
    g.h.y=y;
    g.cam=g.h.x-256;
    const region=()=>{
      const b=draw(g,app), pixels=[];
      for (let j=y+app.viewTop-50;j<y+app.viewTop-38;j++) {
        const left=b.w*j+g.h.x-app.cam-12;
        pixels.push(...b.data.slice(left,left+24));
      }
      return pixels;
    };
    const waiting=region();
    g.knownRecipes.add(id);
    const done=region();
    assert.notDeepEqual(done,waiting);
    if (site==='dyer') assert.equal(done.filter(p=>p===c('c4253c')).length,22);
    else assert.equal(done[3*24+16],c('ffeb8d'));
  }
});
