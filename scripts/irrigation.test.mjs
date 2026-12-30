import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { restoreCircuit, tickCircuit } from '../game/circuit.js';
import { stockCount } from '../game/inventory.js';
import { tickPumps, transferBucket, restorePlumbing } from '../game/plumbing.js';
import { init, update, remove, actions, configure, hint, paintWatered } from '../game/irrigation.js';
import { surface } from '../game/art.js';

function device(g,kind,x=192,y=176,raw={}) {
  const n={kind,x,y,on:raw.on===true};
  assert.equal(init(g,n,raw),undefined);
  return n;
}
function signal(g,n,on,dt=1/60) {
  update(g,n,on,dt);
  n.on=on;
}
function garden() {
  const g=createGame();
  g.crops=[9,4,12];
  g.cropKinds=['crop','mint','mint'];
  g.cropKeys=['crop-0-1','crop-1-2','crop-2-3'];
  g.watered=[false,false,false];
  return g;
}
function line() {
  const g=garden();
  const [source,pipe,pump,tank]=g.decor=['tank','pipe','pump','tank'].map((item,i)=>{
    const d={item,x:144+i*16,y:176};
    restorePlumbing(d,{});
    return d;
  });
  const motor=device(g,'pump',176), outlet=device(g,'water');
  restoreCircuit(g,{circuit:{nodes:[{kind:'pressure',x:176,y:192}],links:[]}});
  function step(x,dt) {
    Object.assign(g.h,{x,y:208,grounded:true});
    tickCircuit(g,dt);
    const on=g.circuit.nodes[0].on;
    signal(g,motor,on,dt);
    tickPumps(g,dt);
    signal(g,outlet,on,dt);
  }
  return {g,source,pipe,pump,tank,motor,outlet,step};
}

for (const first of ['water','harvest']) test('simultaneous harvest saves water with '+first+' first',()=>{
  const {g,tank}=line();
  Object.assign(tank,{liquid:'water',amount:1});
  const water={kind:'water',x:192,y:176,bed:0};
  const harvest={kind:'harvest',x:192,y:192};
  const devices=first==='water' ? [water,harvest] : [harvest,water];
  restoreCircuit(g,{circuit:{
    nodes:[{kind:'lever',x:176,y:192},...devices],
    links:[{from:0,to:1,color:0},{from:0,to:2,color:0}],
  }});
  const before=stockCount(g,'crop');
  g.circuit.nodes[0].on=true;
  tickCircuit(g,STEP);
  const outlet=g.circuit.nodes.find(n=>n.kind==='water');
  assert.equal(outlet.bed,0);
  assert.equal(outlet.on,true);
  assert.equal(g.crops[0],-1);
  assert.equal(stockCount(g,'crop'),before+1);
  assert.equal(g.watered[0],false);
  assert.deepEqual([tank.liquid,tank.amount],['water',1]);
});

test('raised lift pressure keeps 0.75 s of pump progress through a world save',()=>{
  const {g,source,pump}=line();
  Object.assign(g.h,{x:264,y:208,vy:0,grounded:true});
  restoreCircuit(g,{circuit:{nodes:[
    {kind:'lever',x:240,y:192,on:true},
    {kind:'lift',x:256,y:192,length:4},
    {kind:'pressure',x:256,y:128},
    {kind:'pump',x:pump.x,y:pump.y},
  ],links:[{from:0,to:1,color:0},{from:2,to:3,color:1}]}});
  for (let i=0;i<360;i++) tick(g,STEP);
  g.bucket='water';
  assert.ok(transferBucket(g,source));
  for (let i=0;i<Math.round(.75/STEP);i++) tick(g,STEP);
  function checkProgress(world) {
    const [,lift,plate,motor]=world.circuit.nodes;
    assert.equal(lift.travel,64);
    assert.equal(world.h.y,144);
    assert.equal(world.h.grounded,true);
    assert.equal(plate.on,true);
    assert.equal(motor.on,true);
    const physical=world.decor.find(d=>d.item==='pump');
    assert.equal(physical.enabled,true);
    assert.ok(Math.abs(physical.elapsed-.75)<1e-9,'elapsed = '+physical.elapsed);
  }
  checkProgress(g);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  checkProgress(loaded);
  const tanks=loaded.decor.filter(d=>d.item==='tank').sort((a,b)=>a.x-b.x);
  for (let i=1;i<Math.round(.25/STEP);i++) tick(loaded,STEP);
  assert.deepEqual(tanks.map(d=>d.amount),[1,0]);
  tick(loaded,STEP);
  assert.deepEqual(tanks.map(d=>d.amount),[0,1]);
  assert.equal(tanks[1].liquid,'water');
});

