import test from 'node:test';
import assert from 'node:assert/strict';
import {composite} from 'pixelfx';
import {weatherAt,drawWeather} from '../game/weather.js';
import {calendar,daySeconds} from '../game/calendar.js';
import {Screen,c} from '../game/art.js';

const midnight=day=>day*daySeconds-208;
const clockFor=season=>midnight(1+season*3)+12;
const game=(clock,ground=()=>208)=>({clock,h:{x:200,y:208},map:{ground}});
const screen=(w=512,h=288)=>{const b=new Screen(w,h);b.data.fill(c('78889a'));return b;};

test('weather follows calendar seasons for 24 days and only the first 60 seconds after midnight',()=>{
  const types=['rain','storm','fog','blizzard'];
  assert.equal(weatherAt(0),null,'The initial 17:20 is dry');
  for(let day=1;day<=24;day++) {
    const start=midnight(day),expected=types[Math.floor(day/3)%4];
    assert.equal(weatherAt(start),expected,JSON.stringify({day,calendar:calendar(start)}));
    assert.equal(weatherAt(start+.01),expected);
    assert.equal(weatherAt(start+59.999),expected);
    assert.equal(weatherAt(start+60),null);
    assert.equal(weatherAt(start+daySeconds-.01),null);
    assert.equal(weatherAt(start-.01),null);
  }
  for(const clock of [undefined,NaN,Infinity,-1])assert.equal(weatherAt(clock),null);
});

test('four PixelFX effects draw deterministically and leave the game state untouched',()=>{
  const fingerprints=new Set();
  for(let season=0;season<4;season++) {
    const g=game(clockFor(season)),before=JSON.stringify(g);
    const a=screen(),b=screen();drawWeather(a,g,0);drawWeather(b,g,0);
    assert.deepEqual(a.data,b.data);
    assert.ok(a.data.some(value=>value!==c('78889a')));
    fingerprints.add(a.data.join(','));assert.equal(JSON.stringify(g),before);
  }
  assert.equal(fingerprints.size,4);
});

test('weather covers arbitrary viewport sizes without changing pixels below the surface',()=>{
  for(const [w,h]of [[1,1],[320,180],[512,288],[699,320],[1024,384]])for(let season=0;season<4;season++) {
    const b=screen(w,h),surface=Math.max(1,Math.floor(h*.72));
    const g=game(clockFor(season),()=>surface);g.h.y=surface;
    drawWeather(b,g,0);
    // A one-pixel viewport may sample a transparent gap in the fog.
    if(w>1)assert.ok(b.data.some(value=>value!==c('78889a')),w+'x'+h+' season '+season);
    for(let y=surface;y<h;y++)for(let x=0;x<w;x++)assert.equal(b.data[y*w+x],c('78889a'));
  }
});

test('camera and vertical offset mask each column in world coordinates',()=>{
  const b=screen(160,120);b.offsetY=-100;
  const ground=x=>x<1000?150:180,g=game(clockFor(0),ground);g.h.x=990;g.h.y=150;
  drawWeather(b,g,920);
  let changed=0;
  for(let x=0;x<b.w;x++)for(let y=0;y<b.h;y++) {
    if(y>=ground(x+920)-100)assert.equal(b.data[y*b.w+x],c('78889a'));
    else if(b.data[y*b.w+x]!==c('78889a'))changed++;
  }
  assert.ok(changed>0);assert.equal(b.offsetY,-100);
});

test('dry periods, underground heroes, underground views and portal rooms draw nothing',()=>{
  const cases=[game(0),game(clockFor(0)),game(clockFor(1)),game(clockFor(2))];
  cases[1].h.y=260;cases[3].expedition={};
  for(const [i,g]of cases.entries()) {
    const b=screen();if(i===2)b.offsetY=-240;
    const before=b.data.slice();drawWeather(b,g,0);assert.deepEqual(b.data,before);
  }
});

test('seeking backwards and changing seasons reproduce the same frame without animation history',()=>{
  const reference=screen();drawWeather(reference,game(clockFor(0)),0);
  for(let i=0;i<20;i++) {
    const g=game(clockFor(i%4)+i/7,()=>48);g.h.y=48;
    drawWeather(screen(64,48),g,i*16);
  }
  const replay=screen();drawWeather(replay,game(clockFor(0)),0);assert.deepEqual(replay.data,reference.data);
});

test('weather caches the finished pixels when native lighting accepts or declines a frame',()=>{
  const previous=globalThis.nativeWeatherLight;
  const render=season=>{
    const b=screen();
    drawWeather(b,game(clockFor(season)+.33),0);
    return b.data;
  };
  try {
    delete globalThis.nativeWeatherLight;
    const references=[0,1,2,3].map(render);
    let calls=0;
    globalThis.nativeWeatherLight=(color,light)=>{
      calls++;
      for(const plane of [color,light]){
        assert.ok(plane instanceof Uint32Array);
        assert.equal(plane.length,320*180);
      }
      if(calls%2)return false;
      composite({w:320,h:180,color,light},new Uint8ClampedArray(color.buffer));
      return true;
    };
    for(const [season,reference] of references.entries()){
      assert.deepEqual(render(season),reference);
      assert.deepEqual(render(season),reference);
      assert.equal(calls,season+1);
    }
  } finally {
    if(previous===undefined)delete globalThis.nativeWeatherLight;
    else globalThis.nativeWeatherLight=previous;
  }
});

test('#476 · native weather reuses only the overlap of matching camera columns',()=>{
  const previous=globalThis.nativeWeather;
  let reads=0,actual;
  const terrain=x=>100+Math.floor(x/7)*3;
  const g=game(clockFor(0),x=>{reads++;return terrain(x);});
  g.h.y=10;
  try {
    globalThis.nativeWeather=(_data,_w,_h,_source,limits)=>{
      actual=limits.slice();
      return true;
    };
    function check(cam,offset,count,w=72,h=140) {
      const b=screen(w,h);
      b.offsetY=offset;
      actual=null;
      reads=0;
      drawWeather(b,g,cam);
      assert.equal(reads,1+count); // The hero is checked even when the surface is unchanged.
      assert.deepEqual(actual,Uint32Array.from({length:w},(_,x)=>
        Math.max(0,Math.min(h,Math.ceil(terrain(x+cam)+offset)))));
    }
    check(10,0,72);
    check(10,0,0);
    check(13,0,3);
    check(12,0,1);
    check(12,5,72);
    check(-88,5,72);
    check(-88,5,72,72,110);
    check(-88,5,65,65,110);
    check(-24,5,64,65,110);
    check(-24.5,5,65,65,110);
    g.map.ground=x=>{reads++;return terrain(x);};
    check(-24.5,5,65,65,110);
  } finally {
    if(previous===undefined)delete globalThis.nativeWeather;
    else globalThis.nativeWeather=previous;
  }
});
