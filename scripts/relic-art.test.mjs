import test from 'node:test';
import assert from 'node:assert/strict';
import { c, surface } from '../game/art.js';
import { drawRelic } from '../game/relic-art.js';

const ids=[127,128,129,131,133].flatMap(room=>['a','b','c'].map(s=>'relic'+room+s));
const outline=c('1d1427');
const icon=item=>{
  const b=surface(15,15);
  assert.equal(drawRelic(b,7.5,7.5,item),true,item);
  return [...b.data];
};

function luminance(color) {
  const [r,g,b]=[0,8,16].map(shift=>{
    const v=((color>>>shift)&255)/255;
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
  });
  return .2126*r+.7152*g+.0722*b;
}

test('all 15 relics fit the craftIcon stamp, including the camera offset',()=>{
  for(const id of ids) {
    const b=surface(32,32);
    b.offsetY=-5;
    assert.equal(drawRelic(b,16,21,id),true);
    const pixels=icon(id);
    for(let y=0;y<32;y++) for(let x=0;x<32;x++) {
      const inside=x>=8 && x<23 && y>=8 && y<23;
      assert.equal(b.data[y*32+x],inside?pixels[(y-8)*15+x-8]:0,id);
    }
    const painted=pixels.flatMap((p,i)=>p?[i]:[]);
    for(const coords of [painted.map(i=>i%15),painted.map(i=>Math.floor(i/15))]) {
      assert.ok(Math.max(...coords)-Math.min(...coords)>=9,id);
      assert.ok(Math.abs(Math.max(...coords)+Math.min(...coords)-14)<=2,id);
    }
  }
});

test('each relic has highlights against both filled and selected pack cells',()=>{
  for(const id of ids) {
    const pixels=icon(id).filter(Boolean);
    assert.ok(new Set(pixels).size>=5,id);
    assert.ok(pixels.filter(p=>p!==outline).length>=50,id);
    for(const bg of ['342637','654039']) {
      const bright=pixels.filter(p=>(luminance(p)+.05)/(luminance(c(bg))+.05)>=3);
      assert.ok(bright.length>=16,id+' on '+bg+' has '+bright.length+' highlights');
    }
  }
});

test('105 pairs retain distinct silhouettes without hue or rarity markers',()=>{
  const masks=ids.map(id=>icon(id).map(p=>p!==0 && p!==outline));
  for(let i=0;i<ids.length;i++) for(let j=0;j<i;j++) {
    const delta=masks[i].filter((filled,k)=>filled!==masks[j][k]).length;
    assert.ok(delta>=30,ids[i]+' / '+ids[j]+' differ by '+delta+' pixels');
  }
});

test('unknown ids leave the existing buffer intact and allow the caller to fall back',()=>{
  const b=surface(15,15);
  b.data.fill(c('342637'));
  for(const item of ['relic127','relic127d','relic130a','relic133A','wood','toString','__proto__',null,undefined,{}])
    assert.equal(drawRelic(b,7,7,item),false);
  assert.ok(b.data.every(p=>p===c('342637')));
});