test('pressure drives a real pump and outlet, one unit per planting',()=>{
  const {g,source,pump,tank,step}=line();
  for (let i=0;i<2;i++) {
    g.bucket='water';
    assert.ok(transferBucket(g,source));
  }
  step(160,2);
  assert.equal(source.amount,2);
  step(184,.99);
  assert.equal(pump.enabled,true);
  assert.equal(g.watered[1],false);
  step(184,.01);
  assert.deepEqual(g.watered,[false,true,false]);
  assert.deepEqual([source.amount,tank.amount,tank.liquid],[1,0,null]);
  step(184,1);
  assert.deepEqual([source.amount,tank.amount,tank.liquid],[0,1,'water']);
  step(160,1);
  assert.equal(pump.enabled,false);
});

test('empty supply, broken line and wrong liquids leave dry beds untouched',()=>{
  const {g,source,pipe,tank,step}=line();
  step(184,5);
  assert.equal(g.watered[1],false);
  g.decor.splice(g.decor.indexOf(pipe),1);
  Object.assign(source,{liquid:'water',amount:2});
  step(184,5);
  assert.equal(source.amount,2);
  for (const liquid of ['lava','poison','dew','honey','unknown','water']) {
    Object.assign(tank,{liquid,amount:liquid==='water'?9:1});
    step(184,5);
    assert.equal(tank.amount,liquid==='water'?9:1);
    assert.equal(g.watered[1],false);
  }
});

test('unmount stops the physical pump and a missing tank cannot supply a bed',()=>{
  const {g,source,pump,motor,tank,outlet,step}=line();
  Object.assign(source,{liquid:'water',amount:1});
  step(184,.5);
  remove(g,motor);
  tickPumps(g,1);
  assert.deepEqual([pump.enabled,pump.elapsed,source.amount],[false,0,1]);
  g.decor.splice(g.decor.indexOf(tank),1);
  signal(g,outlet,true);
  assert.equal(g.watered[1],false);
  assert.match(hint(g,outlet),/резервуар/);
});

test('outlet settings survive JSON, reject distant beds and skip empty plots',()=>{
  const {g,tank,outlet}=line();
  const buttons=actions(g,outlet);
  assert.equal(buttons.length,3);
  assert.ok(buttons.every(b=>b.label.length<=14));
  assert.match(configure(g,outlet,'bed2'),/Грядка 3/);
  const saved=JSON.parse(JSON.stringify(outlet));
  const restored=device(g,'water',192,176,saved);
  assert.equal(restored.bed,2);
  Object.assign(tank,{liquid:'water',amount:2});
  signal(g,restored,true,0);
  assert.equal(tank.amount,2);
  g.crops[2]=-1;
  signal(g,restored,true);
  assert.equal(tank.amount,2);
  g.crops[2]=0;
  signal(g,restored,true);
  assert.deepEqual(g.watered,[false,false,true]);
  assert.equal(tank.amount,1);
  assert.equal(device(g,'water',192,176,{bed:99}).bed,1);
  tank.x=320;
  assert.match(init(g,{kind:'water',x:320,y:176},saved),/трёх клеток/);
});

test('mounting requires the matching physical component in the exact cell',()=>{
  const {g}=line();
  assert.match(init(g,{kind:'water',x:176,y:176}),/резервуар/);
  assert.match(init(g,{kind:'pump',x:192,y:176}),/насос/);
  assert.match(init(g,{kind:'pump',x:176,y:192}),/насос/);
  assert.match(init(g,{kind:'harvest',x:320,y:176}),/трёх клеток/);
});

