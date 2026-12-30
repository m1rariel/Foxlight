import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editBlock } from '../game/terrain.js';
import { clickCircuit, openCircuit, restoreCircuit } from '../game/circuit.js';
import { transferBucket } from '../game/plumbing.js';

function setup(x,y) {
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x,y,vy:0,grounded:true});
  return g;
}

function reload(g) {
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(next.used);
  return next;
}

function advance(g,steps) {
  for (let i=0;i<steps;i++) tick(g,STEP);
}

function install(g,material,x,y) {
  assert.ok(addStock(g,material,1));
  assert.ok(editBlock(g,{x,y,material,place:true}));
}

function plate(g,device) {
  restoreCircuit(g,{circuit:{
    nodes:[{kind:'pressure',x:g.h.x-8,y:g.h.y-16},device],
    links:[{from:0,to:1,color:0}],
  }});
  advance(g,60);
  assert.ok(g.circuit.nodes[1].on);
  const loaded=reload(g);
  assert.ok(loaded.h.grounded);
  assert.ok(loaded.circuit.nodes[0].on);
  assert.ok(loaded.circuit.nodes[1].on);
  advance(loaded,60);
  return loaded;
}

function stepOffAndBack(g) {
  g.h.x+=16;
  tick(g,STEP);
  assert.equal(g.circuit.nodes[0].on,false);
  g.h.x-=16;
  advance(g,60);
  assert.ok(g.circuit.nodes[0].on);
}

test('#592 · holding a cloud plate through reload smelts one batch until re-entry',()=>{
  const g=setup(760,-304);
  install(g,'stone',784,-304);
  install(g,'furnace',784,-320);
  g.knownRecipes.add('R014');
  addStock(g,'ironOre',4);
  addStock(g,'wood',2);
  const loaded=plate(g,{kind:'furnace',x:784,y:-320,recipe:'R014'});
  const stock=world=>['iron','ironOre','wood'].map(item=>stockCount(world,item));
  assert.deepEqual(stock(g),[1,2,1]);
  assert.deepEqual(stock(loaded),[1,2,1]);
  stepOffAndBack(loaded);
  assert.deepEqual(stock(loaded),[2,0,0]);
});

test('#592 · an ice plate leaves the cart parked until a new press',()=>{
  const g=setup(2056,160);
  g.clock=2384;
  const loaded=plate(g,{kind:'cart',x:2080,y:144,length:1});
  const cart=loaded.circuit.nodes[1];
  assert.equal(g.circuit.nodes[1].travel,16);
  assert.deepEqual([cart.travel,cart.returning],[16,false]);
  stepOffAndBack(loaded);
  assert.deepEqual([cart.travel,cart.returning],[0,true]);
});

function plumbing() {
  const g=setup(184,208);
  ['tank','pipe','pump','tank'].forEach((item,i)=>install(g,item,144+16*i,176));
  g.bucket='water';
  assert.ok(transferBucket(g,g.decor[0]));
  g.crops[0]=-1;
  restoreCircuit(g,{circuit:{nodes:[
    {kind:'lever',x:160,y:192,on:true},
    {kind:'pump',x:176,y:176},
    {kind:'water',x:192,y:176,bed:0},
  ],links:[{from:0,to:1,color:0},{from:0,to:2,color:1}]}});
  advance(g,60);
  assert.ok(Math.abs(g.decor[2].elapsed-.5)<1e-9);
  return g;
}

function connections(g) {
  return g.circuit.links.map(l=>[l.from.kind,l.to.kind,l.color]);
}

for (const load of [false,true]) test('#598 · remounting a pump needs a fresh wire, reload='+load,()=>{
  let g=plumbing();
  assert.ok(editBlock(g,{x:176,y:176}));
  assert.deepEqual(g.circuit.nodes.map(n=>n.kind),['lever','water']);
  assert.deepEqual(connections(g),[['lever','water',1]]);
  if (load) g=reload(g);
  assert.ok(editBlock(g,{x:176,y:176,material:'pump',place:true}));
  const pump=g.decor.find(d=>d.item==='pump');
  const tanks=()=>g.decor.filter(d=>d.item==='tank').map(d=>[d.amount,d.liquid]);
  advance(g,120);
  assert.deepEqual([pump.enabled,pump.elapsed],[false,0]);
  assert.deepEqual(tanks(),[[1,'water'],[0,null]]);
  const app={cam:0,viewTop:0,circuit:openCircuit(g)};
  clickCircuit(g,app,0,0,false,'pump');
  clickCircuit(g,app,184,184,false);
  assert.equal(pump.enabled,false);
  clickCircuit(g,app,0,0,false,'wire');
  clickCircuit(g,app,168,200,false);
  clickCircuit(g,app,184,184,false);
  assert.deepEqual(connections(g),[['lever','water',1],['lever','pump',0]]);
  assert.ok(pump.enabled);
  advance(g,119);
  assert.deepEqual(tanks(),[[1,'water'],[0,null]]);
  tick(g,STEP);
  assert.deepEqual(tanks(),[[0,null],[1,'water']]);
  assert.equal(editBlock(g,{x:192,y:176}),null);
  assert.equal(g.circuit.links.length,2);
});

test('#598 · detaching the empty receiver removes only its irrigation outlet',()=>{
  const g=plumbing();
  assert.ok(editBlock(g,{x:192,y:176}));
  assert.deepEqual(g.circuit.nodes.map(n=>n.kind),['lever','pump']);
  assert.deepEqual(connections(g),[['lever','pump',0]]);
  assert.deepEqual(connections(reload(g)),connections(g));
  advance(g,60);
  assert.equal(g.decor[0].amount,1);
  assert.equal(g.decor[2].elapsed,0);
  assert.ok(editBlock(g,{x:192,y:176,material:'tank',place:true}));
  g.crops[0]=0;
  advance(g,121);
  assert.equal(g.decor[0].amount,0);
  assert.equal(g.decor[3].amount,1);
  assert.ok(!g.watered?.[0]);
});

test('#598 · removing a pump underneath an independent lever preserves its wire',()=>{
  const g=plumbing();
  restoreCircuit(g,{circuit:{
    nodes:[{kind:'lever',x:176,y:176,on:true},{kind:'water',x:192,y:176,bed:0}],
    links:[{from:0,to:1,color:2}],
  }});
  assert.ok(editBlock(g,{x:176,y:176}));
  assert.deepEqual(connections(g),[['lever','water',2]]);
  assert.deepEqual(connections(reload(g)),connections(g));
});
