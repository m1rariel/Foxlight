import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, promptFor } from '../game/world.js';
import { generateMap } from '../game/generator.js';
import { workshopSites } from '../game/workshop-sites.js';
import { stockCount } from '../game/inventory.js';
import { Screen } from '../game/art.js';
import { craftIcon, paintDiscoveries } from '../game/discovery-art.js';
import { workshopIcons, workshopSites as sourceArt } from '../game/workshop-art.js';

const spec={seed:42,size:'small',generatorVersion:9};
const source=g=>g.workshopSites.find(s=>s.item==='mushroom');
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function stand(g) {
  const site=source(g);
  Object.assign(g.h,{x:site.x,y:site.y,vx:0,vy:0,grounded:true,tool:-1,inv:100});
  return site;
}
function use(g) {
  tick(g,STEP,{press:true,use:true});
  for(let i=0;i<90;i++)tick(g,STEP,{});
}

test('each supported map has one clear, approachable mushroom-forest source',()=>{
  for(const generatorVersion of [3,4,5,6,7,8,9])for(const size of ['small','medium','large'])
    for(const seed of [0,1,42,147,999999]) {
      const params={seed,size,generatorVersion},map=generateMap(params);
      const sites=workshopSites(map,params).filter(s=>s.item==='mushroom');
      assert.equal(sites.length,1,JSON.stringify(params));
      const {x,y}=sites[0];
      assert.equal(map.biomeAt(x,y-1),'mushroom');
      assert.equal(y,map.ground(x));
      for(const dx of [-6,6]) {
        assert.ok(map.baseAt(x+dx,y,'front'));
        for(const dy of [1,17,31])assert.equal(map.baseAt(x+dx,y-dy,'front'),null);
      }
      assert.ok([-1,1].some(d=>Math.abs(map.ground(x+16*d)-y)<=16));
    }
});

test('E gathers one mushroom by hand, repeat is blocked and loading keeps the timer',()=>{
  let g=createGame(undefined,'fox',spec),site=stand(g);
  assert.equal(promptFor(g)?.entity,site);
  assert.equal(promptFor(g).label,'Собрать гриб');
  use(g);
  assert.equal(stockCount(g,'mushroom'),1);
  assert.ok(site.cooldown>51 && site.cooldown<52);
  const key=site.key,cooldown=site.cooldown;
  use(g);assert.equal(stockCount(g,'mushroom'),1);
  assert.ok(site.cooldown<cooldown);
  g=reload(g);site=stand(g);
  assert.equal(site.key,key);
  assert.equal(stockCount(g,'mushroom'),1);
  assert.ok(site.cooldown>50);
  use(g);assert.equal(stockCount(g,'mushroom'),1);
  g.noclip={};
  for(let i=0;i<52/STEP;i++)tick(g,STEP,{});
  delete g.noclip;
  stand(g);assert.equal(site.cooldown,0);
  use(g);
  assert.equal(stockCount(reload(g),'mushroom'),2);
});

test('full backpack refuses actual E gathering without consuming the source',()=>{
  const g=createGame(undefined,'fox',spec),site=stand(g);
  for(let i=0;i<g.pack.cells.length;i++)if(!g.pack.cells[i])g.pack.cells[i]={item:'stone',count:999};
  use(g);
  assert.equal(site.cooldown,0);assert.equal(stockCount(g,'mushroom'),0);
  const slot=g.pack.cells.findIndex(c=>c?.item==='stone');
  g.pack.cells[slot]=null;
  stand(g);use(g);
  assert.equal(stockCount(g,'mushroom'),1);assert.ok(site.cooldown>51);
});

test('E uses the hand even with a selected pickaxe and old valley maps get no fabricated forest source',()=>{
  const g=createGame(undefined,'fox',spec),site=stand(g);
  g.h.tool=1;
  assert.notEqual(promptFor(g,1)?.entity,site);
  assert.equal(promptFor(g)?.slot,3);
  tick(g,STEP,{press:true,use:true});
  assert.equal(g.h.action.tool,3);
  for(let i=0;i<90;i++)tick(g,STEP,{});
  assert.equal(stockCount(g,'mushroom'),1);
  assert.equal(source(createGame()),undefined);
});

test('an existing save with no mushroom data gains a fresh source and keeps its inventory',()=>{
  const original=createGame(undefined,'fox',spec),saved=snapshot(original);
  delete saved.workshopTimers;
  const g=createGame(JSON.parse(JSON.stringify(saved)));
  assert.ok(source(g));assert.equal(source(g).cooldown,0);
  assert.equal(stockCount(g,'mushroom'),0);
  assert.deepEqual(snapshot(g).bag,saved.bag);
  stand(g);use(g);assert.equal(stockCount(reload(g),'mushroom'),1);
});

test('v3-v6 existing forest saves support actual E collection and restore its cooldown',()=>{
  for(const generatorVersion of [3,4,5,6]) {
    let g=createGame(undefined,'fox',{...spec,generatorVersion});
    const saved=snapshot(g);delete saved.workshopTimers;
    g=createGame(JSON.parse(JSON.stringify(saved)));
    const site=stand(g);
    assert.equal(g.map.biomeAt(site.x,site.y-1),'mushroom');
    assert.equal(promptFor(g)?.entity,site);
    use(g);assert.equal(stockCount(g,'mushroom'),1);
    g=reload(g);
    assert.equal(stockCount(g,'mushroom'),1);
    assert.ok(source(g).cooldown>51);
    stand(g);use(g);assert.equal(stockCount(g,'mushroom'),1);
  }
});

test('mushroom source and inventory icon render through the existing discovery pipeline',()=>{
  const icon=workshopIcons.mushroom,plant=sourceArt.mushroom;
  assert.equal(icon.length,14);assert.ok(icon.every(row=>row.length===14));
  assert.equal(plant.length,16);assert.ok(plant.every(row=>row.length===18));
  const b=new Screen(128,96);craftIcon(b,32,32,'mushroom');
  assert.ok(b.data.some(v=>v!==0));
  const ready=new Screen(128,96),g={workshopSites:[{item:'mushroom',x:60,y:60,cooldown:0}]};
  paintDiscoveries(ready,g,0);assert.ok(ready.data.some(v=>v!==0));
  g.workshopSites[0].cooldown=52;
  const waiting=new Screen(128,96);paintDiscoveries(waiting,g,0);
  assert.ok(waiting.data.every(v=>v===0));
});

test('walk west from spawn to the mushroom, gather by E and reload',async()=>{
  const {walk,run}=await import('./material-route.mjs');
  for(const generatorVersion of [3,7,9]){
    const g=createGame(undefined,'fox',{...spec,generatorVersion});
    walk(g,source(g).x);
    assert.equal(promptFor(g)?.entity,source(g));
    run(g,1,{use:true,press:true});
    run(g,90);
    const saved=reload(g);
    assert.equal(stockCount(saved,'mushroom'),1);
    assert.ok(source(saved).cooldown>51);
  }
});
