import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { ORES } from '../game/ore-veins.js';
import { mine } from '../game/grid.js';
import { blockTarget } from '../game/terrain.js';
import { itemName, stockCount, addStock, removeStock, stockRoom } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { deposit, take } from '../game/chest-transfer.js';
import { RECIPES, makeFixture } from '../game/craft.js';
import { craftIcon } from '../game/discovery-art.js';
import { at } from './route-actions.mjs';

const routes={
  copperOre:[400,272,'Медная'],tinOre:[-704,448,'Оловянная'],ironOre:[256,672,'Железная'],
  silverOre:[-3456,560,'Серебряная'],goldOre:[4064,416,'Золотая'],
  cobaltOre:[256,1040,'Кобальтовая'],titaniumOre:[-1488,2160,'Титановая'],
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const stock=g=>ORES.map(id=>stockCount(g,id));

test('each vein has a distinct item name and inventory icon',()=>{
  assert.deepEqual(Object.keys(routes),ORES);
  const icons=new Set();
  for(const id of ORES) {
    assert.equal(itemName(id),routes[id][2]+' руда');
    craftIcon({stamp(x,y,map,palette){
      assert.ok(map.length && map.every(row=>row.length===map[0].length));
      icons.add(JSON.stringify([map,palette]));
    }},0,0,id);
  }
  assert.equal(icons.size,ORES.length);
});

// Local side chambers retain one natural intervening block until the negative check.
for(const [id,[x,y]] of Object.entries(routes))test(id+' through cover, full pack, depleted cell and chest reload',()=>{
  const setup=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const clear=(g,px,py)=>{
    if(at(g,px,py))assert.ok(mine(g.grid,px,py,'front',g.map.baseAt).ok);
  };
  for(const row of [y-16,y])clear(setup,x-32,row);
  clear(setup,x-16,y-16);
  let g=createGame({...snapshot(setup),x:x-24,y:y+16,chests:[{id:1,x:x-24,y:y+16,slots:[]}]});
  assert.equal(at(g,x,y),id);
  assert.ok(g.h.grounded && at(g,x-16,y));
  assert.ok(selectSlot(g,{},1));assert.equal(g.h.tool,1);
  const strike=()=>{
    tick(g,STEP,{block:{x,y}});
    for(let i=0;i<70;i++)tick(g,STEP);
  };
  assert.equal(blockTarget(g,{x,y}).ok,false);
  strike();
  assert.equal(at(g,x,y),id);assert.deepEqual(stock(g),ORES.map(()=>0));
  clear(g,x-16,y);
  assert.ok(blockTarget(g,{x,y}).ok);
  const filler=stockRoom(g,'wood');
  assert.equal(addStock(g,'wood',filler),filler);
  strike();
  assert.equal(at(g,x,y),id);assert.equal(stockCount(g,id),0);
  assert.equal(removeStock(g,'wood',filler),filler);
  strike();
  assert.equal(at(g,x,y),null);
  const expected=ORES.map(item=>Number(item===id));
  assert.deepEqual(stock(g),expected);
  strike();
  assert.deepEqual(stock(g),expected);
  g=reload(g);
  assert.equal(at(g,x,y),null);
  assert.deepEqual(stock(g),expected);
  assert.equal(deposit(g,g.chests[0],id),1);
  g=reload(g);
  assert.deepEqual(stock(g),ORES.map(()=>0));
  assert.deepEqual(g.chests[0].slots[0],{item:id,count:1});
  assert.equal(take(g,g.chests[0],0),1);
  g=reload(g);
  assert.deepEqual(stock(g),expected);
  assert.equal(g.chests[0].slots[0],null);
});

test('legacy ore counters survive repeated loads with no conversion or stale exchange recipes',()=>{
  const obsolete=Array.from({length:7},(_,i)=>'R0'+(22+i));
  assert.ok(!RECIPES.some(r=>obsolete.includes(r.id) || ORES.includes(r.output.item)));
  for(const spec of [undefined,{size:'small',seed:42,generatorVersion:6}]) {
    const source={...snapshot(createGame(undefined,'fox',spec)),ore:753,rareOre:92,knownRecipes:obsolete};
    delete source.inventory;
    let g=createGame(source);
    for(let pass=0;pass<3;pass++) {
      for(const id of obsolete) {
        assert.ok(!g.knownRecipes.has(id));
        assert.equal(makeFixture(g,id),false);
      }
      assert.deepEqual([g.ore,g.rareOre,stockCount(g,'ore'),stockCount(g,'rareOre')],[753,92,753,92]);
      assert.deepEqual(stock(g),ORES.map(()=>0));
      g=reload(g);
    }
  }
});
