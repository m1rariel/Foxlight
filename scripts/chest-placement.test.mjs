import { nearWorkbench } from '../game/craft.js';
import { editBlock } from '../game/terrain.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { placeChest, placeWorkbench } from '../game/chest-placement.js';
import { place, CELL } from '../game/grid.js';
import { addStock, stockCount } from '../game/inventory.js';
const game = face => {const g=createGame();addStock(g,'chest',1);g.h.face=face;return g;};

test('spawn places on either side past hero and beside beds',()=>{
  for (const [face,x] of [[-1,232],[1,280]]) {
    const g=game(face);
    assert.equal(g.h.x,256);
    assert.equal(placeChest(g),true);
    assert.equal(stockCount(g,'chest'),0);
    assert.deepEqual(g.chests,[{id:1,x,y:g.h.y,slots:Array(40).fill(null)}]);
    const before=JSON.stringify(g);
    assert.equal(placeChest(g),false);
    assert.equal(JSON.stringify(g),before);
  }
});
test('failed placements are inert: airborne, occupied, unsupported and blocked',()=>{
  for (const reason of ['airborne','occupied','unsupported','blocked','node','fire']) {
    const g=game(1),y=g.h.y;
    if(reason==='airborne') g.h.grounded=false;
    if(reason==='occupied') g.chests.push({id:9,x:280,y,slots:Array(40).fill(null)});
    if(reason==='unsupported') {g.h.y-=CELL;}
    if(reason==='blocked') place(g.grid,272,y-CELL,'dirt','front',g.map.baseAt);
    if(reason==='node') g.nodes.push({x:280,y,respawn:0});
    if(reason==='fire') {g.h.x=288;}
    const before=JSON.stringify(g);
    assert.equal(placeChest(g),false,reason);
    assert.equal(JSON.stringify(g),before,reason);
  }
});
test('next id is monotonic and bounds reject outside cells',()=>{
  const g=game(1);g.chests.push({id:5,x:-200,y:g.h.y,slots:Array(40).fill(null)});
  assert.equal(placeChest(g),true);
  assert.equal(g.chests[1].id,6);
  const b=game(1);b.map={...b.map,east:272};
  assert.equal(placeChest(b),false);
});

test('Workbench, supporting tile and carried kit survive a rejected overlap and reload',()=>{
  const g=game(1);
  addStock(g,'workbench',1);
  assert.ok(placeWorkbench(g));
  assert.equal(placeChest(g),false);
  assert.equal(stockCount(g,'chest'),1);
  const loaded=createGame(snapshot(g));
  assert.deepEqual(loaded.workbenches,[{x:280,y:208}]);
  addStock(loaded,'dirt',1);
  assert.equal(editBlock(loaded,{x:280,y:200,material:'dirt',place:true}),null);
  assert.equal(editBlock(loaded,{x:280,y:208,place:false}),null);
  assert.equal(stockCount(loaded,'dirt'),1);
  assert.equal(stockCount(loaded,'chest'),1);
  loaded.h.x=232;
  assert.ok(nearWorkbench(loaded));
  loaded.h.x=231;
  assert.equal(nearWorkbench(loaded),false);
});

import { stationNames } from '../game/workshop.js';
import { blockTarget } from '../game/terrain.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { heldMaterial } from '../game/inventory.js';
import { placement } from '../game/placement.js';
import { tick, STEP } from '../game/world.js';

test('#577 · all kits, furniture and house parts use the selected cell and survive reload',()=>{
  for (const item of [...Object.keys(stationNames),'chest','chair','door']) {
    const g=createGame(), app={};
    addStock(g,item,2);
    const slot=g.pack.cells.findIndex(c=>c?.item===item);
    const begin=()=>{
      editPack(g,app,'cell:'+slot,true);
      assert.ok(editPack(g,app,'install'),item);
      assert.equal(heldMaterial(g),item);
    };
    begin();
    const block={x:280,y:200,slot,...placement(item,app)};
    assert.ok(blockTarget(g,block)?.ok,item);
    assert.ok(!blockTarget(g,{...block,x:408})?.ok,item);
    const run=()=>{ for(let i=0;i<90;i++) tick(g,STEP,{}); };
    tick(g,STEP,{block});
    assert.ok(selectSlot(g,app,0));
    run();
    assert.equal(stockCount(g,item),2,item);
    begin();
    tick(g,STEP,{block});
    run();
    assert.ok(!blockTarget(g,block)?.ok,item);
    assert.equal(editBlock(g,block),null);
    const loaded=createGame(snapshot(g));
    assert.equal(stockCount(loaded,item),1,item);
    if(item==='chair') assert.equal(loaded.decor[0].item,item);
    else if(item==='door') assert.ok(!blockTarget(loaded,block)?.ok);
    else {
      const obj=(item==='workbench'?loaded.workbenches:item==='chest'?loaded.chests:loaded.stations)[0];
      assert.deepEqual([obj.x,obj.y],[280,208],item);
      if(obj.item) assert.equal(obj.item,item);
    }
  }
});
