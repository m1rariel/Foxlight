import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpack, MAX_STACK } from '../game/backpack.js';
import { fixtureInfo, makeFixture, RECIPES } from '../game/craft.js';
import { stockCount } from '../game/stock.js';
import { CELL } from '../game/grid.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { addStock } from '../game/inventory.js';
import { placeStation, placeWorkbench } from '../game/chest-placement.js';

const stack = (item,count) => ({item,count});
const chest = (id,x,...slots) => ({id,x,y:0,slots});
function game(...cells) {
  const pack = createBackpack();
  cells.forEach((cell,i) => { pack.cells[i] = cell; });
  return {pack,h:{x:0,y:0},quickSlot:-1,workbenches:[{x:0,y:0}],chests:[],knownRecipes:new Set(),newRecipes:new Set()};
}
function refused(g, product) {
  const before = JSON.stringify(g);
  assert.equal(makeFixture(g,product),false);
  assert.equal(JSON.stringify(g),before,'refusal preserves pack, links and all chests');
}

test('new approved recipes follow unchanged starter recipes and require discovery', () => {
  assert.deepEqual(RECIPES.slice(2,4), [
    {id:'R003',station:'верстак',inputs:[{item:'stone',count:8},{item:'wood',count:2}],output:{item:'furnace',count:1}},
    {id:'R030',station:'верстак',inputs:[{item:'wood',count:1}],output:{item:'plank',count:2}},
  ]);
  const g = game(stack('stone',8),stack('wood',6));
  assert.equal(fixtureInfo(g,'workbench').known,true);
  assert.equal(fixtureInfo(g,'chest').known,true);
  assert.equal(fixtureInfo(g,'furnace').known,false);
  assert.equal(fixtureInfo(g,'furnace').ready,false);
  refused(g,'furnace');
  refused(g,'plank');
  delete g.knownRecipes;
  refused(g,'furnace');
  g.knownRecipes = new Set(['R003']);
  assert.equal(makeFixture(g,'furnace'),true);
  assert.equal(stockCount(g,'furnace'),1);
  assert.equal(stockCount(g,'stone'),0);
  assert.equal(stockCount(g,'wood'),4);
});

test('multi ingredient costs count pack and two chests once, planning stays pure', () => {
  const g = game({...stack('stone',3),favorite:true},stack('wood',1));
  g.knownRecipes.add('R003');
  g.pack.quick[0] = {slot:0};
  g.pack.quick[1] = {slot:1};
  const a = chest(1,2*CELL,stack('stone',3),stack('wood',1));
  const b = chest(2,6*CELL,stack('stone',2));
  g.chests = [a,b,a,{...b,id:3}]; // Duplicate object and duplicate slots array.
  const before = JSON.stringify(g);
  const info = fixtureInfo(g,'furnace');
  assert.equal(JSON.stringify(g),before);
  assert.deepEqual(info.costs,[
    {item:'stone',count:8,have:8,missing:0,nearby:5},
    {item:'wood',count:2,have:2,missing:0,nearby:1},
  ]);
  assert.equal(info.have,10);
  assert.equal(info.nearby,6);
  assert.equal(info.missing,0);
  assert.equal(info.ready,true);
  assert.equal(makeFixture(g,'furnace'),true);
  assert.deepEqual(a.slots,[null,null]);
  assert.deepEqual(b.slots,[null]);
  assert.equal(stockCount(g,'furnace'),1);
  assert.equal(g.pack.quick[0],null);
  assert.equal(g.pack.quick[1],null);
  refused(g,'furnace');
});

test('one missing ingredient or distant ingredients cannot spend the others', () => {
  const g = game(stack('stone',8),stack('wood',1));
  g.knownRecipes.add('R003');
  g.chests = [chest(1,6*CELL+0.001,stack('wood',1))];
  assert.deepEqual(fixtureInfo(g,'furnace').costs[1],{item:'wood',count:2,have:1,missing:1,nearby:0});
  assert.equal(fixtureInfo(g,'furnace').missing,1);
  refused(g,'furnace');
  const duplicate = chest(2,0,stack('wood',1));
  g.pack.cells[1] = null;
  g.chests = [duplicate,duplicate];
  assert.equal(fixtureInfo(g,'furnace').missing,1);
  refused(g,'furnace');
});

test('known recipe still needs its station, including the exact range boundary', () => {
  const g = game(stack('wood',1));
  g.knownRecipes.add('R030');
  g.workbenches[0].x = 3*CELL+0.001;
  assert.equal(fixtureInfo(g,'plank').stationReady,false);
  refused(g,'plank');
  g.workbenches[0].x = 3*CELL;
  assert.equal(makeFixture(g,'plank'),true);
  assert.equal(stockCount(g,'plank'),2);
});

test('output batch must fit entirely; the final consumed cell can hold it', () => {
  const g = game();
  g.knownRecipes.add('R030');
  g.pack.cells.fill(stack('dirt',MAX_STACK));
  g.pack.cells[0] = stack('plank',MAX_STACK-1);
  g.chests = [chest(1,0,stack('wood',1))];
  assert.equal(fixtureInfo(g,'plank').missing,0);
  assert.equal(fixtureInfo(g,'plank').space,false);
  refused(g,'plank');
  g.pack.cells[1] = {...stack('wood',1),favorite:true};
  g.pack.quick[0] = {slot:1};
  assert.equal(makeFixture(g,'plank'),true);
  assert.equal(stockCount(g,'plank'),MAX_STACK+1);
  assert.equal(g.pack.quick[0],null,'new output must not inherit consumed material link');
  assert.deepEqual(g.chests[0].slots,[stack('wood',1)],'pack is consumed before chest');
});