test('zero-time harvest edge survives save once and can be cancelled before simulation',()=>{
  const g=garden(), n=device(g,'harvest');
  signal(g,n,true,0);
  signal(g,n,true,0);
  assert.deepEqual(g.crops,[9,4,12]);
  const restored=device(g,'harvest',192,176,JSON.parse(JSON.stringify(n)));
  signal(g,restored,true,0);
  signal(g,restored,true);
  assert.deepEqual(g.crops,[-1,4,-1]);
  g.crops[1]=12;
  const held=device(g,'harvest',192,176,JSON.parse(JSON.stringify(restored)));
  signal(g,held,true,0);
  signal(g,held,true);
  assert.equal(g.crops[1],12);
  signal(g,held,false,0);
  signal(g,held,true,0);
  signal(g,held,false,0);
  signal(g,held,false);
  assert.equal(g.crops[1],12);
});

test('mature crop and mint pay once, immature mint and its moisture survive',()=>{
  const g=garden(), n=device(g,'harvest');
  g.watered.fill(true);
  const totals=()=>['apple','crop','mint'].map(id=>stockCount(g,id));
  const before=totals();
  signal(g,n,true);
  assert.deepEqual(g.crops,[-1,4,-1]);
  assert.deepEqual(g.watered,[false,true,false]);
  assert.deepEqual(g.cropKeys,[null,'crop-1-2',null]);
  assert.deepEqual(g.professions.harvested,['crop-0-1','crop-2-3']);
  signal(g,n,false);
  signal(g,n,true);
  assert.deepEqual(totals(),before.map(v=>v+1));
  g.crops[1]=12;
  const restored=device(g,'harvest',192,176,JSON.parse(JSON.stringify(n)));
  signal(g,restored,true,0);
  signal(g,restored,true);
  assert.equal(g.crops[1],12);
  signal(g,restored,false);
  signal(g,restored,true,0);
  assert.equal(g.crops[1],12);
  signal(g,restored,true);
  assert.equal(g.crops[1],-1);
  assert.equal(stockCount(g,'mint'),before[2]+2);
});

test('no partial reward with only one free slot',()=>{
  const g=garden(), n=device(g,'harvest');
  g.pack.cells.fill({item:'stone',count:999});
  g.pack.cells[0]=null;
  signal(g,n,true);
  assert.equal(stockCount(g,'apple'),0);
  assert.equal(stockCount(g,'crop'),0);
  assert.equal(stockCount(g,'mint'),1);
  assert.deepEqual(g.crops,[9,4,-1]);
  assert.equal(g.cropKeys[0],'crop-0-1');
});

test('wet soil stays on the selected box with camera offsets and clears after harvest',()=>{
  const g=garden(), b=surface(96,64);
  b.offsetY=-176;
  paintWatered(b,g,160);
  assert.ok(!b.data.some(Boolean));
  g.watered[0]=true;
  paintWatered(b,g,160);
  const pixels=[];
  b.data.forEach((color,i)=>{ if (color) pixels.push([i%b.w,Math.floor(i/b.w)]); });
  assert.equal(pixels.length,12);
  assert.ok(pixels.every(([x,y])=>[11,12,13,24,25,26].includes(x) && [31,32].includes(y)));
  signal(g,device(g,'harvest'),true);
  b.data.fill(0);
  paintWatered(b,g,160);
  assert.ok(!b.data.some(Boolean));
});

test('#475 · the harvester credits a new planting even after the counter wraps',()=>{
  let g=createGame();
  g.h.x=201;
  g.professions.harvested=Array.from({length:512},(_,i)=>'crop-1-'+(i+1));
  g.cropSeq=Number.MAX_SAFE_INTEGER;
  g=createGame(snapshot(g));
  assert.ok(g.used);
  for(let i=0;i<66;i++)tick(g,STEP,{press:i===0,use:i===0});
  assert.equal(g.cropKeys[1],'crop-1-513');
  g=createGame(snapshot(g));
  assert.ok(g.used);
  for(let i=0;i<1200;i++)tick(g,STEP,{});
  const n=device(g,'harvest');
  signal(g,n,true);
  assert.equal(g.professions.harvested.at(-1),'crop-1-513');
  assert.equal(g.professions.farming.xp,5);
  signal(g,n,false);
  signal(g,n,true);
  assert.equal(g.professions.farming.xp,5);
  assert.equal(g.crops[1],-1);
});
