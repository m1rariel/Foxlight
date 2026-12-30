import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, ready } from '../game/world.js';
import { addStock, stockCount, stackName, moveItem } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';
import { editBlock } from '../game/terrain.js';
import { BEACON } from '../game/valley.js';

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
  assert.ok(makeFixture(g,'arrow'));
  assert.equal(stockCount(g,'plank'),5);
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
test('placed timber keeps the selected species across reload and mining',()=>{
  let g=createGame();
  addStock(g,'wood',1,'maple');
  addStock(g,'wood',1,'jungle');
  g.pack.quick[6]={slot:g.pack.cells.findIndex(c=>c?.species==='jungle')};
  g.quickSlot=6;
  assert.ok(editBlock(g,{x:288,y:192,material:'wood',place:true}));
  assert.ok(g.pack.cells.some(c=>c?.species==='maple'));
  g=reload(g);
  assert.ok(editBlock(g,{x:288,y:192,place:false}));
  assert.equal(g.pack.cells.find(c=>c?.species==='jungle')?.count,1);
  assert.ok(!snapshot(g).placedWood);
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

test('#344 · compact inventory preserves log species, quick links and crafted planks',()=>{
  for(const species of [undefined,'valley','woodland','shade','green','maple','jungle','mushroom']){
    let g=workshop();
    assert.equal(addStock(g,'wood',1,species),1);
    // Rotate the newly collected log into the legacy material order via an empty cell.
    for(const [from,to] of [[5,6],[4,5],[3,4],[2,3],[1,2],[0,1],[6,0]])
      assert(moveItem(g,{slot:from},{slot:to}));
    assert.equal(g.pack.cells[0].species,species);
    if(!species)assert.equal(snapshot(g).inventory,undefined);
    const before=g.pack;
    g=reload(reload(g));
    assert.deepEqual(g.pack.cells,before.cells);
    assert.deepEqual(g.pack.quick,before.quick);
    assert(makeFixture(g,'plank'));
    g=reload(g);
    assert.equal(stockCount(g,'wood'),0);
    assert.equal(g.pack.cells.find(c=>c?.item==='plank'&&c.species===species)?.count,2);
  }
});

test('#448 · placed timber survives reload at both sides of chunk boundaries',()=>{
  const save=snapshot(createGame());
  save.placedWood={};
  const kinds=['valley','woodland','shade','green','maple','jungle','mushroom',undefined];
  for(const [i,x] of [-528,-512,-16,0,496,512,1008,1024].entries()){
    const chunk=save.grid.chunks[Math.floor(x/512)]??={};
    chunk[x/16+',-2']={front:'wood'};
    if(kinds[i])save.placedWood[x+',-32']=kinds[i];
  }
  const game=createGame(save);
  assert.ok(game.used);
  const again=snapshot(reload(game));
  assert.deepEqual(again.placedWood,save.placedWood);
  assert.deepEqual(again.grid,save.grid);
});
