import { usePick } from './pickaxe-route.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame, snapshot, STEP, tick, promptFor } from '../game/world.js';
import { BEACON } from '../game/valley.js';
import { editBlock, blocked } from '../game/terrain.js';
import { stockCount } from '../game/stock.js';
import { editPack, recipePageEntries } from '../game/pack-controls.js';
import { fixtureInfo, RECIPES } from '../game/craft.js';
import { recipeHint } from '../game/recipe-discovery.js';

const spec = {size:'small',seed:147,generatorVersion:7};
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function stand(g,x,y=g.map.ground(x)) {
  Object.assign(g.h,{x,y,grounded:true,vx:0,vy:0});
  assert.equal(blocked(g,x,y),false);
}
function interact(g,type) {
  assert.equal(promptFor(g)?.type,type);
  tick(g,STEP,{press:true,use:true});
  for (let i=0;i<90;i++) tick(g,STEP);
}
function craft(g,id,place=false) {
  const app = {};
  editPack(g,app,'craft');
  while (!recipePageEntries(g,app).entries.some(info=>info.recipe.id===id)) {
    const page = app.recipePage;
    editPack(g,app,'recipes:next');
    assert.equal(app.recipePage,page+1,id);
  }
  editPack(g,app,'recipe:'+id);
  const action = id==='R001' ? 'Workbench' : ':'+id;
  assert.ok(editPack(g,app,'make'+action),id+' '+app.packHint);
  if (place) assert.ok(editPack(g,app,'place'+action),'place '+id+' '+app.packHint);
}

test('153 unique catalog entries with one discovery method each and no ore exchange',()=>{
  const text = readFileSync(new URL('./fixtures/recipes.md',import.meta.url),'utf8');
  const rows = text.split('\n').filter(line=>line.startsWith('|R')).map(line=>line.split('|'));
  assert.deepEqual(rows.map(row=>row[1]),Array.from({length:160},(_,i)=>i+1)
    .filter(n=>n<22 || n>28).map(n=>'R'+String(n).padStart(3,'0')));
  const totals = {};
  for (const row of rows) {
    assert.equal(row.length,8);
    const [method,source] = row[6].split(' · ');
    assert.ok(source);
    totals[method]=(totals[method]??0)+1;
  }
  assert.deepEqual(totals,{'Материал':89,'Чертёж':32,'Житель':16,'Исследование':16});
  for (const recipe of RECIPES.slice(2)) assert.ok(recipeHint(recipe.id));
});

test('Discovery restores only valid unique recipe IDs and keeps the two world slots independent',()=>{
  const g = createGame({...snapshot(createGame()),knownRecipes:['R150','R150','R024',null,'R999',{},['R003']],
    newRecipes:['R150','R150','R003']});
  assert.deepEqual(snapshot(g).knownRecipes,['R150']);
  assert.deepEqual(snapshot(g).newRecipes,['R150']);
  assert.equal(createGame(undefined,'fox',spec).knownRecipes.size,0);
  assert.equal(g.recipeSites.cache,null);
  assert.equal(fixtureInfo(g,'fence').ready,false);
});

test('Unlit beacon and missing workbench withhold their recipes, then study and conversation persist',()=>{
  for (const map of [undefined,spec]) {
    let g = createGame(undefined,'fox',map);
    stand(g,g.recipeSites.carpenter.x);
    interact(g,'carpenter');
    assert.equal(g.knownRecipes.has('R150'),false);
    stand(g,BEACON);
    interact(g,'beacon');
    assert.equal(g.knownRecipes.has('R157'),false);
    g.bag=[1,1,1,1];
    interact(g,'beacon');
    assert.ok(g.lit);
    assert.equal(g.knownRecipes.has('R157'),false);
    interact(g,'studyFire');
    g = reload(g);
    assert.equal(promptFor(g)?.type,'beaconMenu');
    assert.ok(g.knownRecipes.has('R157'));
    assert.equal(g.bag[1],0);
    assert.ok(g.knownRecipes.has('R003'));
  }
});

