import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { makeSky, makeLand } from '../game/valley.js';

test('small halos use the Mac light path after rounding and clipping',t=>{
  const b=new Screen(32,32),calls=[];
  b.offsetY=-80;
  const original=globalThis.nativeLight;
  t.after(()=>{if(original===undefined)delete globalThis.nativeLight;else globalThis.nativeLight=original;});
  globalThis.nativeLight=(_data,w,h,x,y,r)=>calls.push([w,h,x,y,r]);
  b.glow(10,90,2.9,'ffc636',.31);
  b.glow(10,90,6,'ffc636',-.1);
  b.glow(-8,90,6,'ffc636',.31);
  b.glow(9.5,84.8,3.8,'ffc636',.31);
  b.glow(-3,90,6,'ffc636',.31);
  assert.deepEqual(calls,[[32,32,10,5,3],[32,32,-3,10,6]]);
});

test('deep camera skips the sky and generated valley but keeps tall pines and legacy rock',()=>{
  const sky=makeSky(),land=makeLand();
  const deep=new Screen();
  deep.offsetY=-336;
  for (const key of ['r','shade','glow','blit','p']) deep[key]=()=>assert.fail('hidden '+key);
  sky(deep,0,1.3,1,true);
  land(deep,1.3,0,true);

  const full=new Screen(512,400);
  sky(full,0,1.3,1,true);
  for(const top of [224,225,226,287,288,335,336]) {
    const crop=new Screen(512,64);
    crop.offsetY=-top;
    sky(crop,0,1.3,1,true);
    assert.deepEqual(crop.data,full.data.slice(top*512,(top+64)*512));
  }
  const old=new Screen();
  old.offsetY=-730;
  land(old,1.3,0,false);
  assert.ok(old.data.every(pixel=>pixel>>>24===255));
});

test('#257 · frozen landscape matches ordinary blit across clipping, alpha, flash and reflection', () => {
  const ordinary = new Screen(160,5), frozen = new Screen(160,5);
  for (let x=0; x<160; x++) {
    ordinary.data[x] = x;
    ordinary.data[x+160] = 0xff224400+x;
    ordinary.data[x+320] = 0x80556600+x;
    ordinary.data[x+480] = x%3 ? 0xff336600+x : 0;
    ordinary.data[x+640] = x === 159 ? 0xff443322 : 0;
  }
  frozen.data.set(ordinary.data);
  frozen.freezeLayer();
  const actual = new Screen(173,8), expected = new Screen(173,8);
  for (const x of [-160,-159,-3,0,13,170,173])
    for (const top of [-5,-2,0,5,8])
      for (const flip of [false,true]) for (const flash of [false,true]) {
        for (const b of [actual,expected]) {
          b.data.fill(0xff223344);
          b.offsetY = top;
          b.blit(b===actual ? frozen : ordinary,x,0,flip,flash);
        }
        assert.deepEqual(actual.data,expected.data,[x,top,flip,flash].join(','));
      }
});

test('#293 · clipped asymmetric spans preserve holes, reflection and flash',()=>{
  const src=new Screen(163,7),frozen=new Screen(163,7);
  for(let y=0;y<7;y++)for(let x=3*y;x<160-17*y;x++){
    const alpha=y===0?0:y%2===0?255:[0,1,127,170,171,254,255][x%7];
    src.data[y*src.w+x]=(alpha<<24)|(y<<8)|x;
  }
  frozen.data.set(src.data);
  frozen.freezeLayer();
  const actual=new Screen(31,9),expected=new Screen(31,9);
  for(let x=-164;x<=32;x++)for(const flip of [true,false])for(const flash of [true,false]){
    for(const b of [actual,expected]){
      b.data.fill(0xff998877);
      b.blit(b===actual?frozen:src,x,1,flip,flash);
    }
    assert.deepEqual(actual.data,expected.data,[x,flip,flash].join(' '));
  }
});

test('native drawing skips hidden layers but keeps one-pixel overlaps after rounding and camera shift',t=>{
  const b=new Screen(32,32),tile=new Screen(16,16);
  tile.plane=3;
  b.offsetY=-80;
  for(const name of ['nativeBlit','nativeShade','nativeLight']) {
    const original=globalThis[name];
    t.after(()=>{if(original===undefined)delete globalThis[name];else globalThis[name]=original;});
    let calls=0;
    globalThis[name]=()=>{calls++;};
    const draw=(x,y)=>{
      if(name==='nativeBlit') b.blit(tile,x,y,true);
      if(name==='nativeShade') b.shade(x,y,15.8,16.3,'ffeeaa',.5);
      if(name==='nativeLight') b.glow(x+8,y+8,12.5,'ffeeaa',.5);
    };
    for(const [x,y] of [[-21,80],[37,80],[0,59],[0,117]])draw(x,y);
    assert.equal(calls,0,name);
    for(const [x,y] of [[-15.5,80],[31.49,80],[0,64.5],[0,111.49]])draw(x,y);
    assert.equal(calls,4,name);
  }
});

