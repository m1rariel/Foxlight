import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot} from '../game/world.js';
import {materialAt} from '../game/grid.js';
import {editBlock,solid,blocked} from '../game/terrain.js';
import {stockCount,addStock} from '../game/inventory.js';

for(const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('two layers survive reload on ground, in air and underground v'+(spec?.generatorVersion??1),()=>{
    let g=createGame(undefined,'fox',spec);
    g.used=true;
    addStock(g,'dirt',8);
    const x=288;
    const edit=(y,layer,place=false)=>assert.ok(editBlock(g,{x,y,layer,place,material:'dirt'}),[y,layer,place].join());
    const layers=y=>['front','back'].map(layer=>materialAt(g.grid,x,y,layer,g.map.baseAt));
    Object.assign(g.h,{x:264,y:208});
    for(const y of [192,176,160]) {
      edit(y,'back',true);
      assert.equal(solid(g,x,y),false);
      if(y===192)assert.equal(blocked(g,x+8,208),false);
      edit(y,'front',true);
      assert.ok(solid(g,x,y));
      if(y===192)assert.ok(blocked(g,x+8,208));
    }
    edit(176,'front');edit(176,'back');
    // Isolate an underground construction site. Neither natural wall removal
    // nor repeated clicks award mining experience or stone.
    Object.assign(g.h,{x:280,y:384});
    const before=JSON.stringify(g.professions);
    edit(368,'back');
    assert.equal(stockCount(g,'stone'),0);
    assert.equal(JSON.stringify(g.professions),before);
    assert.equal(editBlock(g,{x,y:368,layer:'back'}),null);
    edit(368,'back',true);edit(368,'front');edit(368,'front',true);
    g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    for(const y of [192,160,368])assert.deepEqual(layers(y),['dirt','dirt']);
    assert.deepEqual(layers(176),[null,null]);
    Object.assign(g.h,{x:280,y:384});
    const count=stockCount(g,'dirt');
    edit(368,'back');
    assert.deepEqual(layers(368),['dirt',null]);
    assert.equal(stockCount(g,'dirt'),count+1);
  });
}