test('Four world sources to finished batches, seed 147. Relocate between sites, acquire all crafting inputs in game',()=>{
  let g = createGame(undefined,'fox',spec);
  for (const r of RECIPES.slice(2)) assert.equal(fixtureInfo(g,r.output.item).known,false);
  // Only movement between sites is skipped. Use the actual tree timer, axe and ore cells.
  // Wait out each regrowth at the tree inside the protected home area.
  stand(g,32);
  const tree=g.nodes.find(n=>n.kind==='tree' && n.x===32);
  for (let i=0;i<26;i++) {
    for(let n=0;tree.respawn>0 && n<54/STEP;n++) tick(g,STEP);
    for(let swing=0;swing<3;swing++) interact(g,'tree');
    assert.equal(g.bag[2],i+1);
  }
  assert.ok(g.knownRecipes.has('R030'));
  g.h.tool=1;
  assert.equal(stockCount(g,'ironOre'),0);
  assert.equal(stockCount(g,'stone'),0);
  let minedStone=0;
  // Relocate between shaft mouths, then mine each cell with the current tool.
  function shaft(x,ore,count) {
    for(let y=g.map.ground(x);y<960 && stockCount(g,ore)<count;y+=16) {
      stand(g,x,y);
      const item=g.map.baseAt(x,y,'front');
      if(!item) continue;
      assert.equal(editBlock(g,{x,y})?.material,item);
      if(item==='stone')minedStone++;
    }
  }
  shaft(872,'copperOre',9);
  shaft(712,'copperOre',10);
  stand(g,264);
  g.h.face=1;
  craft(g,'R001',true);
  craft(g,'R003',true);
  for(let i=0;i<5;i++) craft(g,'R012');
  craft(g,'R059');
  usePick(g,'gearR059');
  shaft(-760,'tinOre',2);
  stand(g,264);
  craft(g,'R013');
  craft(g,'R019');
  craft(g,'R063');
  usePick(g,'gearR063');
  for(let x=-648;x<0 && stockCount(g,'ironOre')<10;x+=16) {
    for(let y=40*16;y<60*16;y+=16) if(g.map.baseAt(x,y,'front')==='ironOre') {
      shaft(x,'ironOre',10);
      break;
    }
  }
  assert.ok(minedStone>=17);
  assert.deepEqual([g.bag[1],stockCount(g,'ironOre'),g.ore],[minedStone-8,10,0]);
  assert.ok(g.knownRecipes.has('R003') && g.knownRecipes.has('R014'));
  assert.equal(g.knownRecipes.has('R024'),false);
  stand(g,264);
  for(let i=0;i<5;i++) craft(g,'R014');
  g.h.face=-1;
  craft(g,'R004',true);
  craft(g,'R035');
  craft(g,'R030');
  craft(g,'R030');
  assert.equal(fixtureInfo(g,'fence').known,false);
  stand(g,g.recipeSites.carpenter.x);
  interact(g,'carpenter');
  interact(g,'carpenter');
  assert.ok(g.knownRecipes.has('R150'));
  stand(g,g.recipeSites.cache.x);
  interact(g,'blueprint');
  assert.ok(g.knownRecipes.has('R153'));
  g=reload(g);
  assert.notEqual(promptFor(g)?.type,'blueprint');
  stand(g,264);
  craft(g,'R150');
  craft(g,'R153');
  assert.equal(stockCount(g,'nail'),6);
  assert.equal(stockCount(g,'plank'),1);
  // Resume at an already lit beacon, as for a returning player.
  g=createGame({...snapshot(g),lit:true,knowsSpark:true,x:BEACON,y:g.map.ground(BEACON)});
  interact(g,'studyFire');
  stand(g,264);
  craft(g,'R157');
  g=reload(reload(g));
  assert.deepEqual(['wood','stone','ore','iron','ironOre','fence','paving','campfire'].map(k=>stockCount(g,k)),[0,minedStone-17,0,0,0,3,4,1]);
  assert.deepEqual(snapshot(g).knownRecipes.sort(),[
    'R003','R004','R005','R006','R007','R008','R009','R012','R013','R014','R019','R020',
    'R029','R030','R034','R035','R039','R041','R043','R045','R047','R048','R049','R050',
    'R052','R054','R059','R060','R062','R063','R064','R066','R067','R068','R069','R070',
    'R073','R079','R080','R081','R082','R083','R085','R086','R087','R088','R089','R091',
    'R092','R093','R094','R095','R134','R135','R140','R141','R144','R149','R150','R153',
    'R157','R161','R162','R164','R165','R166','R167','R168','R169','R170','R174','R243',
  ]);
  assert.equal(new Set(snapshot(g).knownRecipes).size,72);
});

test('First desert ruins offer a reachable interaction at their surface across biome versions',()=>{
  for (const size of ['small','medium','large']) for (const seed of [0,1,147,999999]) {
    for (const generatorVersion of [3,4,5,6,7]) {
      const map = {size,seed,generatorVersion};
      const g = createGame(undefined,'fox',map);
      const cache = g.recipeSites.cache;
      assert.ok(cache, JSON.stringify(map));
      const x=Math.floor(cache.x/16)*16+8;
      stand(g,x);
      assert.equal(promptFor(g)?.type,'blueprint',JSON.stringify(map));
      interact(g,'blueprint');
      assert.ok(g.knownRecipes.has('R153'),JSON.stringify(map));
      assert.notEqual(promptFor(g)?.type,'blueprint');
    }
  }
});
