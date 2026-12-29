import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, tick, STEP, snapshot} from '../game/world.js';
import {drawHero} from '../game/hero.js';
import {Screen,c} from '../game/art.js';
import {drawBreath,submerged} from '../game/breath.js';
import {wet} from '../game/water.js';
import {place} from '../game/grid.js';
import {renderer} from '../game/render.js';
import {viewport} from '../game/viewport.js';

function lake(x=2152,y=208) {
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
  Object.assign(g.h,{x,y,grounded:true});
  return g;
}
function advance(g,seconds,input={}) {
  for(let i=0;i<Math.round(seconds/STEP);i++)tick(g,STEP,input);
}
test('head immersion drains for 12s without damage, surfaces refill in 3s, saves retain zero and partial air',()=>{
  let g=lake();
  advance(g,6);
  assert.equal(g.h.airSeconds,6);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  advance(g,6);
  assert.equal(g.h.airSeconds,0);
  g=createGame(snapshot(g));
  advance(g,1);
  assert.equal(g.h.airSeconds,0);
  assert.equal(g.h.hp,100);
  Object.assign(g.h,{x:2032,y:176});
  assert.ok(wet(g,g.h.x,g.h.y-6) && !submerged(g,g.h));
  advance(g,1.5);
  assert.ok(Math.abs(g.h.airSeconds-6)<1e-7);
  advance(g,1.5);
  assert.equal(g.h.airSeconds,12);
  assert.equal(snapshot(g).airSeconds,undefined);
  for(const airSeconds of [-1,13,'3',NaN])assert.equal(createGame({...snapshot(g),airSeconds}).h.airSeconds,12);
});

test('one speed factor for each depth, including the dry bank',()=>{
  for(const [x,y,rate] of [[2152,208,.48],[2024,176,.62],[264,208,1]]) {
    const g=lake(x,y);
    advance(g,.2,{right:true});
    assert.ok(Math.abs(g.h.vx-140*rate)<1e-6);
    assert.ok(g.h.stride>0);
    assert.equal(g.h.airSeconds<12,rate===.48);
  }
});

test('swimming through a two-cell-high flooded passage keeps draining air',()=>{
  const g=lake(2120);
  for(let x=2112;x<2208;x+=16) {
    g.water.cells.delete(x+',160');
    assert.ok(place(g.grid,x,160,'stone','front',g.map.baseAt).ok);
  }
  advance(g,1,{right:true});
  assert.ok(g.h.x>2170 && g.h.y===208);
  assert.ok(Math.abs(g.h.airSeconds-11)<1e-7);
  assert.ok(submerged(g,g.h));
});

test('tint follows only wet sprite pixels in both directions, clears on exit',()=>{
  for(const face of [-1,1]) {
    const g=lake(2020,176),h=g.h;
    h.face=face;
    const image=world=>{
      const b=new Screen(128,96);
      drawHero(b,h,64,80,0,world);
      return b.data;
    };
    const dry=image(),partial=image(g);
    let wetPixels=0,unchanged=0;
    for(let i=0;i<dry.length;i++) {
      const x=h.x+i%128-64,y=h.y+Math.floor(i/128)-80;
      if(!dry[i] || !wet(g,x,y)) {
        assert.equal(partial[i],dry[i]);
        if(dry[i])unchanged++;
      } else if(partial[i]!==dry[i])wetPixels++;
    }
    assert.ok(wetPixels>25 && unchanged>100);
    h.x=264;h.y=208;
    assert.deepEqual(image(g),dry);
  }
});

test('six bright bubbles, three at half, pulsing last bubble and empty markers until recovered',()=>{
  const g=lake();
  function frame(seconds,t=0) {
    g.h.airSeconds=seconds;g.t=t;
    const b=new Screen(128,96);
    b.offsetY=-128;
    drawBreath(b,g,64,208);
    return b.data;
  }
  const lit=data=>data.filter(p=>p===c('ffffff')).length;
  assert.equal(lit(frame(12)),12);
  assert.equal(lit(frame(6)),6);
  assert.ok(frame(1,.15).filter(Boolean).length>frame(1,.45).filter(Boolean).length);
  const empty=frame(0);
  assert.equal(lit(empty),0);
  assert.ok(empty.some(Boolean));
  g.h.x=264;
  assert.ok(!frame(12).some(Boolean));
});

test('world renderer removes each highlight on the exact second, including the last pop',()=>{
  const draw=renderer(),g=lake();
  g.cam=1896;
  for(let remaining=6;remaining>=0;remaining--) {
    if(remaining<6) advance(g,2);
    for(const [width,height] of [[512,288],[768,352],[1024,576]]) {
      const frame=draw(g,{mode:'play',px:-1,py:-1},width,height);
      const camera=viewport(g,width,height);
      const x=Math.round(g.h.x-camera.x),y=Math.round(g.h.y-camera.y)-55;
      let highlights=0;
      for(let row=y-7;row<=y+7;row++)for(let col=x-32;col<=x+32;col++)
        if(frame.data[row*width+col]===c('ffffff'))highlights++;
      assert.equal(highlights,remaining*2);
    }
  }
  function sparks() {
    const b=new Screen(128,96);
    drawBreath(b,g,64,80);
    return b.data.filter(p=>p===c('f0fcff')).length;
  }
  assert.equal(sparks(),2);
  advance(g,.25);
  assert.equal(sparks(),0);
});
