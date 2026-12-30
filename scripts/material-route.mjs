import { houseItem } from '../game/house.js';
import { hold } from './held-material.mjs';
import assert from 'node:assert/strict';
import { tick, STEP, promptFor } from '../game/world.js';
import { selectSlot, editPack, recipePageEntries } from '../game/pack-controls.js';
import { stockCount } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';

// Route controls never grant stock, directly edit terrain or reposition the hero.
export function run(g,n,input={}) {
  for(let i=0;i<n;i++){tick(g,STEP,input);assert.ok(g.h.hp>0&&!g.respawn);}
}
export function walk(g,x) {
  for(let attempt=0;attempt<4;attempt++) {
    for(let i=0;i<5000&&Math.abs(g.h.x-x)>1;i++) {
      const close=Math.abs(g.h.x-x)<16;
      run(g,1,{left:g.h.x>x,right:g.h.x<x,jump:!close&&g.h.grounded});
      if(close)run(g,3);
    }
    run(g,150);if(Math.abs(g.h.x-x)<2&&g.h.grounded)return;
  }
  assert.fail(JSON.stringify({x:g.h.x,y:g.h.y,target:x}));
}
export function act(g,x,y,material,jump=false) {
  if (material) hold(g,houseItem(material) ?? material);
  else assert.ok(selectSlot(g,{},1));
  run(g,1,{jump,block:{x,y,place:!!material,material}});run(g,128);
  for(let i=0;!material && !g.h.grounded && i<120;i++) run(g,1);
  assert.equal(materialAt(g.grid,x,y,'front',g.map.baseAt),material??null,
    JSON.stringify({x,y,hero:{x:g.h.x,y:g.h.y,hp:g.h.hp},material}));
}
export function craft(g,id,place=false) {
  const app={};editPack(g,app,'craft');
  for(let i=0;!recipePageEntries(g,app).entries.some(e=>e.recipe.id===id)&&i<100;i++)editPack(g,app,'recipes:next');
  assert.ok(recipePageEntries(g,app).entries.some(e=>e.recipe.id===id),id);
  editPack(g,app,'recipe:'+id);
  const suffix=id==='R001'?'Workbench':':'+id;
  assert.ok(editPack(g,app,'make'+suffix),id+' '+app.packHint);
  if(place)assert.ok(editPack(g,app,'place'+suffix),id+' '+app.packHint+' '+JSON.stringify({
    x:g.h.x,y:g.h.y,face:g.h.face,benches:g.workbenches,stations:g.stations}));
}

export function logs(g,count){
  walk(g,32);
  const tree=g.nodes.find(n=>n.kind==='tree'&&n.x===32);
  assert.ok(tree);
  for(let log=0;log<count;log++) {
    for(let t=0;tree.respawn>0&&t<55/STEP;t++)run(g,1);
    assert.equal(tree.respawn,0);
    assert.ok(selectSlot(g,{},2));assert.equal(promptFor(g,2)?.x,tree.x);
    for(let hit=0;hit<3;hit++){run(g,1,{press:true,attack:true});run(g,90);}
    assert.equal(stockCount(g,'wood'),log+1);
  }
}
