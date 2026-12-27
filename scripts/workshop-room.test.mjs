import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { RECIPES, applyCraft, canCraft, makeFixture } from '../game/craft.js';
import { stationNames } from '../game/workshop.js';
import { addStock, stockCount } from '../game/inventory.js';
import { placeStation, placeWorkbench } from '../game/chest-placement.js';
import { renderer } from '../game/render.js';
import { rollInstance } from '../game/rarity.js';

test('ordinary recipes cannot produce an ancient item or spend its ingredients',()=>{
  const wood={item:'wood',count:1};
  const input={id:'test', inputs:[{item:'stone',count:1}],output:wood};
  assert.ok(canCraft([[0,1,0,0]],input));
  const ancient=rollInstance('wood','Древняя',()=>0.5);
  for (const mark of [{rarity:ancient.rarity},{rarity:'Древняя'},{flags:ancient.flags}]) {
    const output={...wood,...mark};
    for(const recipe of [{...input,output},{...input,returns:[output]}]) {
      const bags=[[0,1,0,0]];
      assert.equal(canCraft(bags,recipe),false);
      assert.equal(applyCraft(bags,recipe),false);
      assert.deepEqual(bags,[[0,1,0,0]]);
    }
  }
});

// Prepared stock isolates placement, rendering and use. The house and decor
// routes separately exercise gathering and crafting from an empty world.
test('all ten stations can be built, reloaded, seen and used for their own product',()=>{
  const products={workbench:'plank', furnace:'brick', anvil:'nail', sawmill:'table',
    loom:'cloth',alchemy:'healingPotion',kitchen:'soup',jeweler:'lens',enchanting:'enchantBlank',forge:'deepAlloy'};
  assert.deepEqual(new Set(Object.keys(products)),new Set(Object.keys(stationNames)));
  const draw=renderer();
  for (const [station,product] of Object.entries(products)) {
    const kit=RECIPES.find(r=>r.output.item===station);
    const recipe=RECIPES.find(r=>r.output.item===product);
    assert.equal(recipe.station,stationNames[station]);
    const base=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
    let g=createGame({...snapshot(base),x:264,y:208,knownRecipes:[kit.id,recipe.id]});
    const bench=station==='workbench';
    if(!bench)g.workbenches.push({x:280,y:208});
    for(const {item,count} of kit.inputs)assert.equal(addStock(g,item,count),count);
    assert.ok(makeFixture(g,station),station);
    g.h.face=-1;
    assert.ok(bench?placeWorkbench(g):placeStation(g,station));
    g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    const key=bench?'workbenches':'stations';
    const [{x,y}]=g[key];
    assert.equal(stockCount(g,station),0);
    function pixels(world) {
      const app={mode:'play',px:-1,py:-1};
      const b=draw(world,app);
      const data=[];
      for(let row=y-16;row<y;row++) {
        const start=(row+app.viewTop)*b.w+x-8-app.cam;
        data.push(...b.data.subarray(start,start+16));
      }
      return data;
    }
    const without={...g,[key]:[]};
    assert.notDeepEqual(pixels(g),pixels(without),station);
    for(const {item,count} of recipe.inputs)assert.equal(addStock(g,item,count),count);
    assert.equal(makeFixture(without,product),false);
    assert.ok(makeFixture(g,product),station);
    assert.equal(stockCount(g,product),recipe.output.count);
  }
});
