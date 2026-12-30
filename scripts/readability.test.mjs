import test from 'node:test';
import assert from 'node:assert/strict';
import { launcher } from '../game/launcher.js';
import { Screen } from '../game/art.js';
import { text } from '../game/type.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { createGame } from '../game/world.js';
import { addStock } from '../game/inventory.js';
import { recipePage, searchBook } from '../game/recipe-book.js';

function boot(files) {
  const game=launcher({storage:{slots:()=>[...files.keys()].filter(k=>k.startsWith('foxlight.slot.')),
    probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v),createSlot:(k,v)=>!!files.set(k,v)},
    sound:{play(){},enable(){}},fullscreen(){}});
  let time=0;
  const frame=()=>game.frame(time+=40,512,288);
  const click=(x,y,id)=>{
    frame();
    assert.equal(game.point(x,y)?.id,id);
    game.pointerDown(0,x,y,false,false);
    game.release(0,x,y);
  };
  return {game,frame,click};
}
test('#621 · world creation saves each training choice separately from difficulty',()=>{
  for(const [n,mode] of ['novice','standard','off'].entries()) {
    const files=new Map(), {game,click,frame}=boot(files);
    game.keyDown('Enter');
    for(let i=0;i<n;i++)click(200,244,'training');
    click(357,246,'launch');
    const data=JSON.parse(files.get(files.get('foxlight.last.v1')));
    assert.equal(data.guide?.mode??'off',mode);
    assert.equal(data.rules?.mode??1,1);
    frame();
    game.keyDown('KeyQ');game.keyDown('KeyG');frame();
    assert.equal(game.status().mode,'guide');
    game.keyDown('Escape');
    assert.equal(game.status().mode,'quest');
  }
});
test('#621 · search uses the exact refusal names after discovery',()=>{
  const g=createGame(),app={recipeQuery:''};
  for(const [metal,name,id] of [['copper','медный топор','R060'],['bronze','Бронзовая кирка','R063'],['iron','железный топор','R068'],['steel','стальная кирка','R071']]) {
    addStock(g,metal,1);
    searchBook(g,app,name);
    assert.ok(recipePage(g,app).recipes.some(r=>r.id===id),name);
  }
});
test('#622 · scroll increments, persisted type size and clickable menu after restart',()=>{
  const files=new Map(),{game,frame,click}=boot(files);
  click(380,190,'settings');
  click(200,245,'font');click(200,245,'font');
  for(const scale of [95,90,85,80]) {
    frame();game.point(240,144-71*game.status().scale/100);
    game.wheel(1);
    assert.equal(game.status().scale,scale);
    assert.equal(game.status().fontHeight,9);
  }
  const second=boot(files);
  assert.equal(second.game.status().fontHeight,9);
  assert.equal(second.game.status().scale,80);
  second.click(355,181,'settings');
  second.click(210,224,'font');
  assert.equal(second.game.status().fontHeight,7);
});
test('#622 · 15 combinations keep ink visible and preserve layout width',()=>{
  const layer=interfaceLayer(),b=new Screen();
  for(const scale of [80,85,90,95,100])for(const fontHeight of [7,8,9]){
    b.data.fill(0);
    layer(b,{scale,fontHeight,hits:[]},l=>text(l,'Мир',40,40,'ffffff',0,1,0));
    const rows=new Set();
    b.data.forEach((v,i)=>{if(v)rows.add(Math.floor(i/b.w));});
    assert.ok(rows.size>=Math.floor(fontHeight*scale/100));
    if(scale===100)assert.equal(rows.size,fontHeight);
  }
});
