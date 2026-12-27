import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, snapshot, STEP, tick, promptFor} from '../game/world.js';
import {RECIPES, fixtureInfo, makeFixture} from '../game/craft.js';
import {addStock, removeStock, stockCount, itemName} from '../game/inventory.js';
import {editPack, recipePageEntries} from '../game/pack-controls.js';
import {searchBook} from '../game/recipe-book.js';
import {craftIcon} from '../game/discovery-art.js';
import {workshopCategories} from '../game/workshop.js';

const recipes=[
  ['R012','copper',1,{copperOre:2,wood:1}],
  ['R013','tin',1,{tinOre:2,wood:1}],
  ['R014','iron',1,{ironOre:2,wood:1}],
  ['R015','silver',1,{silverOre:2,wood:1}],
  ['R016','gold',1,{goldOre:2,wood:1}],
  ['R017','cobalt',1,{cobaltOre:2,wood:1}],
  ['R018','titanium',1,{titaniumOre:2,wood:1}],
  ['R019','bronze',3,{copper:2,tin:1,wood:1}],
  ['R020','steel',2,{iron:2,coal:1}],
  ['R021','deepAlloy',2,{titanium:1,cobalt:1,coal:1}],
  ['R029','coal',2,{wood:2}],
];
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const station=item=>({x:280,y:208,item});
function refused(g,item) {
  const before=snapshot(g);
  assert.equal(fixtureInfo(g,item).ready,false);
  assert.equal(makeFixture(g,item),false);
  assert.deepEqual(snapshot(g),before);
}
function fromBook(g,id,item) {
  const app={};
  editPack(g,app,'craft');
  searchBook(g,app,itemName(item));
  assert.ok(recipePageEntries(g,app).entries.some(info=>info.recipe.id===id && info.known));
  editPack(g,app,'recipe:'+id);
  assert.equal(recipePageEntries(g,app).current.recipe.id,id);
  assert.ok(editPack(g,app,'make:'+id),app.packHint);
}

for(const [id,item,count,costs] of recipes)test(id+' exact recipe, refusals, one full yield from the book and reload',()=>{
  const research=id==='R021';
  const kit=research?'forge':'furnace';
  const recipe=RECIPES.filter(r=>r.id===id);
  assert.equal(recipe.length,1);
  assert.equal(recipe[0].station,research?'древняя кузница':'печь');
  assert.deepEqual(recipe[0].inputs,Object.entries(costs).map(([item,count])=>({item,count})));
  assert.deepEqual(recipe[0].output,{item,count});
  let g=research?createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:7}):createGame();
  Object.assign(g.h,{x:264,y:208});
  assert.ok(!g.knownRecipes.has(id));
  for(const [ingredient,n] of Object.entries(costs))assert.equal(addStock(g,ingredient,n),n);
  assert.equal(g.knownRecipes.has(id),!research);
  if(research) {
    g.stations=[station(kit)];
    refused(g,item);
    const sample=g.workshopSites.find(site=>site.item==='sample');
    assert.equal(g.map.biomeAt(sample.x,sample.y),'depths');
    Object.assign(g.h,{x:sample.x,y:sample.y,grounded:true});
    assert.equal(promptFor(g)?.entity,sample);
    tick(g,STEP,{press:true,use:true});
    for(let i=0;i<90;i++)tick(g,STEP);
    assert.ok(g.knownRecipes.has(id));
    Object.assign(g.h,{x:264,y:208});
    g.stations=[];
  }
  refused(g,item);
  g.stations=[station(research?'furnace':'forge')];
  refused(g,item);
  g.stations=[station(kit)];
  for(const ingredient of Object.keys(costs)) {
    assert.equal(removeStock(g,ingredient,1),1);
    const substitute=ingredient==='tinOre'?'goldOre':'tinOre';
    addStock(g,substitute,2);
    assert.equal(fixtureInfo(g,item).missing,1);
    refused(g,item);
    removeStock(g,substitute,2);
    addStock(g,ingredient,1);
  }
  fromBook(g,id,item);
  g=reload(g);
  assert.ok(g.knownRecipes.has(id));
  assert.equal(stockCount(g,item),count);
  for(const ingredient of Object.keys(costs))assert.equal(stockCount(g,ingredient),0);
  refused(g,item);
});

test('first smelted iron reveals steel, coal alone does not; two ingots survive a second reload',()=>{
  let g=createGame();
  g.stations=[station('furnace')];
  addStock(g,'wood',4);
  addStock(g,'ironOre',4);
  fromBook(g,'R029','coal');
  assert.equal(stockCount(g,'coal'),2);
  assert.ok(!g.knownRecipes.has('R020'));
  fromBook(g,'R014','iron');
  assert.ok(g.newRecipes.has('R020'));
  refused(g,'steel');
  fromBook(g,'R014','iron');
  g=reload(g);
  fromBook(g,'R020','steel');
  g=reload(g);
  assert.deepEqual(['wood','ironOre','iron','coal','steel'].map(item=>stockCount(g,item)),[0,0,0,1,2]);
});

test('old chest stock reveals steel, full bag refuses both ingots without spending from chest',()=>{
  let g=createGame({...snapshot(createGame()),stations:[station('furnace')],
    chests:[{id:1,x:248,y:208,slots:[{item:'iron',count:2},{item:'coal',count:1}]}]});
  assert.ok(g.knownRecipes.has('R020'));
  g.pack.cells=g.pack.cells.map(c=>c??{item:'stone',count:1});
  assert.equal(fixtureInfo(g,'steel').space,false);
  refused(g,'steel');
  removeStock(g,'stone',1);
  fromBook(g,'R020','steel');
  g=reload(g);
  assert.ok(g.chests[0].slots.every(c=>!c));
  assert.equal(stockCount(g,'steel'),2);
});

test('steel has its own ingot palette and no synthetic ore or additional station',()=>{
  const icons=new Set();
  for(const [,item] of recipes) {
    assert.equal(workshopCategories[item],'ores');
    craftIcon({stamp(x,y,map,palette){icons.add(JSON.stringify([map,palette]));}},0,0,item);
  }
  assert.equal(icons.size,recipes.length);
  assert.equal(itemName('steel'),'Сталь');
  assert.equal(workshopCategories.steelOre,undefined);
  for(const id of ['R004','R011'])assert.equal(RECIPES.filter(recipe=>recipe.id===id).length,1);
});
