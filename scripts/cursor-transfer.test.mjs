import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { editPack } from '../game/pack-controls.js';
import { quickItem } from '../game/inventory.js';

test('Whole stacks swap along with shortcuts, partial stacks stay on the cursor',()=>{
  const g=createGame(), app={};
  const apple=g.pack.quick[4].slot, sword=g.pack.quick[0].slot;
  const click=(slot,right=false)=>editPack(g,app,'cell:'+slot,right);
  click(apple,true);
  assert.equal(click(sword),false);
  assert.equal(app.packSelection.count,1);
  assert.equal(g.pack.cells[apple].count,2);
  click(apple);
  click(apple);
  assert.ok(click(sword));
  assert.equal(app.packSelection,null);
  const loaded=createGame(snapshot(g));
  assert.equal(loaded.pack.cells[sword].item,'apple');
  assert.equal(loaded.pack.cells[apple].instanceId,'starter:sword');
  assert.equal(quickItem(loaded,0),'sword');
  assert.equal(quickItem(loaded,4),'apple');
});

test('Chest swap, favorite, overflow remainder and reload preserve quantities',()=>{
  const g=createGame({...snapshot(createGame()),chests:[{id:1,x:264,y:208,slots:[
    {item:'wood',count:3},{item:'wood',count:998}]}]});
  const app={chestOpen:true,chestId:1};
  const click=(id,mods)=>editPack(g,app,id,false,mods);
  click('deposit:apple:0',{altKey:true});
  click('take:0');
  assert.ok(click('deposit:apple:0'));
  assert.equal(g.pack.quick[4],null);
  click('deposit:wood:0');
  assert.ok(click('take:1'));
  assert.equal(app.packSelection.count,2);
  const loaded=createGame(snapshot(g));
  assert.equal(loaded.pack.cells[0].count,2);
  assert.deepEqual(loaded.chests[0].slots.slice(0,2),[
    {item:'apple',count:2,favorite:true},{item:'wood',count:999}]);
});
