import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { CELL } from '../game/grid.js';
import { filled, flow, fluidAt, fluidLimit, loadWater } from '../game/water.js';
import { blocked, vertical } from '../game/terrain.js';
import { bucketAt } from '../game/buckets.js';
import { addStock, bindQuick, stockCount } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { fishingRod } from '../game/fishing-items.js';
import { castFishing, tickFishing } from '../game/fishing.js';
import { regions } from '../game/journey.js';

const world=(size,seed,generatorVersion=9)=>createGame(null,'fox',{generatorVersion,size,seed});
function originalWater({map,mapSpec,grid}) {
  const original={map,mapSpec,grid};
  loadWater(original);
  return original.water.cells;
}

for(const size of ['small','medium','large'])test('#576 · '+size+' v9 has eight stable pools with dry banks and clear casts',()=>{
  // Include overlapping valley gates and two steep jungles.
  const seeds=size==='small'?[0,9,42,140,147,47852,635467,999999]:[0,42,147,999999];
  for(const seed of seeds) {
    const g=world(size,seed),before=snapshot(g);
    const original=originalWater(g),pools=new Map();
    assert.ok(g.water.cells.size<=fluidLimit);
    for(const [key,p] of original)assert.deepEqual(g.water.cells.get(key),p);
    for(let i=0;i<10;i++)flow(g,.1);
    assert.ok(g.water.settled);
    assert.deepEqual(snapshot(g).water,before.water);
    assert.deepEqual(snapshot(g).grid,before.grid);
    for(const [key,p] of g.water.cells) {
      if(original.has(key))continue;
      const [x,y]=p,id=g.map.biomeAt(x,y);
      assert.equal(p.length,2);
      assert.equal(g.map.baseAt(x,y,'front'),null);
      assert.notEqual(g.map.baseAt(x,y+CELL,'front'),'titaniumOre');
      assert.ok(g.map.baseAt(x,y+CELL,'front'));
      assert.ok(!filled(g,x,y-CELL));
      for(const s of [...g.gates,g.greenPortal,...g.treasureSites,...g.miniSites,...g.workshopSites])
        assert.ok(Math.abs(s.y-y-CELL)>=32 || Math.abs(s.x-x-CELL/2)>=32,seed+' '+key);
      if(!pools.has(id))pools.set(id,[]);
      pools.get(id).push(p);
    }
    assert.deepEqual(new Set(pools.keys()),new Set(regions),size+'/'+seed);
    assert.equal(addStock(g,fishingRod,1),1);
    assert.ok(bindQuick(g,5,{slot:g.pack.cells.findIndex(c=>c?.item===fishingRod)}));
    assert.ok(selectSlot(g,{},5));
    for(const [id,points] of pools) {
      const [x,y]=points[0];
      const note=size+'/'+seed+' '+id+' '+x+','+y;
      assert.ok(points.length<=3,note);
      assert.ok([x-CELL/2,x-CELL].some(bank=>{
        const feet=g.map.baseAt(bank,y,'front')?y:y+CELL;
        Object.assign(g.h,{x:bank,y:feet,grounded:true});
        return !blocked(g,bank,feet) && vertical(g,g.h,feet)===feet &&
          !filled(g,bank,feet-6) && !promptFor(g);
      }),note);
      for(const [u,v] of points) {
        assert.ok(castFishing(g,{x:u+CELL/2,y:v+2}),note);
        assert.equal(g.map.biomeAt(g.fishing.x,g.fishing.y),id,note);
        assert.equal(tickFishing(g,0,{press:true}),'missed',note);
      }
    }
  }
});

test('#576 · older worlds retain their original water and loading never refills a drained pool',()=>{
  for(const version of [7,8]) {
    const g=world('small',42,version);
    assert.deepEqual(g.water.cells,originalWater(g));
  }
  const g=world('small',42);
  assert.deepEqual(g.water.cells,world('small',42).water.cells);
  const original=originalWater(g);
  const [x,y]=[...g.water.cells].find(([key])=>!original.has(key))[1];
  Object.assign(g.h,{x:x-CELL/2,y:g.map.ground(x-CELL/2),grounded:true});
  assert.equal(addStock(g,'bucket',1),1);
  assert.equal(bucketAt(g,x,y,'bucket'),'waterBucket');
  const save=JSON.parse(JSON.stringify(snapshot(g)));
  const loaded=createGame(save);
  assert.equal(loaded.used,true);
  assert.equal(stockCount(loaded,'waterBucket'),1);
  assert.equal(fluidAt(loaded,x,y),null);
  assert.deepEqual(loaded.water.cells,g.water.cells);
  assert.deepEqual(createGame({...save,water:[...original.values()]}).water.cells,original);
  assert.equal(createGame({...save,water:[]}).water.cells.size,0);
});
