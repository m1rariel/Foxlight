import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../game/generator.js';
import { CELL, createGrid } from '../game/grid.js';
import { loadWater, fluidAt } from '../game/water.js';
import { workshopSites, useWorkshopSite } from '../game/workshop-sites.js';
import { workshopIcons, workshopSites as siteArt } from '../game/workshop-art.js';
import { craftIcon, paintDiscoveries } from '../game/discovery-art.js';
import { Screen } from '../game/art.js';
import { createGame, snapshot, tick, STEP, promptFor } from '../game/world.js';
import { stockCount } from '../game/inventory.js';

const seedSite=g=>g.workshopSites.find(s=>s.item==='mintSeeds');
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('mint grows on a dry accessible bank of natural water across v7-v9 maps',()=>{
  for(const generatorVersion of [7,8,9])for(const size of ['small','medium','large'])
    for(const seed of [0,1,42,147,999999]) {
      const spec={seed,size,generatorVersion},map=generateMap(spec);
      const natural={map,mapSpec:spec,grid:createGrid()};loadWater(natural);
      const sites=workshopSites(map,spec);
      const mint=sites.filter(s=>s.item==='mintSeeds');
      assert.equal(mint.length,1,JSON.stringify(spec));
      const {x,y,key}=mint[0];
      assert.equal(y,map.ground(x));
      assert.equal(fluidAt(natural,x,y-1),null);
      assert.ok(map.baseAt(x,y,'front'));
      for(const dx of [-6,6])for(const dy of [1,17,31])assert.equal(map.baseAt(x+dx,y-dy,'front'),null);
      assert.ok([...natural.water.cells.values()].some(([u,v,type='water'])=>type==='water' &&
        Math.abs(u+CELL/2-x)===CELL && Math.abs(v-y)<=CELL));
      assert.ok([-1,1].some(side=>{
        const u=x+side*CELL,v=map.ground(u);
        return Math.abs(v-y)<=CELL && !fluidAt(natural,u,v-1) && !!map.baseAt(u,v,'front');
      }));
      assert.equal(workshopSites(map,spec).find(s=>s.item==='mintSeeds').key,key);
      assert.deepEqual(natural.grid,createGrid());
    }
});

test('old maps have no invented mint source',()=>{
  for(const generatorVersion of [1,6]) {
    const spec={seed:42,size:'small',generatorVersion};
    assert.equal(workshopSites(generateMap(spec),spec).some(s=>s.item==='mintSeeds'),false);
  }
  assert.equal(seedSite(createGame()),undefined);
});

test('no natural lake means no invented bank or seed source',()=>{
  const spec={seed:42,size:'small',generatorVersion:7};
  const map={...generateMap(spec),ground:()=>208};
  assert.equal(workshopSites(map,spec).some(s=>s.item==='mintSeeds'),false);
});

test('a seed gather has a 52 second persisted cooldown and no duplicate reward',()=>{
  let g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:8});
  let site=seedSite(g);
  Object.assign(g.h,{x:site.x,y:site.y,tool:-1});
  assert.equal(promptFor(g)?.entity,site);
  assert.match(useWorkshopSite(g,site),/Семена мяты/);
  assert.equal(stockCount(g,'mintSeeds'),1);assert.equal(site.cooldown,52);
  assert.equal(useWorkshopSite(g,site),'');assert.equal(stockCount(g,'mintSeeds'),1);
  const key=site.key;
  site.cooldown=31.25;
  const saved=snapshot(g);
  // Player drainage and front-layer edits cannot move the source on reload.
  saved.water=[];
  g=createGame(JSON.parse(JSON.stringify(saved)));site=seedSite(g);
  assert.equal(site.key,key);assert.equal(site.cooldown,31.25);
  assert.equal(stockCount(g,'mintSeeds'),1);
  assert.equal(useWorkshopSite(g,site),'');
  g.noclip={};
  for(let i=0;i<32/STEP;i++)tick(g,STEP,{});
  assert.equal(site.cooldown,0);
  assert.match(useWorkshopSite(g,site),/Семена мяты/);
  assert.equal(stockCount(reload(g),'mintSeeds'),2);
});

test('a full backpack keeps the source available and invalid saved timers are ignored',()=>{
  const spec={seed:42,size:'small',generatorVersion:7};
  const g=createGame(undefined,'fox',spec),site=seedSite(g);
  for(let i=0;i<g.pack.cells.length;i++)if(!g.pack.cells[i])g.pack.cells[i]={item:'stone',count:999};
  assert.equal(useWorkshopSite(g,site),'В рюкзаке нет места');
  assert.equal(site.cooldown,0);assert.equal(stockCount(g,'mintSeeds'),0);
  for(const value of [-1,Infinity,53,'52',null]) {
    assert.equal(workshopSites(g.map,spec,{[site.key]:value}).find(s=>s.item==='mintSeeds').cooldown,0);
  }
});

test('mint icons and source use the discovery renderer and hide during cooldown',()=>{
  for(const id of ['mintSeeds','mint']) {
    const rows=workshopIcons[id];
    assert.equal(rows.length,14);assert.ok(rows.every(row=>row.length===14));
    const b=new Screen(128,96);craftIcon(b,40,40,id);
    assert.ok(b.data.some(v=>v!==0));
  }
  assert.equal(siteArt.mintSeeds.length,16);
  assert.ok(siteArt.mintSeeds.every(row=>row.length===16));
  const b=new Screen(128,96),site={item:'mintSeeds',x:40,y:60,cooldown:0};
  paintDiscoveries(b,{workshopSites:[site]},0);
  assert.ok(b.data.some(v=>v!==0));
  const empty=new Screen(128,96);
  site.cooldown=52;paintDiscoveries(empty,{workshopSites:[site]},0);
  assert.ok(empty.data.every(v=>v===0));
});
