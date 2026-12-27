import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP, snapshot, promptFor } from '../game/world.js';
import { selectSlot } from '../game/pack-controls.js';
import { stockCount } from '../game/inventory.js';
import { maxVitals } from '../game/vitals.js';
import { materialAt } from '../game/grid.js';
import { run, walk, act, craft } from './material-route.mjs';

const at=(g,x,y)=>materialAt(g.grid,x,y,'front',g.map.baseAt);
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('v7 small/42: walk from spawn, harvest fuel, mine iron, return, smelt and make nails at a built anvil',t=>{
  let g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:7});
  assert.equal(g.h.x,256);
  assert.deepEqual(['wood','stone','ironOre','iron','nail'].map(id=>stockCount(g,id)),[0,0,0,0,0]);
  walk(g,32);
  const tree=g.nodes.find(n=>n.kind==='tree'&&n.x===32);assert.ok(tree);
  for(let log=0;log<11;log++) {
    for(let t=0;tree.respawn>0&&t<55/STEP;t++)run(g,1);
    assert.equal(tree.respawn,0);assert.ok(selectSlot(g,{},2));assert.equal(promptFor(g,2)?.x,32);
    for(let hit=0;hit<3;hit++){run(g,1,{press:true,attack:true});run(g,90);}
    assert.equal(stockCount(g,'wood'),log+1);
  }
  walk(g,264);craft(g,'R001',true);
  assert.equal(g.workbenches.length,1);assert.equal(stockCount(g,'wood'),7);
  let lastOre;
  // The whole shaft is excavated from the surface. Side headings are mined
  // nearest first, preserving sight; no terrain or player coordinates are edited.
  for(let floor=0;floor<70&&stockCount(g,'ironOre')<10;floor++) {
    const y=g.h.y;
    assert.ok(g.h.grounded&&y%16===0);
    if(y>=640) for(const row of [y-16,y]) for(let distance=1;distance<=2;distance++) for(const dir of [-1,1]) {
      const x=264+dir*distance*16;
      if(!at(g,x,row))continue;
      const iron=at(g,x,row)==='ironOre';act(g,x,row);
      if(iron)lastOre={x,y:row};
    }
    if(stockCount(g,'ironOre')>=10)break;
    const iron=at(g,264,y)==='ironOre';act(g,264,y);
    if(iron)lastOre={x:264,y};
    assert.ok(g.h.y>y,'The mined floor must advance the actual hero');
  }
  assert.ok(stockCount(g,'ironOre')>=10,JSON.stringify({iron:stockCount(g,'ironOre'),x:g.h.x,y:g.h.y}));
  assert.ok(lastOre);
  const ores=stockCount(g,'ironOre');
  act(g,lastOre.x,lastOre.y);assert.equal(stockCount(g,'ironOre'),ores);
  g=reload(g);assert.equal(stockCount(g,'ironOre'),ores);assert.equal(at(g,lastOre.x,lastOre.y),null);
  act(g,lastOre.x,lastOre.y);assert.equal(stockCount(g,'ironOre'),ores);
  const depth=g.h.y;
  for(let stairs=0;g.h.y>208&&stairs<100;stairs++) {
    const y=g.h.y-16;
    act(g,264,y,'stone',true);assert.equal(g.h.y,y);
  }
  assert.equal(g.h.y,208);
  // Face away from the existing bench through ordinary movement input.
  run(g,1,{left:g.workbenches[0].x>g.h.x,right:g.workbenches[0].x<g.h.x});run(g,20);
  craft(g,'R003',true);assert.equal(g.stations[0].item,'furnace');
  g=reload(g);
  for(let ingot=0;ingot<5;ingot++)craft(g,'R014');
  assert.equal(stockCount(g,'iron'),5);assert.equal(stockCount(g,'ironOre'),ores-10);assert.equal(stockCount(g,'wood'),0);
  walk(g,272);run(g,1,{right:true});run(g,20);craft(g,'R004',true);g=reload(g);
  assert.equal(stockCount(g,'iron'),1);assert.ok(g.stations.some(s=>s.item==='anvil'));
  craft(g,'R035');g=reload(g);
  assert.equal(stockCount(g,'iron'),0);assert.equal(stockCount(g,'nail'),8);
  assert.equal(g.h.hp,maxVitals.hp);assert.equal(g.mapSpec.generatorVersion,7);
  t.diagnostic(JSON.stringify({seed:42,size:'small',generatorVersion:7,depth,ironOre:ores,
    lastOre,bench:g.workbenches[0],stations:g.stations,nails:8}));
});