test('#368 · one-pixel rectangles preserve clipping, camera shifts and independent paint hooks',()=>{
  const b=new Screen(9,7),expected=new Screen(9,7);
  b.p=()=>assert.fail('rectangle delegated to custom point handler');
  for(const shift of [-12,-2,0,3,12]){
    b.offsetY=expected.offsetY=shift;
    for(const x of [-1,-.51,-.5,0,.49,4.5,8.49,8.5,9])
      for(const y of [-.51,-.5,0,3.5,6.49,6.5,7]){
        b.data.fill(4);expected.data.fill(4);
        const color=x<1?'ff0022':0xaabbccdd;
        b.r(x,y,1,1,color);
        expected.p(x,y,color);
        assert.deepEqual(b.data,expected.data);
      }
  }
});

test('polygon rows alternate between two arms and one span without reusing stale cuts',()=>{
  const points=[-1,0,2,0,2,3,5,3,5,0,8,0,8,6,-1,6];
  for(const vertices of [points,[-1,6,8,6,8,0,5,0,5,3,2,3,2,0,-1,0]]) {
    const b=new Screen(8,6);
    b.offsetY=-1;
    b.poly(1,...vertices);
    const rows=Array.from({length:6},(_,i)=>b.data.slice(i*8,i*8+8).join(''));
    assert.deepEqual(rows,['11100111','11100111','11111111','11111111','11111111','00000000']);
  }
  const crossed=new Screen(5,5);
  crossed.poly(1,0,0,4,4,0,4,4,0);
  assert.deepEqual(Array.from(crossed.data).join(''),'11111'+'01110'+'00100'+'01110'+'00000');
});

test('#394 · one-pixel columns follow rounded height, clipping and camera offsets',()=>{
  const actual=new Screen(8,9), expected=new Screen(8,9);
  for(const offset of [-8,0,3])for(const x of [-1,-.5,4.49,7,7.5])
    for(const y of [-9,-2.5,0,7.51,10])for(const h of [-1,0,.49,.5,1,2.4,4.5,23]) {
      actual.data.fill(4);expected.data.fill(4);
      actual.offsetY=expected.offsetY=offset;
      const color=h>3?'fe8345':0x12345678;
      actual.r(x,y,1,h,color);
      for(let i=0;i<Math.round(h);i++)expected.p(x,Math.round(y)+i,color);
      assert.deepEqual(actual.data,expected.data);
    }
});

test('#500 · clipped ovals match rounded scan lines, including narrow tips and fractional offsets',()=>{
  const actual=new Screen(8,9),expected=new Screen(8,9);
  for(const offset of [-8,-.25,0,.7,3])for(const x of [-4,-.5,4.49,7,9])
    for(const y of [-3,-.5,0,7.51,10])for(const [rx,ry] of [[0,0],[0,2],[5,0],[3,6],[9,9],[4.5,1.7]]) {
      actual.data.fill(4);expected.data.fill(4);
      actual.offsetY=expected.offsetY=offset;
      const color=ry>3?'fe8345':0x12345678;
      actual.oval(x,y,rx,ry,color);
      for(let dy=-Math.round(ry);dy<=Math.round(ry);dy++){
        const u=Math.floor((Math.round(rx)+.45)*Math.sqrt(1-dy*dy/(Math.round(ry)+.35)**2));
        expected.r(Math.round(x)-u,Math.round(y)+dy,2*u+1,1,color);
      }
      assert.deepEqual(actual.data,expected.data);
    }
});

test('#528 · climbing above the lake clips its last rows and skips hidden ripples',()=>{
  const sky=makeSky();
  for(const night of [0,1]) {
    const full=new Screen(512,288);
    sky(full,50,2.1,night,true);
    for(const h of [157,158,159,160,182,205,206,210]){
      const b=new Screen(512,h);
      const rect=b.r.bind(b);
      b.r=(x,y,w,height,color)=>{
        if(['ffea9c','ffbd7e','89c7c7','bfa4c5','7799b5'].includes(color))
          assert.ok(Math.round(y)<h,'hidden ripple');
        rect(x,y,w,height,color);
      };
      sky(b,50,2.1,night,true);
      assert.deepEqual(b.data,full.data.slice(0,h*b.w));
    }
  }
});
