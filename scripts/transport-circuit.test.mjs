import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { restoreCircuit, circuitDelta, tickCircuit } from '../game/circuit.js';
import { init } from '../game/transport.js';

function setup(kind,baseAt=()=>null) {
  const g=createGame();
  g.map={...g.map,west:-512,east:512,top:-512,baseAt};
  Object.assign(g.h,{x:8,y:160,vy:0,grounded:true});
  const n={kind,x:0,y:144,on:false};
  init(g,n);
  g.circuit={nodes:[n],links:[]};
  return {g,n};
}

test('lever drives the lift through world ticks, stopped platform supports walking off',()=>{
  const {g,n}=setup('lift',(x,y)=>x>=16 && y===96?'stone':null);
  restoreCircuit(g,{circuit:{nodes:[{kind:'lever',x:-16,y:144,on:true},n],
    links:[{from:0,to:1,color:0}]}});
  for (let i=0;i<180;i++) tick(g,STEP);
  assert.equal(g.h.y,96);
  assert.ok(g.h.grounded);
  for (let i=0;i<32;i++) tick(g,STEP,{right:true});
  assert.ok(g.h.x>22);
  assert.equal(g.h.y,96);
  assert.ok(g.h.grounded);
});

test('reload keeps the raised lift rider on the pressure plate without reversing the cart',()=>{
  const g=createGame();
  Object.assign(g.h,{x:264,y:208,vy:0,grounded:true});
  restoreCircuit(g,{circuit:{nodes:[
    {kind:'lever',x:240,y:192,on:true},
    {kind:'lift',x:256,y:192,length:4},
    {kind:'pressure',x:256,y:128},
    {kind:'cart',x:304,y:128,length:4},
  ],links:[{from:0,to:1,color:0},{from:2,to:3,color:1}]}});
  for (let i=0;i<360;i++) tick(g,STEP);
  function assertParked(world) {
    const [,lift,plate,cart]=world.circuit.nodes;
    assert.equal(lift.travel,64);
    assert.equal(world.h.y,144);
    assert.equal(world.h.grounded,true);
    assert.equal(plate.on,true);
    assert.equal(cart.on,true);
    assert.equal(cart.travel,64);
    assert.equal(cart.returning,false);
  }
  assertParked(g);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assertParked(loaded);
  for (let i=0;i<60;i++) tick(loaded,STEP);
  assertParked(loaded);
});

test('cutting one wire isolates its cart while the other output stays live across reload',()=>{
  const {g,n}=setup('cart');
  restoreCircuit(g,{circuit:{nodes:[{kind:'lever',x:-16,y:144,on:true},n,
    {kind:'lift',x:48,y:144}],links:[{from:0,to:1,color:0},{from:0,to:2,color:1}]}});
  tickCircuit(g,.25);
  const save=JSON.parse(JSON.stringify(circuitDelta(g)));
  save.circuit.links.shift();
  restoreCircuit(g,save);
  const [lever,cart,lift]=g.circuit.nodes;
  assert.equal(cart.on,false);
  assert.equal(lift.on,true);
  tickCircuit(g,.25);
  lever.on=false;
  tickCircuit(g,.25);
  lever.on=true;
  tickCircuit(g,.25);
  assert.equal(cart.travel,12);
  assert.equal(lift.travel,36);
});
