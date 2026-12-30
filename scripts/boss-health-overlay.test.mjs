import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, tick } from '../game/world.js';
import { restoreFight, tickArena } from '../game/boss-fight.js';
import { drawBossHealth } from '../game/boss-arena.js';
import { addStock } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { renderer } from '../game/render.js';
import { Screen, c } from '../game/art.js';

test('an equipped rabbit at the highest lava platform never obscures boss health or phase',()=>{
  const g=createGame(undefined,'rabbit',{seed:42,size:'small',generatorVersion:9});
  const portal=g.gates.find(p=>p.biome==='depths');
  const s=g.expedition={portal,x:80,y:-56,vy:0,grounded:true};
  restoreFight(s,{hp:7,phase:2,change:1,target:80},g);
  addStock(g,'springBoots',1);
  const pack={};
  editPack(g,pack,'cell:'+g.pack.cells.findIndex(c=>c?.item==='springBoots'));
  assert.ok(editPack(g,pack,'wear:feet'));
  assert.equal(g.h.springBoots,true);
  const draw=renderer(), app={mode:'play'}, expected=new Screen(512,288);
  drawBossHealth(expected,s.boss);
  const pixels=[];
  expected.data.forEach((p,i)=>{if(p)pixels.push(i);});
  assert.ok(pixels.length>1000);
  let peak=0;
  for(let i=0;i<90;i++){
    g.t+=STEP;
    tickArena(g,s,{jump:i===0},STEP);
    peak=Math.min(peak,s.y);
    const actual=draw(g,app,512,288);
    for(const k of pixels)assert.equal(actual.data[k],expected.data[k],'HUD at tick '+i);
  }
  assert.ok(peak<-110);
});

test('sky mini-boss health stays clear of the region label throughout a dive',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  g.slimes=[];g.encounters.remaining=100;g.clock=50;g.recipeNotice=0;
  const site=g.miniSites.find(p=>p.biome==='sky');
  Object.assign(g.h,{x:site.x,y:site.y,grounded:true});
  g.camY=site.y-144;g.cam=site.x-256;
  const draw=renderer();
  for(let i=0;i<=220;i++) {
    tick(g,STEP,i===0?{press:true,use:true}:{});
    if(i<200)continue;
    assert.equal(g.miniBoss.biome,'sky');
    const b=draw(g,{mode:'play'},512,288);
    for(const row of [8,9]) {
      const first=row*b.w+256-31;
      assert.ok(b.data.subarray(first,first+63).every(pixel=>pixel===c('c9d8da')),'sky health at tick '+i);
    }
  }
});

test('#289 · the fixed mini-boss bar scales with the HUD and respects combat settings',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  const site=g.miniSites.find(p=>p.biome==='sky');
  Object.assign(g.h,{x:site.x,y:site.y,grounded:true});
  g.camY=site.y-144;g.cam=site.x-256;
  tick(g,STEP,{press:true,use:true});
  assert.equal(g.miniBoss.biome,'sky');
  const draw=renderer();
  for(const [w,h] of [[512,288],[677,288],[512,337]])for(const scale of [80,90,100]){
    const frame=bars=>draw(g,{mode:'play',scale,combatOptions:{bars}},w,h).data.slice();
    const on=frame(true),off=frame(false);
    const y=Math.floor(9*scale/100),mid=Math.floor(w/2);
    const row=on.subarray(y*w+mid-36,y*w+mid+36);
    const count=row.filter(v=>v===c('c9d8da')).length;
    assert.ok(Math.abs(count-63*scale/100)<=1,[w,h,scale,count].join(' '));
    assert.notEqual(on[y*w+mid],off[y*w+mid]);
    assert.deepEqual(on.subarray(12*w,40*w),off.subarray(12*w,40*w));
  }
});
