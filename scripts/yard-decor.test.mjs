import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editBlock } from '../game/terrain.js';
import { decorAt, decorSupported } from '../game/decor.js';
import { createGrid, place, materialAt } from '../game/grid.js';
import { drawDecor } from '../game/decor-art.js';
import { drawTorches } from '../game/torch-light.js';
import { Screen, c } from '../game/art.js';

const items=['chair','wardrobe','shelf','frame','carpet','curtains','lamp','bench','lantern','campfire','flowerBox','vane'];
const x=-80,y=80;
function near(g) {
  g.h.x=x-24;
  g.h.y=y+16;
  g.slimes=[];
}

for (const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('yard furniture spends one unit, survives load and refunds once, v'+(spec?.generatorVersion??1),()=>{
    for (const item of items) {
      let g=createGame(undefined,'fox',spec);
      near(g);
      assert.ok(place(g.grid,x,y,'stone','back',g.map.baseAt).ok);
      if (item==='carpet' || item==='vane')
        assert.ok(place(g.grid,x,y+16,item==='carpet'?'floor':'roof','front',g.map.baseAt).ok);
      if (item==='curtains' || item==='flowerBox')
        assert.ok(place(g.grid,x+16,y,'window','front',g.map.baseAt).ok);
      const request={x,y,place:true,material:item};
      const before=stockCount(g,item);
      assert.equal(addStock(g,item,2),2);
      assert.ok(editBlock(g,request),item);
      assert.equal(editBlock(g,request),null,item);
      assert.equal(stockCount(g,item),before+1);
      assert.equal(materialAt(g.grid,x,y,'front',g.map.baseAt),null);
      assert.equal(decorAt(g,x+16,y),undefined);
      assert.equal(decorAt(g,x,y-16),undefined);
      const save=JSON.parse(JSON.stringify(snapshot(g)));
      save.decor.push({...save.decor[0]});
      g=createGame(save);
      near(g);
      assert.deepEqual(g.decor,[{x,y,item}]);
      assert.equal(stockCount(g,item),before+1);
      assert.ok(editBlock(g,{x,y}));
      assert.equal(editBlock(g,{x,y}),null);
      assert.equal(stockCount(g,item),before+2);
      assert.ok(editBlock(g,request));
      assert.ok(editBlock(g,{x,y}));
      assert.equal(stockCount(g,item),before+2);
      assert.equal(materialAt(g.grid,x,y,'back',g.map.baseAt),'stone');
    }
  });
}

test('unsupported attachments survive legacy saves but cannot be placed again in air',()=>{
  for (const item of ['shelf','frame','carpet','curtains','flowerBox','vane']) {
    const g=createGame(undefined,'fox');
    near(g);
    const request={x,y,place:true,material:item};
    assert.equal(addStock(g,item,1),1);
    assert.equal(editBlock(g,request),null,item);
    assert.equal(stockCount(g,item),1);
    assert.deepEqual(g.decor,[]);
    const save=JSON.parse(JSON.stringify(snapshot(g)));
    save.decor=[{item,x,y}];
    const loaded=createGame(save);
    near(loaded);
    assert.deepEqual(loaded.decor,save.decor);
    assert.ok(editBlock(loaded,{x,y}));
    assert.equal(stockCount(loaded,item),2);
    assert.equal(editBlock(loaded,request),null,item);
    assert.equal(stockCount(loaded,item),2);
    assert.deepEqual(loaded.decor,[]);
  }
});

