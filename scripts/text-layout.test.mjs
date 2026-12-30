import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { text, width } from '../game/type.js';

test('#279 · measuring and drawing resolve a caption once, including Unicode fallback',()=>{
  let reads=0;
  const caption={toString(){reads++;return 'Ёж · 42 🦊';}};
  const actual=new Screen(),expected=new Screen();
  text(actual,caption,256,100,'feab57',.5,2,2);
  assert.equal(reads,1);
  text(expected,'ЁЖ · 42 ?',256,100,'feab57',.5,2,2);
  assert.deepEqual(actual.data,expected.data);
  assert.equal(width('Ёж · 42 🦊'),width('ЁЖ · 42 ?'));
  assert.equal(width(0),width('0'));
});

test('#279 · changing counters cannot alter alignment or shadow after eviction',()=>{
  function render(){
    const b=new Screen();
    for(const scale of [1,2,3])for(const align of [0,.5,1]) {
      const row=(scale-1)*3+align*2;
      text(b,'Лисий огонь',256.5,6+row*29,'acde67',align,scale,row%3);
    }
    return b.data;
  }
  const initial=render();
  for(let i=0;i<2000;i++)width('Руда · '+i);
  assert.deepEqual(render(),initial);
  assert.equal(width('Я'.repeat(500)),500*(width('Я')+1)-1);
});

test('#296 · punctuation used by help, villagers, shops and the grimoire is not a missing glyph',()=>{
  const pixels=ch=>{
    const b=new Screen(8,8);
    text(b,ch,0,0,'ffffff',0,1,0);
    return [...b.data].map(p=>p?'1':'0').join('');
  };
  const unknown=pixels('?');
  const seen=new Set([unknown,pixels(' ')]);
  for(const ch of '()[]«»…−–'){
    const mark=pixels(ch);
    assert.ok(!seen.has(mark),ch);
    assert.ok(width(ch)<=width('?'),ch);
    seen.add(mark);
  }
  assert.equal(pixels('🦊'),unknown);
});

test('#302 · packed text preserves custom pixel colours, clipping and shadows',()=>{
  for(const k of [1,2,3])for(const shadow of [0,1,2])for(const offset of [-4,0,6]) {
    const actual=new Screen(81,32),reference=new Screen(81,32);
    actual.offsetY=reference.offsetY=offset;
    const colors=new Set();
    const surface={
      p(x,y,color){colors.add(color);reference.p(x,y,color);},
      r(x,y,w,h,color){colors.add(color);reference.r(x,y,w,h,color);},
    };
    for(const [x,y,align] of [[-3.5,-1,0],[40.4,11,.5],[85,26,1]]) {
      for(const b of [surface,actual])text(b,'Ёж · 42?',x,y,'acde67',align,k,shadow);
    }
    assert.deepEqual(colors,new Set(shadow?['20172d','acde67']:['acde67']));
    assert.deepEqual(actual.bytes,reference.bytes);
  }
});

test('#363 · in-bounds lettering agrees with individual pixels and clipped shadows at every scale',()=>{
  for(const scale of [100,90,80]){
    const actual=new Screen(513,291),reference=new Screen(513,291);
    for(const screen of [actual,reference]){
      interfaceLayer()(screen,{scale,hits:[]},layer=>{
        if(screen===reference) layer.p=layer.p.bind(layer);
        for(const [x,y,align] of [[0,0,0],[layer.w,layer.h-7,1],[257.5,23,.5],[38,97,0]]){
          text(layer,'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ',x,y,'acde67',align,1,2);
          text(layer,'[0] 123456789 «Foxlight»',x,y+12,0xffabcdef,align,1,1);
        }
      });
    }
    assert.deepEqual(actual.bytes,reference.bytes);
  }
});
