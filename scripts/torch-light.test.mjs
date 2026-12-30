import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';
import { editBlock } from '../game/terrain.js';
import { drawTorches } from '../game/torch-light.js';
import { Screen, c } from '../game/art.js';

test('crafted torch casts light after reload, a stone blocks it and removal restores darkness',()=>{
  let g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:8});
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used=true;
  const dark=c('100c20');
  function sample(){
    const b=new Screen(128,96);
    b.offsetY=-144;
    b.data.fill(dark);
    drawTorches(b,g,224);
    return b.data[(196-144)*128+288-224];
  }
  addStock(g,'wood',1);
  assert.ok(makeFixture(g,'torch'));
  assert.equal(sample(),dark);
  assert.ok(editBlock(g,{x:240,y:192,material:'torch',place:true}));
  assert.notEqual(sample(),dark);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.notEqual(sample(),dark);
  addStock(g,'stone',1);
  assert.ok(editBlock(g,{x:272,y:192,material:'stone',place:true}));
  assert.equal(sample(),dark);
  assert.ok(editBlock(g,{x:272,y:192}));
  assert.notEqual(sample(),dark);
  assert.ok(editBlock(g,{x:240,y:192}));
  assert.equal(sample(),dark);
  assert.equal(stockCount(g,'torch'),1);
});

test('#341 · moving the camera and changing obstructions match freshly traced fixture light',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const fixture={x:240,y:160,item:'lamp'};
  g.decor=[fixture];
  let wall=null;
  const base=g.map.baseAt;
  g.map={...g.map,baseAt:(x,y,layer)=>x===272 && y===160 ? wall : base(x,y,layer)};
  function paint(world,cam,offset) {
    const b=new Screen(128,96);
    b.offsetY=offset;
    b.data.fill(c('100c20'));
    drawTorches(b,world,cam);
    return b.data;
  }
  for(const item of ['lamp','lantern','campfire','torch']){
    fixture.item=item;
    for(const material of [null,'stone','window','dirt',null]){
      wall=material;
      for(const [cam,offset] of [[230,-140],[188,-112],[312,-144],[230,-140]]){
        const cached=paint(g,cam,offset);
        const fresh=paint({...g,decor:[fixture]},cam,offset);
        assert.deepEqual(cached,fresh);
      }
    }
  }
  fixture.out=1;
  assert.deepEqual(paint(g,224,-144),paint({...g,decor:[fixture]},224,-144));
  fixture.x+=32;
  fixture.out=0;
  assert.deepEqual(paint(g,224,-144),paint({...g,decor:[fixture]},224,-144));
});
