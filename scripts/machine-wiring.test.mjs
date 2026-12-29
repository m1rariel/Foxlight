import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, growth, snapshot } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { CHEST_SIZE } from '../game/chests.js';
import { surface } from '../game/art.js';
import { includes } from '../game/ui.js';
import { clickCircuit, openCircuit, paintCircuit, tickCircuit, useCircuit } from '../game/circuit.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const source=[248,184], end=[280,200];
function setup() {
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  g.used=true;
  Object.assign(g.h,{x:264,y:208,grounded:true});
  const app={cam:18,viewTop:-6,hits:[],circuit:openCircuit(g),px:0,py:0};
  const screen=surface(512,288);
  function click(...steps) {
    for (const step of steps) {
      app.hits=[];
      paintCircuit(screen,g,app);
      const id=typeof step==='string'?step:undefined;
      const button=id && app.hits.find(hit=>hit.id===id);
      if (id) assert.ok(button,id);
      const x=id?button.x+button.w/2:step[0]-app.cam;
      const y=id?button.y+button.h/2:step[1]+app.viewTop;
      assert.equal(app.hits.find(hit=>includes(hit,x,y))?.id,id);
      clickCircuit(g,app,x,y,false,id);
    }
  }
  return {g,click};
}

test('lift, cart and belt stop on wire removal and reload mid-route',()=>{
  for (const kind of ['lift','cart','belt']) {
    const {g,click}=setup();
    const before=stockCount(g,'apple');
    click('lever',source,kind,end);
    if (kind==='belt') click('machine:cargo');
    click('wire',source,end);
    g.h.x=272;
    assert.ok(useCircuit(g,g.circuit.nodes[0]));
    for(let i=0;i<12;i++) tick(g,STEP);
    const device=g.circuit.nodes[1], position=device.travel;
    assert.ok(position>0,kind);
    if(kind==='lift') assert.ok(g.h.y<208);
    if(kind==='cart') assert.ok(g.h.x>272);
    click('wire',source,end);
    assert.equal(g.circuit.links.length,0);
    tickCircuit(g,1);
    assert.equal(device.travel,position);
    const next=reload(g);
    assert.equal(next.circuit.nodes[1].travel,position);
    if (kind==='belt') {
      assert.equal(next.circuit.nodes[1].cargo.item,'apple');
      assert.equal(stockCount(next,'apple'),before-1);
    }
  }
});

test('one pressure plate pumps a unit, irrigates and harvests only the ripe crop',()=>{
  const {g,click}=setup();
  g.h.x=200;
  g.crops=[0,0,-1];
  g.decor=[
    {item:'tank',x:144,y:176,amount:1,liquid:'water'},
    {item:'pipe',x:160,y:176},
    {item:'pump',x:176,y:176,enabled:false,elapsed:0},
    {item:'tank',x:192,y:176,amount:0,liquid:null},
  ];
  const plate=[216,200], pump=[184,184], tank=[200,184], harvest=[168,200];
  click('pressure',plate,'pump',pump,'water',tank,'machine:bed0','harvest',harvest,
    'wire',plate,pump,plate,tank,plate,harvest);
  assert.equal(g.circuit.links.length,3);
  g.h.x=216;
  for(let i=0;i<130;i++) tick(g,STEP);
  assert.equal(g.decor[0].amount,0);
  assert.equal(g.decor[3].amount,0);
  assert.ok(g.watered[0]);
  const next=reload(g);
  assert.ok(next.watered[0]);
  next.h.x=200;
  tickCircuit(next,STEP);
  next.crops[0]=growth;
  next.h.x=216;
  next.h.grounded=true;
  tickCircuit(next,STEP);
  assert.equal(stockCount(next,'crop'),1);
  assert.equal(next.watered[0],false);
  assert.ok(next.crops[1]>=0);
});

test('sorter editor routes two materials, persists rules and does not replay',()=>{
  const {g,click}=setup();
  g.chests=[1,2,3].map(id=>({id,x:312+id*16,y:208,slots:Array(CHEST_SIZE).fill(null)}));
  const input=g.chests[0].slots;
  input[0]={item:'stone',count:2};
  input[1]={item:'wood',count:3};
  click('lever',source,'sorter',end,'machine:source','machine:target','machine:item',
    'machine:target','machine:target','wire',source,end);
  assert.ok(input[0] && input[1]);
  assert.ok(useCircuit(g,g.circuit.nodes[0]));
  assert.deepEqual(g.chests.map(c=>c.slots[0]?.count),[undefined,2,3]);
  input[0]={item:'stone',count:1};
  const next=reload(g);
  assert.equal(next.circuit.nodes[1].rules.length,2);
  assert.deepEqual(next.chests.map(c=>c.slots[0]?.count),[1,2,3]);
});

test('switch controls one furnace batch even through a save with power on',()=>{
  const {g,click}=setup();
  g.stations.push({item:'furnace',x:280,y:208});
  g.knownRecipes.add('R014');
  addStock(g,'ironOre',4);
  addStock(g,'wood',2);
  click('switch',source,'furnace',end);
  const device=g.circuit.nodes[1];
  for(let i=0;device.recipe!=='R014' && i<20;i++) click('machine:next');
  assert.equal(device.recipe,'R014');
  click('wire',source,end);
  assert.ok(useCircuit(g,g.circuit.nodes[0]));
  tickCircuit(g,STEP);
  assert.equal(stockCount(g,'iron'),1);
  const next=reload(g);
  tickCircuit(next,STEP);
  assert.equal(stockCount(next,'iron'),1);
  assert.equal(stockCount(next,'ironOre'),2);
  assert.equal(stockCount(next,'wood'),1);
  assert.equal(next.circuit.nodes[1].recipe,'R014');
});
