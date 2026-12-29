import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { bucketAt, bucketOf } from '../game/buckets.js';
import { loadWater } from '../game/water.js';
import { addStock, itemName, stockCount } from '../game/inventory.js';
import { fixtureInfo, makeFixture } from '../game/craft.js';
import { CHEST_SIZE } from '../game/chests.js';
import { editPack } from '../game/pack-controls.js';
import { locateRecipe, recipePageEntries, searchBook } from '../game/recipe-book.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { stationNames } from '../game/workshop.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const routes=[
  {id:'R172',original:'R020',type:'lava',station:'forge',item:'steel',count:2,costs:{iron:2}},
  {id:'R173',original:'R124',type:'poison',station:'alchemy',item:'healingPotion',count:1,costs:{vial:1,mint:1}},
];

function setup(station) {
  const g=createGame();
  g.used=true;
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.stations=[{item:station,x:232,y:208}];
  g.chests=[{id:1,x:248,y:208,slots:Array(CHEST_SIZE).fill(null)}];
  return g;
}

for (const {id,original,type,station,item,count,costs} of routes) {
  const full=bucketOf(type);
  const info=g=>fixtureInfo(g,item,1,id);
  const craft=g=>makeFixture(g,item,1,id);
  test(id+' · поиск по названию и результату не подменяет исходный рецепт',()=>{
    const g=setup(station), app={};
    const title=type==='lava'?'Огненная закалка':'Лечебная вытяжка';
    editPack(g,app,'craft');
    searchBook(g,app,title);
    assert.equal(recipePageEntries(g,app).entries.length,0);
    g.knownRecipes.add(original);
    addStock(g,full,1);
    assert.equal(recipePageEntries(g,app).current.recipe.id,id);
    if (id==='R173') {
      searchBook(g,app,'противоядие');
      assert.equal(recipePageEntries(g,app).entries.length,0);
    }
    searchBook(g,app,itemName(item));
    const ids=recipePageEntries(g,app).entries.map(e=>e.recipe.id);
    assert.ok(ids.includes(original) && ids.includes(id));
    assert.equal(fixtureInfo(g,item).recipe.id,original);
    assert.equal(fixtureInfo(g,item,1,'R170'),undefined);
    assert.equal(makeFixture(g,item,1,'R170'),false);
  });
  test(id+' · при двух доступных способах книга списывает только выбранный состав',()=>{
    const g=setup(station), app={};
    if (type==='lava') g.stations.push({item:'furnace',x:280,y:208});
    g.knownRecipes.add(original);
    const old=type==='lava'?{iron:2,coal:1}:{vial:1,berry:2};
    for (const bill of [old,costs]) {
      for (const [part,n] of Object.entries(bill)) addStock(g,part,n);
    }
    addStock(g,full,1);
    editPack(g,app,'craft');
    searchBook(g,app,itemName(item));
    editPack(g,app,'recipes:ready');
    const ids=()=>recipePageEntries(g,app).entries.map(e=>e.recipe.id);
    assert.deepEqual(ids(),[original,id]);
    editPack(g,app,'recipe:'+id);
    const before=snapshot(g);
    assert.equal(editPack(g,app,'make:'+original),false);
    assert.deepEqual(snapshot(g),before);
    assert.equal(editPack(g,app,'make:'+id),true);
    assert.deepEqual(ids(),[original]);
    for (const [part,n] of Object.entries(old)) assert.equal(stockCount(g,part),n);
    editPack(g,app,'recipe:'+original);
    assert.equal(editPack(g,app,'make:'+original),true);
    assert.equal(stockCount(g,item),count*2);
    assert.equal(stockCount(g,'bucket'),1);
  });

  test(id+' · набор жидкости, собственная запись книги, выдача и возврат ведра',()=>{
    let g=setup(station);
    for (const [part,n] of Object.entries(costs)) addStock(g,part,n);
    addStock(g,'bucket',1);
    assert.equal(info(g).known,false);
    assert.ok(recipeHint(id));
    loadWater(g,{water:[[288,192,type]]});
    assert.equal(bucketAt(g,288,192,'bucket'),full);
    assert.ok(g.newRecipes.has(id));
    assert.equal(stockCount(g,'bucket'),0);
    g=reload(g);
    assert.ok(g.newRecipes.has(id));
    assert.equal(fixtureInfo(g,item).recipe.id,original);
    const app={};
    editPack(g,app,'craft');
    app.selectedStation=stationNames[station];
    app.recipeFilter='ready';
    locateRecipe(g,app,id);
    const {current}=recipePageEntries(g,app);
    assert.equal(current.recipe.id,id);
    assert.deepEqual(current.recipe.output,{item,count});
    assert.deepEqual(Object.fromEntries(current.costs.map(c=>[c.item,c.count])),{...costs,[full]:1});
    assert.equal(editPack(g,app,'make:'+original),false);
    assert.equal(editPack(g,app,'make:'+id),true);
    g=reload(g);
    assert.equal(stockCount(g,item),count);
    assert.equal(stockCount(g,'bucket'),1);
    for (const part of [...Object.keys(costs),full]) assert.equal(stockCount(g,part),0);
    assert.equal(info(g).known,true);
    assert.equal(craft(g),false);
  });

  test(id+' · ведро в старом сундуке открывает рецепт без уведомления, расход из двух источников',()=>{
    let g=setup(station);
    g.chests[0].slots[0]={item:full,count:1};
    for (const [part,n] of Object.entries(costs)) addStock(g,part,n);
    g=reload(g);
    assert.equal(g.newRecipes.has(id),false);
    assert.equal(info(g).nearby,1);
    assert.equal(craft(g),true);
    g=reload(g);
    assert.equal(g.chests[0].slots[0],null);
    assert.equal(stockCount(g,item),count);
    assert.equal(stockCount(g,'bucket'),1);
  });

  test(id+' · далёкое ведро, неверная станция и нехватка места под возврат ничего не расходуют',()=>{
    const g=setup(station);
    g.knownRecipes.add(id);
    const chest=g.chests[0];
    const refuse=()=>{
      const before=snapshot(g);
      assert.equal(craft(g),false);
      assert.deepEqual(snapshot(g),before);
    };
    for (const [i,[part,n]] of Object.entries(costs).entries()) chest.slots[i]={item:part,count:n};
    assert.equal(info(g).missing,1);
    refuse();
    g.chests.push({id:2,x:376,y:208,slots:[{item:full,count:1},...Array(CHEST_SIZE-1).fill(null)]});
    assert.equal(info(g).missing,1);
    refuse();
    g.chests[1].x=312;
    g.stations[0].item='furnace';
    assert.equal(info(g).stationReady,false);
    refuse();
    g.stations[0].item=station;
    g.pack.cells=g.pack.cells.map(()=>({item:'stone',count:999}));
    g.pack.cells[0]=null;
    assert.equal(info(g).missing,0);
    assert.equal(info(g).space,false);
    refuse();
    g.pack.cells[1]=null;
    assert.equal(craft(g),true);
    assert.equal(stockCount(g,item),count);
    assert.equal(stockCount(g,'bucket'),1);
  });
}
