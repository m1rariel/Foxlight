import assert from 'node:assert/strict';
import { tick, STEP } from '../game/world.js';
import { editPack, recipePageEntries } from '../game/pack-controls.js';

// Route controls never grant stock, directly edit terrain or reposition the hero.
export function run(g,n,input={}) {
  for(let i=0;i<n;i++){tick(g,STEP,input);assert.ok(g.h.hp>0&&!g.respawn,JSON.stringify([g.h.x,g.h.y,g.slimes.slice(0,2).map(m=>[m.x,m.hp]),g.t]));}
}
export function walk(g,x) {
  for(let i=0;i<1500;i++) {
    const dx=x-g.h.x;
    if (Math.abs(dx)<1 && g.h.grounded && !g.h.vx) return;
    const stop=g.h.vx*Math.abs(g.h.vx)/(2*960);
    run(g,1,{left:dx-stop<-.5,right:dx-stop>.5,jump:Math.abs(dx)>32 && g.h.grounded});
  }
  assert.fail(JSON.stringify({x:g.h.x,y:g.h.y,target:x}));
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