test('a chest alias of the backpack cannot provide a second copy of materials', () => {
  const g = game(stack('stone',4),stack('wood',2));
  g.knownRecipes.add('R003');
  g.chests = [{id:1,x:0,y:0,slots:g.pack.cells}];
  assert.equal(fixtureInfo(g,'furnace').missing,4);
  assert.equal(fixtureInfo(g,'furnace').nearby,0);
  refused(g,'furnace');
});

test('nails use one iron at the anvil, consume it once and issue the entire batch', () => {
  const g = game(stack('iron',1));
  g.knownRecipes.add('R035');
  assert.equal(fixtureInfo(g,'nail').recipe.station,'наковальня');
  refused(g,'nail');
  g.stations = [{x:0,y:0,item:'furnace'}];
  refused(g,'nail');
  g.stations = [{x:3*CELL+0.001,y:0,item:'anvil'}];
  refused(g,'nail');
  g.stations[0].x = 3*CELL;
  assert.equal(makeFixture(g,'nail'),true);
  assert.equal(stockCount(g,'nail'),8);
  assert.equal(stockCount(g,'iron'),0);
  refused(g,'nail');
});

test('approved exploration products consume catalog prices and issue one whole batch', () => {
  for (const [id,product,inputs,count] of [
    ['R150','fence',[stack('plank',3),stack('nail',2)],3],
    ['R153','paving',[stack('stone',3)],4],
    ['R157','campfire',[stack('stone',4),stack('wood',2)],1],
  ]) {
    const g = game(...inputs);
    refused(g,product);
    g.knownRecipes.add(id);
    assert.equal(makeFixture(g,product),true,id);
    assert.equal(stockCount(g,product),count,id);
    for (const input of inputs) assert.equal(stockCount(g,input.item),0,id);
    refused(g,product);
  }
});

test('real game learns the iron ore → iron → anvil → nails chain and rejects legacy ore exchange', () => {
  const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
  // Use real inventory, placement and save paths; only the initial position
  // and supplied crafting materials are test setup, not a gathering scenario.
  let g = createGame({...snapshot(createGame()),x:-35,y:208});
  for (let i=0;i<20;i++) tick(g,STEP);
  for (const id of ['R024','R014','R004','R035']) assert.equal(g.knownRecipes.has(id),false);
  assert.equal(addStock(g,'wood',11),11);
  assert.equal(addStock(g,'stone',10),10);
  assert.equal(addStock(g,'ore',10),10);
  assert.equal(g.knownRecipes.has('R024'),false);
  assert.equal(g.knownRecipes.has('R014'),false);
  assert.equal(makeFixture(g,'workbench'),true);
  assert.equal(placeWorkbench(g),true);
  assert.equal(makeFixture(g,'furnace'),true);
  refused(g,'ironOre');
  assert.equal(stockCount(g,'ore'),10);
  assert.equal(stockCount(g,'ironOre'),0);
  assert.equal(addStock(g,'ironOre',10),10);
  assert.equal(stockCount(g,'ironOre'),10);
  assert.equal(g.knownRecipes.has('R014'),true);
  assert.equal(g.knownRecipes.has('R004'),false);
  refused(g,'iron'); // A known smelting recipe still needs the placed furnace.
  g.h.face=-1;
  assert.equal(placeStation(g,'furnace'),true);
  g = reload(g);
  assert.deepEqual(g.stations,[{x:-56,y:208,item:'furnace'}]);
  assert.equal(stockCount(g,'furnace'),0);
  for (let i=0;i<5;i++) assert.equal(makeFixture(g,'iron'),true);
  assert.equal(stockCount(g,'ironOre'),0);
  assert.equal(stockCount(g,'iron'),5);
  assert.equal(g.knownRecipes.has('R004'),true);
  assert.equal(g.knownRecipes.has('R035'),true);
  assert.equal(makeFixture(g,'anvil'),true);
  assert.equal(stockCount(g,'iron'),1);
  refused(g,'nail'); // The anvil kit alone is not a station.
  g.h.x=-15;
  g.h.face=-1;
  assert.equal(placeStation(g,'anvil'),true);
  g = reload(g);
  assert.deepEqual(g.stations,[{x:-56,y:208,item:'furnace'},{x:-40,y:208,item:'anvil'}]);
  assert.equal(stockCount(g,'anvil'),0);
  assert.equal(makeFixture(g,'nail'),true);
  assert.equal(stockCount(g,'nail'),8);
  assert.equal(stockCount(g,'iron'),0);
  refused(g,'nail');
  const known = [...g.knownRecipes].sort();
  g = reload(reload(g));
  assert.equal(stockCount(g,'nail'),8);
  assert.deepEqual([...g.knownRecipes].sort(),known);
  refused(g,'nail');
  assert.equal(addStock(g,'iron',1),1);
  assert.deepEqual([...g.knownRecipes].sort(),known,'repeated material yields no duplicate discovery');
  assert.equal(makeFixture(g,'nail'),true);
  assert.equal(stockCount(g,'nail'),16);
  g = reload(g);
  assert.equal(stockCount(g,'nail'),16);
  assert.equal(stockCount(g,'iron'),0);
  assert.equal(stockCount(g,'ore'),10);
  assert.equal(g.knownRecipes.has('R024'),false);
  refused(g,'ironOre');
  for (const id of ['R014','R004','R035'])
    assert.equal(snapshot(g).knownRecipes.filter(value=>value===id).length,1);
});
