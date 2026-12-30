import { locateRecipe } from '../game/recipe-book.js';
import { stationNames } from '../game/workshop.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, promptFor, growth, beds } from '../game/world.js';
import { stockCount, addStock } from '../game/inventory.js';
import { RECIPES, makeFixture } from '../game/craft.js';
import { placeStation } from '../game/chest-placement.js';
import { recipePageEntries, editPack } from '../game/pack-controls.js';

const world = (seed=147,size='small') => createGame(undefined,'fox',{seed,size,generatorVersion:7});
const find = (g,item) => g.workshopSites.find(s=>s.item===item);
function stand(g,{x,y}) {
  Object.assign(g.h,{x,y,vx:0,vy:0,grounded:true});
}
function wait(g,seconds) {
  for(let i=0;i<seconds/STEP;i++) tick(g,STEP);
}
function interact(g,item) {
  const site=find(g,item);
  stand(g,site);
  assert.equal(promptFor(g)?.entity,site);
  tick(g,STEP,{press:true,use:true});
  wait(g,0.75);
}

test('All eleven workshop sites can be targeted on each map size',()=>{
  for(const size of ['small','medium','large']) for(const seed of [0,1,42,999999]) {
    const g=world(seed,size);
    assert.equal(new Set(g.workshopSites.map(s=>s.item)).size,11);
    for(const site of g.workshopSites) {
      stand(g,site);
      assert.equal(promptFor(g)?.entity,site);
      if(site.item==='mintSeeds'){
        assert.ok([...g.water.cells.values()].some(([u,v,type='water'])=>type==='water' &&
          Math.abs(u+8-site.x)===16 && Math.abs(v-site.y)<=16));
        continue;
      }
      const zone={farmer:'jungle',herbalist:'jungle',mushroom:'mushroom',crystal:'crystal',altar:'crystal',sand:'desert',sample:'depths',forgeRuin:'depths'};
      assert.equal(g.map.biomeAt(site.x,site.y),zone[site.item]??'valley');
    }
  }
});

test('Gathering, cooldowns and discoveries persist across reload',()=>{
  let g=world();
  for(const item of ['berry','fiber','crystal','sand']) {
    interact(g,item);
    assert.equal(stockCount(g,item),1,item);
    assert.ok(find(g,item).cooldown>51);
    assert.notEqual(promptFor(g)?.entity,find(g,item));
  }
  for(const item of ['altar','sample','forgeRuin']) interact(g,item);
  stand(g,find(g,'fiber'));
  g=createGame(snapshot(g));
  for(const id of ['R010','R011','R021','R031','R032','R160']) assert.ok(g.knownRecipes.has(id),id);
  for(const item of ['berry','fiber','crystal','sand']) assert.ok(find(g,item).cooldown>40);
  wait(g,52);
  for(const item of ['berry','fiber','crystal','sand']) {
    interact(g,item);
    assert.equal(stockCount(g,item),2);
  }
});

test('Villagers require a berry and a harvest and never charge twice',()=>{
  const g=world();
  interact(g,'farmer');
  interact(g,'herbalist');
  assert.ok(!g.knownRecipes.has('R124')&&!g.knownRecipes.has('R129'));
  interact(g,'berry');
  interact(g,'herbalist');
  assert.equal(stockCount(g,'berry'),0);
  assert.ok(g.knownRecipes.has('R124'));
  addStock(g,'berry',1);
  interact(g,'herbalist');
  assert.equal(stockCount(g,'berry'),1);
  stand(g,{x:beds[0],y:g.map.ground(beds[0])});
  tick(g,STEP,{press:true,use:true});
  wait(g,growth+1);
  assert.equal(promptFor(g).type,'pick');
  tick(g,STEP,{press:true,use:true});
  wait(g,1);
  interact(g,'farmer');
  assert.ok(g.knownRecipes.has('R129'));
});

test('Craft and install seven kits by a workbench, reload and use only their own recipe',()=>{
  for(const kit of RECIPES.filter(r=>r.id>='R005'&&r.id<='R011')) {
    const item=kit.output.item;
    let g=createGame({...snapshot(world()),x:264,y:208,workbenches:[{x:280,y:208}],knownRecipes:[kit.id]});
    for(const cost of kit.inputs) assert.ok(addStock(g,cost.item,cost.count));
    assert.ok(makeFixture(g,item),item);
    stand(g,{x:264,y:208});
    g.h.face=-1;
    assert.ok(placeStation(g,item));
    g=createGame(snapshot(g));
    assert.deepEqual(g.stations,[{item,x:248,y:208}]);
    const app={chestOpen:true,chestCraft:true,selectedStation: stationNames[item]};
    const {entries,pages}=recipePageEntries(g,app);
    const all=Array.from({length:pages},(_,recipePage)=>recipePageEntries(g,{...app,recipePage}).entries).flat();
    if (item === 'sawmill') {
      assert.deepEqual(entries.map(e=>e.recipe.id), ['R134','R135','R136','R137','R138','R139']);
      assert.ok(entries.slice(1).every(e=>!e.known));
      assert.deepEqual(all.slice(6).map(e=>e.recipe.id),['R140','R141','R142','R143','R144','R145','R148','R161','R162','R171']);
    } else if (item==='enchanting') {
      assert.deepEqual(entries.map(e=>e.recipe.id),['R160','R163']);
    } else if(item==='jeweler'){
      assert.deepEqual(all.map(e=>e.recipe.id).sort(),['R037',...Array.from({length:15},(_,i)=>'R'+(109+i)),
        'R176','R177','R180','R182','R205','R206','R207','R208','R209','R212','R213','R214','R217',
        'R218','R221','R223','R224','R225','R226','R230','R231','R232','R233','R234']);
    } else if (item==='forge' || item==='alchemy') {
      const ids=['R021','R172','R055','R056','R057','R058','R075','R076','R077','R078','R103','R104','R105','R106','R107','R108',
        'R198','R199','R200','R201'];
      assert.deepEqual(all.map(e=>e.recipe.id).sort(),item==='forge'?ids.sort():['R124','R125','R126','R127','R128','R173','R244','R245','R246','R247']);
      assert.equal(all.find(e=>e.recipe.id===(item==='forge'?'R172':'R173')).known,false);
    } else assert.deepEqual(all.map(e=>e.recipe.id),item==='loom'?['R031','R146','R147','R185']:
      ['R129','R130','R131','R132','R133','R235','R236','R237','R238','R239','R240','R241','R242']);
    const {recipe}=item==='forge'?all.find(e=>e.recipe.id==='R021'):entries[0];
    g.knownRecipes.add(recipe.id);
    for(const cost of recipe.inputs) assert.ok(addStock(g,cost.item,cost.count));
    addStock(g,'wood',6);
    assert.equal(editPack(g,app,'make:R002'),false);
    assert.equal(stockCount(g,'wood'),6);
    locateRecipe(g,app,recipe.id);
    editPack(g,app,'recipe:'+recipe.id);
    assert.ok(editPack(g,app,'make:'+recipe.id));
    assert.equal(stockCount(g,recipe.output.item),recipe.output.count,item);
  }
});
