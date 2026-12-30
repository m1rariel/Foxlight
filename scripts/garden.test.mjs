import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP,snapshot,promptFor} from '../game/world.js';
import {addStock,bindQuick,activateTool,stockCount} from '../game/inventory.js';
import {makeFixture} from '../game/craft.js';
import {placeWorkbench,spaceFree} from '../game/chest-placement.js';
import {blockTarget} from '../game/terrain.js';
import {till,hoeTarget} from '../game/garden.js';

function action(g,input) {
  tick(g,STEP,{press:true,...input});
  for(let i=0;i<65;i++)tick(g,STEP);
}

function farmer() {
  const g=createGame();
  addStock(g,'wood',5);
  addStock(g,'stone',2);
  assert.ok(makeFixture(g,'workbench') && placeWorkbench(g));
  assert.ok(makeFixture(g,'hoe',1,'R243'));
  assert.ok(bindQuick(g,6,{slot:g.pack.cells.findIndex(c=>c?.item==='hoe')}));
  activateTool(g,'hoe');
  for(const m of g.slimes)m.respawn=50;
  for(let x=440;x<1300;x+=16) {
    g.h.x=x;
    g.h.y=g.map.ground(x);
    if(spaceFree(g,x+16,g.h.y) && g.map.ground(x+16)===g.h.y && !promptFor(g))return g;
  }
  assert.fail('no workable soil');
}

test('#625 · craft, till, plant, reload, harvest and clear through actual inputs',()=>{
  let g=farmer();
  action(g,{attack:true,aim:g.h.x+20});
  assert.equal(g.plots.length,1,g.toast);
  const {x,y}=g.plots[0];
  assert.equal(spaceFree(g,x,y),false);
  assert.ok(!blockTarget(g,{x,y})?.ok);
  assert.equal(promptFor(g)?.type,'plot');
  action(g,{use:true});
  assert.equal(g.plots[0].kind,'crop',g.toast);
  g=createGame(snapshot(g));
  assert.equal(g.plots[0].kind,'crop');
  for(let i=0;i<1100;i++)tick(g,STEP);
  action(g,{use:true});
  assert.equal(stockCount(g,'crop'),1,g.toast);
  assert.equal(g.plots[0].age,-1);
  activateTool(g,'hoe');
  action(g,{attack:true,down:true,aim:x});
  assert.equal(g.plots.length,0,g.toast);
  assert.deepEqual(g.crops,[-1,-1,-1]);
});

test('#625 · distant or stale hoe requests cannot till or consume seeds',()=>{
  const g=farmer(),target=hoeTarget(g,1,false);
  till(g,{...target,x:target.x+64});
  g.h.grounded=false;
  till(g,target);
  g.h.grounded=true;
  activateTool(g,'sword');
  till(g,target);
  assert.equal(g.plots.length,0);
});

import {place} from '../game/grid.js';
test('#625 · a wall blocks both tilling and access to an existing bed',()=>{
  for(const planted of [false,true]){
    const g=createGame(undefined,'fox',{seed:42,generatorVersion:9,size:'small'});
    Object.assign(g.h,{x:1706,y:176,grounded:true});
    addStock(g,'hoe',1);
    bindQuick(g,6,{slot:g.pack.cells.findIndex(c=>c?.item==='hoe')});
    activateTool(g,'hoe');
    if(planted) {
      action(g,{attack:true,aim:1736});
      assert.equal(g.plots.length,1,g.toast);
    }
    for(const y of [160,144])assert.ok(place(g.grid,1712,y,'stone','front',g.map.baseAt).ok);
    assert.notEqual(promptFor(g)?.type,'plot');
    action(g,{attack:true,aim:1736});
    action(g,{use:true});
    assert.equal(g.plots.length,Number(planted));
    assert.ok(!g.plots[0]?.kind);
  }
});
