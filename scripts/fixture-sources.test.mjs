import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { fixtureInfo, makeFixture } from '../game/craft.js';
import { editPack } from '../game/pack-controls.js';

function setup(version=1) {
  const spec = version === 2 ? {seed:147,size:'small',generatorVersion:6} : undefined;
  return createGame({...snapshot(createGame(undefined,'fox',spec)), x:264,bag:[0,0,2,0],
    workbenches:[{x:280,y:208}],
    chests:[360,248,376].map((x,i)=>({id:i+1,x,y:208,slots:[{item:'wood',count:i===2?999:2}]}))});
}

for (const version of [1,2]) test('R002 charges the backpack and two reachable chests once, v'+version,()=>{
  const g=setup(version), before=snapshot(g);
  const info=fixtureInfo(g,'chest');
  assert.equal(info.have,6);
  assert.equal(info.nearby,4);
  assert.equal(info.ready,true);
  assert.deepEqual(snapshot(g),before);
  assert.ok(makeFixture(g,'chest'));
  assert.equal(g.bag[2],0);
  assert.deepEqual(g.chests.map(c=>c.slots[0]?.count??0),[0,0,999]);
  assert.equal(g.chestKits,1);
  const saved=snapshot(g), loaded=createGame(saved);
  assert.equal(makeFixture(loaded,'chest'),false);
  assert.deepEqual(snapshot(loaded),saved);
});

test('R001 uses backpack then nearest chest even when listed second',()=>{
  const g=setup();
  g.workbenches=[];
  assert.ok(makeFixture(g,'workbench'));
  assert.equal(g.workbenchKits,1);
  assert.equal(g.bag[2],0);
  assert.deepEqual(g.chests.map(c=>c.slots[0]?.count??0),[2,0,999]);
});

test('Ineligible stock, full pack or missing station leave all sources untouched',()=>{
  for(const reason of ['full','station','distance']){
    const g=setup();
    g.pack.cells.find(c=>c?.item==='wood').favorite=true;
    g.chests[0].slots[0].favorite=true;
    if(reason==='station') g.workbenches=[];
    if(reason==='distance') g.chests[0].x++;
    if(reason==='full'){
      g.pack.cells=g.pack.cells.map(c=>!c||c.item==='wood'?{item:'ore',count:999}:c);
      g.chests[0].slots[0].count=4;
    }
    const before=snapshot(g);
    const info=fixtureInfo(g,'chest');
    assert.equal(info.ready,false,reason);
    assert.equal(info.missing,['full','station'].includes(reason)?0:2,reason);
    assert.equal(makeFixture(g,'chest'),false);
    assert.deepEqual(snapshot(g),before);
  }
});

test('A cursor reservation cannot be spent while moving a stack in the recipe panel',()=>{
  const g=setup(), app={};
  editPack(g,app,'craft');
  editPack(g,app,'recipe:R002');
  editPack(g,app,'recipes:bag');
  editPack(g,app,'craftCell:'+g.pack.cells.findIndex(c=>c?.item==='wood'));
  const before=snapshot(g);
  assert.equal(editPack(g,app,'makeChest'),false);
  assert.deepEqual(snapshot(g),before);
});

for (const product of ['workbench','chest']) test('Explicit craft spends marked wood, pack first, then nearest: '+product,()=>{
  const g=setup();
  g.pack.cells.find(c=>c?.item==='wood').favorite=true;
  for (const chest of g.chests) chest.slots[0].favorite=true;
  g.chests[1].slots[0].count=3;
  const before=snapshot(g);
  const info=fixtureInfo(g,product);
  assert.equal(info.have,7);
  assert.equal(info.ready,true);
  assert.deepEqual(snapshot(g),before);
  const app={};
  editPack(g,app,'craft');
  editPack(g,app,'recipes:ready');
  editPack(g,app,'recipe:'+(product==='workbench'?'R001':'R002'));
  assert.ok(editPack(g,app,product==='workbench'?'makeWorkbench':'makeChest'));
  const loaded=createGame(snapshot(g));
  assert.equal(loaded.bag[2],0);
  assert.equal(loaded[product+'Kits'],1);
  assert.deepEqual(loaded.chests.map(c=>c.slots[0]?.count??0),product==='workbench'?[2,1,999]:[1,0,999]);
  for(const chest of loaded.chests) if(chest.slots[0]) assert.equal(chest.slots[0].favorite,true);
});

test('Draft clears quick links only on committed exhaustion, before kit insertion',()=>{
  const g=setup();
  const slot=g.pack.cells.findIndex(c=>c?.item==='wood');
  // Wood has no use action today. Exercise the storage link directly.
  g.pack.quick[9]={slot};
  g.pack.cells[slot]={item:'wood',count:10,favorite:true};
  assert.ok(makeFixture(g,'workbench'));
  assert.deepEqual(g.pack.cells[slot],{item:'wood',count:6,favorite:true});
  assert.deepEqual(g.pack.quick[9],{slot});
  const benches=g.workbenches;
  g.workbenches=[];
  assert.equal(makeFixture(g,'chest'),false);
  assert.deepEqual(g.pack.quick[9],{slot});
  g.workbenches=benches;
  assert.ok(makeFixture(g,'chest'));
  assert.equal(g.pack.quick[9],null);
  assert.deepEqual(g.pack.cells[slot],{item:'chest',count:1});
});
