import test from 'node:test';
import assert from 'node:assert/strict';
import {Screen} from '../game/art.js';
import {hud} from '../game/ui.js';
import {text} from '../game/type.js';
import {createGame} from '../game/world.js';
import {BEACON_ITEMS,ITEMS,itemCount} from '../game/catalog.js';
import {expand} from '../game/backpack.js';
import {insert} from '../game/stock.js';
import {packItem} from '../game/item-art.js';
import {interfaceLayer} from '../game/ui-scale.js';

test('#336 · totals span stacks without covering icons, labels or backpack clicks',()=>{
  const overlay=interfaceLayer(),screen=new Screen();
  for(const counts of [[0,9,10,99],[999,1000,9999,11111],[10000,12999,11555,10500],[0,0,59940,0]]) {
    const g=createGame();
    g.pack=expand(g.pack);
    g.pack.cells.fill(null);
    BEACON_ITEMS.forEach((id,i)=>{
      if(counts[i]) assert.equal(insert(g.pack,id,counts[i]),counts[i]);
      assert.equal(itemCount(g.bag,id),counts[i]);
    });
    for(const scale of [80,90,100]) {
      const app={mode:'play',scale};
      overlay(screen,app,b=>{
        hud(b,g,0,app);
        const expected=new Screen(b.w,b.h);
        expected.textX=b.textX;expected.textY=b.textY;
        const stacked=counts.some(n=>n>=100);
        BEACON_ITEMS.forEach((id,i)=>{
          const x=(stacked?30:20)+32*i;
          packItem(expected,x,stacked?69:70,id);
          text(expected,counts[i],stacked?x:x+9,stacked?76:67,counts[i]?'fff1c8':'bc95a0',stacked?.5:0,1,stacked?0:1);
        });
        for(let i=62*b.w;i<84*b.w;i++)if(expected.data[i])assert.equal(b.data[i],expected.data[i]);
      });
      const quest=app.hits.find(hit=>hit.id==='quest'),pack=app.hits.find(hit=>hit.id==='pack');
      assert(quest.x+quest.w<pack.x && pack.x+pack.w<screen.w);
      if(scale===100)assert.equal(pack.x,151);
      const before=screen.data.slice();
      g.newRecipes=new Set(['R001']);
      g.recipeNotice=1;
      overlay(screen,app,b=>hud(b,g,0,app));
      for(let y=pack.y;y<pack.y+pack.h;y++) for(let x=pack.x;x<pack.x+pack.w;x++)
        assert.equal(screen.data[y*screen.w+x],before[y*screen.w+x]);
      g.recipeNotice=0;
    }
    const b=new Screen(),expected=new Screen();
    hud(b,g,0,{mode:'quest'});
    const wide=counts.some(n=>n>=1000);
    BEACON_ITEMS.forEach((id,i)=>{
      const y=85+24*i;
      text(expected,counts[i],wide?128:135,y-3,counts[i]?'fff1c8':'bc95a0');
      text(expected,ITEMS[id].name,wide?161:154,y-8,'ffcb62');
    });
    for(let i=0;i<expected.data.length;i++)if(expected.data[i])assert.equal(b.data[i],expected.data[i]);
  }
});
