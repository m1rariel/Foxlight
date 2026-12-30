import test from 'node:test';
import assert from 'node:assert/strict';
import { text } from '../game/type.js';
import { drawTitle } from '../game/title-screen.js';
import { c, Screen } from '../game/art.js';
import { hud, includes } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame } from '../game/world.js';

test('#290 · scaled backpack clicks match the hovered cells at their pixel boundaries',()=>{
  const game=createGame(),overlay=interfaceLayer();
  for(const [w,h] of [[512,883],[883,288],[662,288],[512,326],[512,288]]){
    const screen=new Screen(w,h);
    for(const scale of [80,90,100]){
      const app={mode:'pack',scale,px:99.25,py:441.5};
      let cells,W,H;
      overlay(screen,app,layer=>{
        hud(layer,game,0,app);
        W=layer.w;H=layer.h;
        cells=app.hits.filter(hit=>/^cell:2\d$/.test(hit.id));
      });
      assert.equal(cells.length,10);
      assert.deepEqual([app.px,app.py],[99.25,441.5]);
      for(const cell of cells){
        const hit=app.hits.find(v=>v.id===cell.id);
        for(const x of [hit.x-1,hit.x,hit.x+hit.w-1,hit.x+hit.w])
          for(const y of [hit.y-1,hit.y,hit.y+hit.h-1,hit.y+hit.h]){
            const u=Math.floor((x+.5)*W/w),v=Math.floor((y+.5)*H/h);
            assert.equal(includes(hit,x+.5,y+.5),includes(cell,u,v),[w,h,scale,cell.id,x,y].join(' '));
          }
      }
    }
  }
});

test('#305 · unavailable native sampling falls back to JS and skips unscaled panels',()=>{
  let calls=0;
  const overlay=interfaceLayer(),b=new Screen(513,291);
  for(let i=0;i<b.data.length;i++)b.data[i]=Math.imul(i,0xab1243);
  const before=b.data.slice();
  const previous=globalThis.nativeResize;
  try {
    globalThis.nativeResize=(src,w,h,dst,u,v)=>{
      assert.equal(src.length,w*h);
      assert.equal(dst.length,u*v);
      calls++;
      return false;
    };
    for(const mode of ['play','blueprint','circuit'])for(const scale of [100,90,80]) {
      overlay(b,{mode,scale,hits:[]},()=>{});
      assert.deepEqual(b.data,before);
    }
    assert.equal(calls,4);
  } finally {
    if(previous===undefined)delete globalThis.nativeResize;
    else globalThis.nativeResize=previous;
  }
});

test('#313 #354 · Latin hotkeys, digits and Cyrillic letters remain distinct and single strokes survive every sampling phase',()=>{
  const b=new Screen(512,288),overlay=interfaceLayer();
  for(const scale of [80,90,100]) {
    const shapes=new Map();
    for(const char of '0123456789.-+%/:!?ABCDEFGHIJKLMNOPQRSTUVWXYZАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ') {
      let W,H;
      overlay(b,{scale,hits:[]},layer=>{
        W=layer.w;H=layer.h;
        layer.data.fill(0);
        // Stride 11 cycles through both the 5- and 10-pixel sampling periods.
        for(let y=0;y<20;y++)for(let x=0;x<20;x++)text(layer,char,x*11,y*11,'ffffff');
      },false);
      for(let y=0;y<20;y++)for(let x=0;x<20;x++){
        const left=Math.floor((x*11+.5)*b.w/W),top=Math.floor((y*11+.5)*b.h/H);
        const points=[];
        for(let j=0;j<7;j++)for(let i=0;i<6;i++)
          if(b.data[(top+j)*b.w+left+i]===0xffffffff)points.push([i,j]);
        assert.ok(points.length,[scale,char,x,y].join(' '));
        if(!/[0-9A-ZА-ЯЁ]/.test(char))continue;
        const first=Math.min(...points.map(([i])=>i));
        // Latin and Cyrillic deliberately share letters such as A, B and O.
        const shape=(/[А-ЯЁ]/.test(char)?'cyrillic':'hotkey')+points.map(([i,j])=>i-first+8*(j-points[0][1])).join(',');
        assert.equal(shapes.get(shape)??char,char);
        shapes.set(shape,char);
      }
    }
  }
});

test('#313 · seed 1 and the blinking caret survive resize in the creation form',()=>{
  const overlay=interfaceLayer();
  for(const [w,h,scale] of [[512,290,80],[515,288,80],[512,288,90],[512,288,100]]){
    const b=new Screen(w,h),app={mode:'setup',name:'А',field:'seed',seedText:'1',scale,worldSize:'small'};
    for(const time of [0,.5]){
      overlay(b,app,layer=>drawTitle(layer,app,time),false);
      const hit=app.hits.find(item=>item.id==='seed'),colors=new Set();
      for(let j=3;j<hit.h-3;j++)for(let i=3;i<hit.w-3;i++)colors.add(b.data[(hit.y+j)*w+hit.x+i]);
      assert.ok(colors.has(c('fff0cc')));
      assert.equal(colors.has(c('efb968')),time===0);
    }
  }
});

test('#422 · selection is visible before replacement and the caret returns after it',()=>{
  const overlay=interfaceLayer();
  for(const field of ['name','seed'])for(const scale of [100,90,80]){
    const b=new Screen(),app={mode:'setup',name:'Ш'.repeat(18),field,seedText:'123456',scale,worldSize:'small'};
    for(const replace of [true,false]){
      app.replace=replace;
      overlay(b,app,layer=>drawTitle(layer,app,0),false);
      const hit=app.hits.find(item=>item.id===field),colors=new Set();
      for(let j=4;j<hit.h-3;j++)for(let i=3;i<hit.w-3;i++)colors.add(b.data[(hit.y+j)*b.w+hit.x+i]);
      assert.ok(colors.has(c('fff0cc')));
      assert.equal(colors.has(c('315c67')),replace);
      assert.equal(colors.has(c('efb968')),!replace);
    }
  }
});
