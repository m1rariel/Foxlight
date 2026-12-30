import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { text } from '../game/type.js';
import { hud } from '../game/ui.js';
import { createGame, tick, STEP } from '../game/world.js';
import { addStock, heldMaterial, itemName, removeStock, stockCount } from '../game/inventory.js';
import { hold } from './held-material.mjs';
import { selectSlot } from '../game/pack-controls.js';
import { materialAt } from '../game/grid.js';
import { startEffect } from '../game/consumables.js';
import { interfaceLayer } from '../game/ui-scale.js';
for(const item of ['flowerBox','platform','poisonBucket']) test('#263 · exact held count for '+item,()=>{
  const g=createGame();
  addStock(g,item,12345);
  hold(g,item);
  const b=new Screen(),app={mode:'play',px:-1,py:-1,viewTop:0};
  hud(b,g,0,app);
  const expected=new Screen();
  text(expected,'ПКМ · '+itemName(item)+'  12345',18,102,'fff1c8');
  for(let y=102;y<109;y++) for(let x=18;x<240;x++){
    const i=y*b.w+x;
    assert.equal(b.data[i]===c('fff1c8'),expected.data[i]===c('fff1c8'));
  }
});

test('#343 · the held item hint leaves every meal, potion and quest caption intact',()=>{
  const g=createGame(),overlay=interfaceLayer(),screen=new Screen();
  for(const meal of [null,'soup','bakedApple','stew','berryPie','mintSalad'])
    for(const potion of [null,'defensePotion','windPotion']){
      delete g.h.meal;delete g.h.soupTime;delete g.h.potion;
      if(meal)startEffect(g.h,meal);
      if(potion)startEffect(g.h,potion);
      for(const scale of [80,90,100]){
        const app={mode:'play',scale,px:-1,py:-1,focus:meal||potion?'':'quest'};
        function paint(tool){
          g.h.tool=tool;
          screen.data.fill(0);
          overlay(screen,app,b=>hud(b,g,0,app));
          return screen.data.slice(Math.floor(84*scale/100)*screen.w,Math.round(93*scale/100)*screen.w);
        }
        const normal=paint(0),withTools=paint(1);
        assert.deepEqual(withTools,normal);
        assert.ok(app.hits.every(hit=>!hit.id.startsWith('block-')));
        if(!stockCount(g,'stone')) addStock(g,'stone',1);
        hold(g,'stone');
        assert.deepEqual(paint(g.h.tool),normal);
      }
    }
});

test('#348 · spending the last decoration leaves other shortcuts available',()=>{
  for(const item of ['flowerBox','paint']){
    const g=createGame();
    addStock(g,'bucket',1);
    addStock(g,item,1);
    hold(g,item);
    removeStock(g,item,1);
    assert.equal(heldMaterial(g),null);
    hold(g,'bucket');
    assert.equal(heldMaterial(g),'bucket');
  }
});

test('a pickaxe, wrong item or switched shortcut cannot place a queued stone',()=>{
  for(const mode of ['pickaxe','dirt','switch','mine']){
    const g=createGame();
    addStock(g,'stone',1);
    addStock(g,'dirt',1);
    if(mode==='pickaxe') selectSlot(g,{},1);
    else hold(g,mode==='dirt'?'dirt':'stone');
    const y=mode==='mine'?208:192;
    const block={x:288,y,place:mode!=='mine',material:'stone'};
    const read=()=>materialAt(g.grid,288,y,'front',g.map.baseAt);
    const before=read();
    tick(g,STEP,{block});
    if(mode==='switch'){
      assert.ok(g.h.action?.block);
      selectSlot(g,{},1);
    }
    for(let i=0;i<90;i++) tick(g,STEP);
    assert.equal(read(),before);
    assert.equal(stockCount(g,'stone'),1);
    assert.equal(g.dirt,1);
  }
});
