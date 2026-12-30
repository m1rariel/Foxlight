import assert from 'node:assert/strict';
import {createGame, promptFor, snapshot} from '../game/world.js';
import {stockCount} from '../game/inventory.js';
import {makeFixture} from '../game/craft.js';
import {run, walk, act, craft, logs} from './material-route.mjs';

// Play from spawn using ordinary controls. No granted items, station kits or recipes.
export function villageSupplies() {
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const counts=(...items)=>items.map(item=>stockCount(g,item));
  function use(x,type) {
    for(let i=0;i<9500 && Math.abs(g.h.x-x)>12;i++)
      run(g,1,{left:g.h.x>x,right:g.h.x<x,jump:g.h.grounded,slash:true});
    run(g,100,{slash:true});
    walk(g,x);
    assert.equal(promptFor(g)?.type,type);
    run(g,1,{press:true,use:true});
    run(g,90);
  }
  walk(g,-145);
  for(let i=0;i<600;i++)run(g,1,{left:g.h.x>-236,slash:true});
  run(g,90);
  assert.ok(!g.knownRecipes.has('R038') && !g.knownRecipes.has('R154'));
  use(g.recipeSites.dyer.x+14,'dyeBush');
  use(g.recipeSites.villager.x-10,'waypost');
  assert.ok(g.newRecipes.has('R038') && g.newRecipes.has('R154'));
  use(-136,'workshop');
  logs(g,9);
  use(-136,'workshop');
  assert.equal(stockCount(g,'berry'),2);
  walk(g,264);
  craft(g,'R001',true);
  craft(g,'R030');
  // Leave the foundations untouched. Save enough stone for the way back up.
  for(let i=0;i<20;i++){
    const y=g.h.y;
    act(g,264,y);
    if(y>=272)for(const x of [248,280])act(g,x,y);
    if(stockCount(g,'stone')>i+11)break;
  }
  for(let i=0;g.h.y>208 && i<20;i++)act(g,264,g.h.y-16,'stone',true);
  assert.equal(g.h.y,208);
  run(g,1,{left:g.workbenches[0].x>g.h.x,right:g.workbenches[0].x<g.h.x});
  run(g,20);
  craft(g,'R003',true);
  assert.equal(makeFixture(g,'paint'),false);
  assert.deepEqual(counts('berry','coal','paint'),[2,0,0]);
  craft(g,'R029');
  assert.deepEqual(counts('berry','coal','plank'),[2,2,2]);
  craft(g,'R038');
  assert.deepEqual(counts('berry','coal','paint'),[0,1,3]);
  assert.equal(makeFixture(g,'paint'),false);
  craft(g,'R154');
  assert.deepEqual(counts('plank','coal','paint','sign'),[0,0,3,1]);
  return createGame(JSON.parse(JSON.stringify(snapshot(g))));
}
