import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { blockTarget } from '../game/terrain.js';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { materialAt } from '../game/grid.js';
import { captureBlueprint, clickBlueprint, openBlueprint, previewBlueprint } from '../game/blueprint.js';
import { mixFluids } from '../game/mixtures.js';
import { spaceFree } from '../game/chest-placement.js';
import { clickCircuit, openCircuit } from '../game/circuit.js';
import { nearbyTreasure, takeTreasure, treasureLeft } from '../game/treasure.js';
import { siteReused } from '../game/treasure-sites.js';

function setup(){
  const g=createGame(undefined,'fox',{generatorVersion:9,seed:42,size:'small'});
  assert.deepEqual(g.treasureSites.find(p=>p.id==='valley'),{id:'valley',x:885,y:160});
  Object.assign(g.h,{x:848,y:160,grounded:true});
  return g;
}
const plan={width:3,height:2,parts:Array.from({length:6},(_,i)=>
  ({x:i%3,y:Math.floor(i/3),layer:'front',item:'stone'}))};
const anchor={x:54,y:9};

test('#573 · blueprints mark the whole chest, charge nothing, keep the back wall usable and unlock the site after E',()=>{
  let g=setup();
  g.blueprint=structuredClone(plan);
  addStock(g,'stone',6);
  assert.equal(captureBlueprint(g,{x:54,y:8,width:3,height:2}),null);
  const state={...openBlueprint(g),anchor};
  assert.ok(previewBlueprint(g,plan,anchor).conflicts.has('1,1'));
  assert.ok(previewBlueprint(g,plan,anchor).conflicts.has('1,0'));
  assert.equal(previewBlueprint(g,{...plan,parts:plan.parts.map(p=>({...p,layer:'back'}))},anchor).conflicts.size,0);
  assert.equal(clickBlueprint(g,{blueprint:state},0,0,false,'blueprint-build'),false);
  assert.equal(state.error,'Есть помехи');
  assert.equal(stockCount(g,'stone'),6);
  for(const [item,layer] of [['table','object'],['workbench','object'],['mannequin','object'],['chest','object'],['doorBottom','front']]){
    const object={width:2,height:2,parts:[{x:0,y:1,layer,item}]};
    assert.ok(previewBlueprint(g,object,{x:55,y:9}).conflicts.has('0,1'),item);
  }
  assert.equal(spaceFree(g,888,160),false);
  assert.equal(blockTarget(g,{x:880,y:144,place:true,material:'stone'})?.ok,false);
  g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  g.h.x=885;
  assert.equal(nearbyTreasure(g)?.id,'valley');
  tick(g,STEP,{press:true,use:true});
  g.h.x=848;
  assert.equal(spaceFree(g,888,160),true);
  assert.equal(previewBlueprint(g,plan,anchor).conflicts.size,0);
  const app={blueprint:{...openBlueprint(g),anchor}};
  assert.equal(clickBlueprint(g,app,0,0,false,'blueprint-build'),true,app.blueprint.error);
  assert.equal(stockCount(g,'stone'),0);
  assert.equal(materialAt(g.grid,880,144,'front',g.map.baseAt),'stone');
});

test('#573 · a fluid reaction cannot solidify across the opening of a closed treasure chest',()=>{
  const g=setup(),points=[[864,144],[880,144,'lava']];
  g.water.cells=new Map(points.map(p=>[p[0]+','+p[1],p]));
  mixFluids(g,points);
  assert.equal(g.water.cells.size,2);
  assert.ok(!materialAt(g.grid,880,144,'front',g.map.baseAt));
  assert.ok(!materialAt(g.grid,864,144,'front',g.map.baseAt));
});

test('#573 · lever placement is held until the find is open, then it can be placed and removed',()=>{
  const g=setup(),app={cam:640,viewTop:0,circuit:openCircuit(g)};
  const click=secondary=>clickCircuit(g,app,248,152,secondary);
  click(false);
  assert.equal(app.circuit.hint,'Сначала открой сундук');
  assert.equal(g.circuit.nodes.length,0);
  g.h.x=885;
  tick(g,STEP,{press:true,use:true});
  click(false);
  assert.equal(g.circuit.nodes[0]?.kind,'lever');
  click(true);
  assert.equal(g.circuit.nodes.length,0);
});

test('#573 · building over an open chest gives E to the new device and keeps unclaimed items in the guide',()=>{
  const g=setup(),app={cam:640,viewTop:0,circuit:openCircuit(g)};
  addStock(g,'sand',999*30);
  g.h.x=885;
  tick(g,STEP,{press:true,use:true});
  const p=nearbyTreasure(g);
  assert.equal(p?.id,'valley');
  assert.ok(treasureLeft(g.treasureLoot.valley));
  clickCircuit(g,app,248,152,false);
  assert.equal(g.circuit.nodes.length,1);
  assert.ok(siteReused(g,p));
  assert.equal(nearbyTreasure(g),undefined);
  const copy=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(nearbyTreasure(copy),undefined);
  removeStock(copy,'sand',999*30);
  assert.ok(takeTreasure(copy,p.id));
  assert.equal(treasureLeft(copy.treasureLoot.valley),false);
});