test('support checks distinguish wall layers, level floors, roof and cardinal windows',()=>{
  const supported=(item,block,dx,dy,layer='front')=>decorSupported(item,x,y,
    (u,v,l)=>u===x+dx && v===y+dy && l===layer ? block : null);
  for (const item of ['shelf','frame']) {
    for (const block of ['stone','dirt','wall']) assert.ok(supported(item,block,0,0,'back'));
    assert.ok(!supported(item,'stone',0,0));
    assert.ok(!supported(item,'wall',16,0,'back'));
    assert.ok(!supported(item,'window',0,0,'back'));
  }
  for (const block of ['floor','stone','dirt','paving','wood']) assert.ok(supported('carpet',block,0,16));
  for (const block of ['ladder','platform','slopeLeft','slopeRight','openGate','openDoorTop','window'])
    assert.ok(!supported('carpet',block,0,16));
  assert.ok(!supported('carpet','floor',0,16,'back'));
  assert.ok(!supported('vane','floor',0,16));
  assert.ok(!supported('vane','roof',16,0));
  for (const item of ['curtains','flowerBox']) {
    for (const [dx,dy] of [[16,0],[-16,0],[0,16],[0,-16]]) assert.ok(supported(item,'window',dx,dy));
    assert.ok(!supported(item,'window',16,16));
    assert.ok(!supported(item,'window',0,16,'back'));
  }
});

test('attachments fit beside occupied cells without replacing the window, roof or floor',()=>{
  for(const [item,block,dx,dy] of [
    ['curtains','window',16,0],['flowerBox','window',0,-16],
    ['carpet','floor',0,16],['vane','roof',0,16],
  ]) {
    const g=createGame(undefined,'fox');
    near(g);
    assert.ok(place(g.grid,x+dx,y+dy,block,'front',g.map.baseAt).ok);
    assert.equal(addStock(g,item,1),1);
    assert.equal(editBlock(g,{x:x+dx,y:y+dy,place:true,material:item}),null);
    assert.equal(stockCount(g,item),1);
    assert.ok(editBlock(g,{x,y,place:true,material:item}));
    assert.ok(editBlock(g,{x,y}));
    assert.equal(stockCount(g,item),1);
    assert.equal(materialAt(g.grid,x+dx,y+dy,'front',g.map.baseAt),block);
  }
});

function sprite(item,clock=0,t=0) {
  const b=new Screen(32,32);
  b.offsetY=-8;
  drawDecor(b,{decor:[{item,x:24,y:16}],clock,t},16);
  return b.data;
}
test('yard art stays within one cell, has transparent gaps and distinct silhouettes',()=>{
  const shapes=new Set();
  for (const item of items) {
    const pixels=sprite(item);
    const shape=[];
    for(let i=0;i<pixels.length;i++) if(pixels[i]) {
      assert.ok(i%32>=8 && i%32<24 && i>=256 && i<768,item);
      assert.equal(pixels[i]>>>24,255,item);
      shape.push(i);
    }
    assert.ok(shape.length>40 && shape.length<256,item);
    shapes.add(shape.join(','));
  }
  assert.equal(shapes.size,items.length);
  assert.notDeepEqual(sprite('campfire'),sprite('campfire',0,.5));
});

test('vane mirrors between spring rain and summer storm and follows clouds after the storm',()=>{
  const left=sprite('vane',80), right=sprite('vane',80+2*288);
  assert.notDeepEqual(left,right);
  for(let i=0;i<left.length;i++) assert.equal(left[i],right[i^31]);
  assert.deepEqual(left,sprite('vane',80+2*288+60));
});

const dark=c('100c20');
for (const [item,radius] of [['lamp',96],['lantern',128],['campfire',66]]) {
  test(item+' light respects radius, front shadows, windows and background walls',()=>{
    function illuminate(block,layer='front') {
      const b=new Screen(192,64), grid=createGrid(), map={baseAt:()=>null};
      b.data.fill(dark);
      b.offsetY=-16;
      if(block) assert.ok(place(grid,64,48,block,layer,map.baseAt).ok);
      const g={grid,map,decor:[{item,x:32,y:48}],t:0};
      const radii=[];
      const glow=b.glow.bind(b);
      b.glow=(x,y,r,...args)=>{radii.push(r);glow(x,y,r,...args);};
      drawDecor(b,g,16);
      drawTorches(b,g,16);
      assert.equal(Math.max(...radii),radius);
      return dx=>b.data[38*b.w+24+dx];
    }
    const open=illuminate();
    assert.notEqual(open(44),dark);
    assert.equal(open(radius),dark);
    assert.equal(illuminate('stone')(44),dark);
    assert.equal(illuminate('window')(44),open(44));
    assert.equal(illuminate('stone','back')(44),open(44));
  });
}
