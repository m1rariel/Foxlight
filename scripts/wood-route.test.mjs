import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, ready } from '../game/world.js';
import { addStock, stockCount, stackName } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';
import { BEACON } from '../game/valley.js';
import { craft, logs, walk } from './material-route.mjs';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function workshop(){
  const g=createGame();
  g.workbenches.push({x:280,y:208});
  g.chests.push({id:1,x:248,y:208,slots:Array(40).fill(null)});
  return g;
}
test('R030 follows the consumed log, including adjacent chest and universal wood',()=>{
  let g=workshop();
  addStock(g,'wood',1,'maple');
  addStock(g,'wood',1);
  g.chests[0].slots[1]={item:'wood',species:'jungle',count:1};
  for(const species of ['maple',undefined,'jungle']){
    assert.ok(makeFixture(g,'plank'));
    g=reload(g);
    assert.equal(g.pack.cells.find(c=>c?.item==='plank'&&c.species===species)?.count,2);
  }
  const boards=g.pack.cells.filter(c=>c?.item==='plank');
  assert.equal(new Set(boards.map(stackName)).size,3);
  assert.equal(stockCount(g,'wood'),0);
  assert.equal(g.chests[0].slots[1],null);
  assert.ok(!makeFixture(g,'plank'));
  g.stations.push({item:'sawmill',x:280,y:208});
  assert.ok(makeFixture(g,'floor'));
  assert.equal(stockCount(g,'plank'),4);
});
test('R002 accepts mixed species and old wood without partial payments',()=>{
  const g=workshop();
  addStock(g,'wood',2,'valley');
  addStock(g,'wood',1);
  const slots=g.chests[0].slots;
  slots[0]={item:'wood',species:'jungle',count:2};
  assert.ok(!makeFixture(g,'chest'));
  assert.equal(stockCount(g,'wood'),3);
  assert.equal(slots[0].count,2);
  slots[0].count++;
  assert.ok(makeFixture(g,'chest'));
  assert.equal(slots[0],null);
  assert.equal(stockCount(g,'wood'),0);
  assert.equal(stockCount(reload(g),'chest'),1);
});
test('old wood and new species both light the beacon once',()=>{
  for(const species of [undefined,'green']){
    let g=createGame();
    for(const id of ['crop','stone','spark'])addStock(g,id,1);
    addStock(g,'wood',1,species);
    g=reload(g);
    assert.ok(ready(g));
    Object.assign(g.h,{x:BEACON,y:g.map.ground(BEACON),grounded:true});
    tick(g,STEP,{use:true,press:true});
    for(let i=0;i<90;i++)tick(g,STEP);
    assert.ok(g.lit);
    assert.equal(stockCount(reload(g),'wood'),0);
  }
});


test('harvested wood and its boards keep the real tree species through reload',()=>{
  let g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:7});
  const species=g.nodes.find(n=>n.kind==='tree' && n.x===32).style;
  logs(g,5);
  walk(g,264);
  craft(g,'R001',true);
  assert.equal(g.pack.cells.find(c=>c?.item==='wood').species,species);
  craft(g,'R030');
  g=reload(g);
  assert.equal(g.pack.cells.find(c=>c?.item==='plank').species,species);
  assert.equal(stockCount(g,'wood'),0);
});
