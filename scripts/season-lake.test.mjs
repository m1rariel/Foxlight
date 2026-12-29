import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, promptFor } from '../game/world.js';
import { daySeconds } from '../game/calendar.js';
import { frozenLake, wet, drawWater } from '../game/water.js';
import { stockCount } from '../game/inventory.js';
import { Screen } from '../game/art.js';

const scene=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const autumn=80+5*daySeconds,winter=autumn+3*daySeconds,spring=winter+3*daySeconds;
function run(g,n,input={}){
  for(let i=0;i<n;i++)tick(g,STEP,input);
}

test('an additional autumn mushroom follows the normal gathering timer and vanishes in winter',()=>{
  let g=scene();
  const patches=()=>g.workshopSites.filter(s=>s.item==='mushroom');
  assert.equal(patches().length,1);
  g.clock=autumn-STEP;g.used=true;
  tick(g,STEP);
  const p=patches().find(s=>s.autumn);
  assert.equal(g.map.biomeAt(p.x,p.y-1),'valley');
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true,tool:-1});
  assert.equal(promptFor(g)?.entity,p);
  tick(g,STEP,{press:true,use:true});run(g,90);
  assert.equal(stockCount(g,'mushroom'),1);
  g=reload(g);
  assert.equal(patches().length,2);
  assert.ok(patches().find(s=>s.autumn).cooldown>50);
  g.clock=winter-STEP;tick(g,STEP);
  assert.equal(patches().length,1);
  assert.equal(stockCount(g,'mushroom'),1);
});

test('walk from shore, coast over ice, reload and fall into the same water at thaw',()=>{
  let g=scene();
  const water=snapshot(g).water;
  Object.assign(g.h,{x:1992,y:160,grounded:true});
  g.clock=winter-STEP;
  assert.equal(frozenLake(g,2048,160),false);
  run(g,95,{right:true});
  assert.equal(g.h.y,160);
  assert.ok(g.h.grounded && frozenLake(g,g.h.x,160));
  const x=g.h.x;
  run(g,115);
  assert.ok(g.h.x-x>50);
  g=reload(g);
  assert.ok(frozenLake(g,g.h.x,160));
  assert.deepEqual(snapshot(g).water,water);
  g.clock=spring-STEP;
  run(g,30);
  assert.equal(frozenLake(g,g.h.x,160),false);
  assert.ok(wet(g,g.h.x,g.h.y-6));
  assert.deepEqual(snapshot(g).water,water);
});

test('only exposed natural water freezes, with a visible rim and no refill after drainage',()=>{
  const g=scene(),b=new Screen();
  const pixel=()=>{drawWater(b,g,2016,()=>{});return b.data[160*b.w+32]};
  const warm=pixel();
  g.clock=winter;
  assert.notEqual(pixel(),warm);
  assert.equal(frozenLake(g,2144,176),false);
  g.water.cells.set('2048,160',[2048,160,'honey']);
  assert.equal(frozenLake(g,2048,160),false);
  g.water.cells.delete('2048,160');
  assert.equal(frozenLake(reload(g),2048,160),false);
  g.water.cells.set('128,128',[128,128]);
  assert.equal(frozenLake(g,128,128),false);
});

test('a swimmer caught by winter can jump out onto the ice',()=>{
  const g=scene();
  Object.assign(g.h,{x:2152,y:208,grounded:false});
  g.clock=winter-STEP;
  run(g,120,{jump:true});
  run(g,120);
  assert.ok(g.h.grounded);
  assert.equal(g.h.y,160);
});

test('the original valley has an autumn mushroom even without biome metadata',()=>{
  const g=createGame();
  g.clock=autumn-STEP;g.used=true;
  tick(g,STEP);
  const p=g.workshopSites.find(s=>s.autumn);
  assert.ok(p);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true,tool:-1});
  assert.equal(promptFor(g)?.entity,p);
  tick(g,STEP,{press:true,use:true});run(g,90);
  const saved=reload(g);
  assert.equal(stockCount(saved,'mushroom'),1);
  assert.ok(saved.workshopSites.find(s=>s.autumn).cooldown>50);
});
