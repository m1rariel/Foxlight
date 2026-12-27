import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { RECIPES, fixtureInfo, makeFixture } from '../game/craft.js';
import { addStock, removeStock, stockCount, stockRoom, itemName } from '../game/inventory.js';
import { stationNames } from '../game/workshop.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { villageSupplies } from './village-supplies.mjs';
import { craft } from './material-route.mjs';

// Catalogue contract independent of recipe iteration order and learned state.
// first-craft and workshop-route cover installation and using the built stations.
const kits=[
  ['R001','workbench',{wood:4}],
  ['R002','chest',{wood:6}],
  ['R003','furnace',{stone:8,wood:2}],
  ['R004','anvil',{iron:4,stone:2}],
  ['R005','sawmill',{wood:6,iron:2}],
  ['R006','loom',{wood:4,fiber:4}],
  ['R007','kitchen',{stone:4,tin:2,wood:2}],
  ['R008','alchemy',{plank:4,glass:2,copper:1}],
  ['R009','jeweler',{plank:4,iron:2,silver:1}],
  ['R010','enchanting',{plank:4,gold:2,crystal:2}],
  ['R011','forge',{stone:8,titanium:4,cobalt:2}],
];
const parts=[
  ['R030','plank',{wood:1},2,'workbench'],
  ['R031','cloth',{fiber:3},1,'loom'],
  ['R032','glass',{sand:2,wood:1},2,'furnace'],
  ['R033','vial',{glass:1,wood:1},2,'furnace'],
  ['R034','brick',{stone:3,wood:1},3,'furnace'],
  ['R035','nail',{iron:1},8,'anvil'],
  ['R036','thread',{fiber:2},3,'workbench'],
  ['R037','lens',{glass:2,silver:1},1,'jeweler'],
  ['R038','paint',{berry:2,coal:1},3,'workbench'],
];
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const bench={x:280,y:208};
function install(g,station) {
  if(station==='workbench')g.workbenches=[bench];
  else g.stations=[{...bench,item:station}];
}
function refuse(g,item) {
  const before=snapshot(g);
  const info=fixtureInfo(g,item);
  assert.equal(info.ready,false,item);
  assert.equal(makeFixture(g,item),false,item);
  assert.deepEqual(snapshot(g),before,item);
  return info;
}

test('R001–011 require only hand or bench, and R030–038 have the catalogue prices, stations and yields',()=>{
  const built=kits.map(row=>row[1]).filter(item=>item!=='chest');
  assert.deepEqual(new Set(built),new Set(Object.keys(stationNames)));
  for(const [id,item,costs,count=1,station=id==='R001'?undefined:'workbench'] of [...kits,...parts]) {
    const rows=RECIPES.filter(r=>r.id===id || r.output.item===item);
    assert.equal(rows.length,1,id);
    const [r]=rows;
    assert.equal(r.id,id);
    assert.equal(r.station,stationNames[station],id);
    assert.deepEqual(r.inputs,Object.entries(costs).map(([item,count])=>({item,count})),id);
    assert.deepEqual(r.output,{item,count},id);
  }
});

test('station kits R004–011 cannot consume a partial bill or use their own station instead of a bench',()=>{
  for(const [id,item,costs] of kits.slice(3)) {
    // A learned recipe isolates station and cost checks from exploration.
    const g=createGame({...snapshot(createGame()),knownRecipes:[id]});
    for(const [ingredient,n] of Object.entries(costs))assert.equal(addStock(g,ingredient,n),n);
    install(g,item);
    assert.equal(refuse(g,item).stationReady,false);
    g.stations=[];
    install(g,'workbench');
    for(const ingredient of Object.keys(costs)) {
      assert.equal(removeStock(g,ingredient,1),1);
      assert.equal(refuse(g,item).missing,1);
      assert.equal(addStock(g,ingredient,1),1);
    }
    assert.ok(fixtureInfo(g,item).ready,id);
  }
});

for(const [id,item,costs,count,station] of parts.filter(([id])=>['R032','R033','R034','R036'].includes(id))) {
  test(id+' opens on the correct ingredient, rejects shortages and makes a complete batch through the book',()=>{
    let g=createGame();
    const [[source,n],...others]=Object.entries(costs);
    for(const [ingredient,amount] of others)assert.equal(addStock(g,ingredient,amount),amount);
    assert.ok(!g.knownRecipes.has(id));
    assert.equal(addStock(g,source,n),n);
    assert.ok(g.newRecipes.has(id));
    assert.equal(refuse(g,item).stationReady,false);
    install(g,station);
    for(const ingredient of Object.keys(costs)) {
      assert.equal(removeStock(g,ingredient,1),1);
      assert.equal(refuse(g,item).missing,1);
      assert.equal(addStock(g,ingredient,1),1);
    }
    g=reload(g);
    craft(g,id);
    g=reload(g);
    assert.ok(g.knownRecipes.has(id));
    assert.equal(stockCount(g,item),count);
    for(const ingredient of Object.keys(costs))assert.equal(stockCount(g,ingredient),0);
  });
}

for(const [id,item,source,station,name] of [
  ['R034','brick','stone','furnace','Кирпич'],['R036','thread','fiber','workbench','Нить'],
])test(id+' must fit all three units before spending nearby chest stock',()=>{
  const costs=source==='stone'?[{item:'stone',count:3},{item:'wood',count:1}]:[{item:'fiber',count:2}];
  let g=createGame({...snapshot(createGame()),chests:[{id:1,x:232,y:208,slots:costs}]});
  install(g,station);
  assert.equal(itemName(item),name);
  assert.equal(addStock(g,item,997),997);
  const free=stockRoom(g,'dirt');
  assert.equal(addStock(g,'dirt',free),free);
  assert.equal(stockRoom(g,item),2);
  const info=refuse(g,item);
  assert.ok(info.known && info.stationReady && !info.missing && !info.space);
  assert.equal(removeStock(g,item,1),1);
  craft(g,id);
  g=reload(g);
  assert.equal(stockCount(g,item),999);
  assert.ok(g.chests[0].slots.every(slot=>!slot));
});

test('R038 stays locked even with all ingredients beside a workbench across reloads',()=>{
  let g=createGame();
  install(g,'workbench');
  addStock(g,'berry',2);
  addStock(g,'coal',1);
  assert.match(recipeHint('R038'),/красильщик/);
  for(let i=0;i<3;i++) {
    const info=refuse(g,'paint');
    assert.ok(info.stationReady && !info.missing && info.space && !info.known);
    assert.equal(stockCount(g,'paint'),0);
    assert.ok(!g.newRecipes.has('R038'));
    g=reload(g);
  }
});


test('walk from home, learn paint with the dyer, acquire every ingredient and keep the batch on reload',()=>{
  const g=villageSupplies();
  assert.equal(stockCount(g,'paint'),3);
  assert.ok(g.knownRecipes.has('R038'));
});
