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
