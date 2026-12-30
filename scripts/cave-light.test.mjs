import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { caveLights } from '../game/cave-light.js';
import { paintStrata, finishStrata } from '../game/cave-art.js';
import { createGrid, materialAt, place, mine } from '../game/grid.js';

const dark = c('100c20');
const light = [24,40,56,'ad54fc',.7];
const empty = () => null;
const editCell = (grid,x,y,layer,value) => {
  const result=value ? place(grid,x*16,y*16,value,layer,empty) : mine(grid,x*16,y*16,layer,empty);
  assert.ok(result.ok);
};
function frame(lights=[light], at=empty, cam=0, top=0, w=112, h=96) {
  const b = new Screen(w,h);
  b.data.fill(dark);
  b.offsetY = -top;
  caveLights(b,lights.map(([x,y,...rest])=>[x-cam,y,...rest]),at,cam);
  return b;
}
const pixel = (b,x,y) => b.data[y*b.w+x];

test('unobstructed cave light retains the original colored additive compositor',()=>{
  const lights=[light,[69,31,32,'ff4d12',.3]];
  const actual=frame(lights), expected=new Screen(112,96);
  expected.data.fill(dark);
  for(const source of lights) expected.glow(...source);
  assert.deepEqual(actual.data,expected.data);
  const p=pixel(actual,32,40);
  assert.ok((p&255)>(dark&255));
  assert.ok((p>>>16&255)-(dark>>>16&255)>(p>>>8&255)-(dark>>>8&255));
});

test('placing a front block casts a shadow, removing it immediately restores the same pixels',()=>{
  const grid=createGrid(), at=(x,y)=>materialAt(grid,x,y,'front',empty);
  const before=frame([light],at);
  editCell(grid,2,2,'front','stone');
  const blocked=frame([light],at);
  assert.equal(pixel(blocked,56,40),dark);
  assert.notEqual(pixel(before,56,40),dark);
  assert.notEqual(pixel(blocked,36,40),dark,'the first opaque face receives light');
  assert.equal(pixel(blocked,20,40),pixel(before,20,40));
  editCell(grid,2,2,'front',null);
  assert.deepEqual(frame([light],at).data,before.data);
});

test('background walls do not occlude light; front blocks still do with a background present',()=>{
  const grid=createGrid(), at=(x,y)=>materialAt(grid,x,y,'front',empty);
  const before=frame([light],at);
  editCell(grid,2,2,'back','stone');
  assert.deepEqual(frame([light],at).data,before.data);
  editCell(grid,2,2,'front','dirt');
  assert.equal(pixel(frame([light],at),56,40),dark);
  editCell(grid,2,2,'front',null);
  assert.deepEqual(frame([light],at).data,before.data);
});

test('shadows cover all four directions and closed diagonal corners',()=>{
  const source=[40,40,52,'ad54fc',.7];
  for(const [cx,cy,tx,ty] of [[3,2,72,40],[1,2,8,40],[2,3,40,72],[2,1,40,8]]) {
    const at=(x,y)=>x===cx*16&&y===cy*16?'stone':null;
    assert.equal(pixel(frame([source],at),tx,ty),dark);
    assert.notEqual(pixel(frame([source]),tx,ty),dark);
  }
  const corner=(x,y)=>(x===48&&y===32)||(x===32&&y===48)?'stone':null;
  assert.equal(pixel(frame([source],corner),60,60),dark);
});

test('a shadowed source cannot erase the contribution of another source',()=>{
  const at=(x,y)=>x===32&&y===32?'stone':null;
  const other=[68,40,28,'ff4d12',.5];
  const combined=frame([other,light],at), onlyOther=frame([other],at);
  assert.equal(pixel(combined,56,40),pixel(onlyOther,56,40));
  assert.deepEqual(frame([light,other],at).data,combined.data);
});

test('world-aligned light and shadows preserve every overlapping pixel while scrolling',()=>{
  const lights=[[-8,24,56,'ad54fc',.4],[40,61,48,'58beff',.5],[84,20,28,'ff4d12',.3]];
  const at=(x,y)=>(x===16&&y===16)||(x===48&&y===48)?'stone':null;
  const large=frame(lights,at,-64,-64,224,224);
  for(const [cam,top] of [[-31,-9],[0,0],[1,3],[7,15],[31,21]]) {
    const small=frame(lights,at,cam,top,72,64);
    for(let y=0;y<small.h;y++) for(let x=0;x<small.w;x++)
      assert.equal(pixel(small,x,y),pixel(large,x+cam+64,y+top+64),`camera ${cam},${top}; pixel ${x},${y}`);
  }
});

test('natural crystal artwork emits colored light through finishStrata and respects foreground edits',()=>{
  const g={mapSpec:{seed:147,generatorVersion:7},map:{biomeAt:()=> 'crystal',baseAt:()=> 'stone'}};
  let chosen;
  for(let x=-160;x<160&&!chosen;x+=16) {
    const b=new Screen(112,96); b.offsetY=-400;
    const lights=[],posts=[];
    const at=(px,py)=>py===448?'stone':null;
    paintStrata(b,g,'crystal',40,x,432,null,'stone',at,lights,posts);
    if(lights.length) chosen={lights,cam:x-40};
  }
  assert.ok(chosen,'a naturally placed crystal emits light');
  assert.equal(chosen.lights[0][3],'ad54fc');
  const render=blocked=>{
    const b=new Screen(112,96); b.offsetY=-400; b.data.fill(dark);
    finishStrata(b,chosen.lights,[],(x,y)=>blocked&&x===Math.floor((chosen.lights[0][0]+chosen.cam+16)/16)*16&&y===Math.floor(chosen.lights[0][1]/16)*16?'stone':null,chosen.cam);
    return b;
  };
  const open=render(false),shadow=render(true);
  assert.ok(open.data.some((value,i)=>value!==dark&&shadow.data[i]===dark));
  assert.deepEqual(render(false).data,open.data);
});

test('windows and openings pass light while a closed door shades the room',()=>{
  const behind = part => pixel(frame([light],x=>x===32?part:null),56,40);
  assert.notEqual(behind(null),dark);
  for(const part of ['window','ladder','platform','openDoorBottom','openDoorTop'])
    assert.equal(behind(part),behind(null),part);
  for(const part of ['doorBottom','doorTop','roof']) assert.equal(behind(part),dark,part);
});

test('hidden stone skips edge queries, but ore lights and grass still reach the screen',()=>{
  const b=new Screen(32,32),g={mapSpec:{seed:42},map:{ground:()=>432}};
  b.offsetY=-400;
  const lights=[];
  let queries=0;
  const draw=(sx,y,front)=>paintStrata(b,g,'valley',sx,0,y,front,null,()=>{queries++;return null;},lights,[]);
  for(const [x,y] of [[-16,400],[32,400],[0,384],[0,432]]) draw(x,y,'stone');
  assert.equal(queries,0);
  assert.ok(b.data.every(p=>!p));
  draw(0,432,'dirt');
  assert.ok(b.data.slice(-32).some(Boolean));
  draw(-16,400,'ore');
  assert.equal(lights.length,1);
  finishStrata(b,lights,[]);
  assert.ok(b.data[8*32]);
  draw(31,416,'stone');
  assert.ok(b.data[16*32+31]);
});
