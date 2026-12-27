import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot} from '../game/world.js';

const biomes={honey:'jungle',lava:'depths',poison:'mushroom',dew:'sky'};
for(const size of ['small','medium','large']) test(size+' v8 deposits and pools are confined to new maps',()=>{
  for(const seed of [0,1,42,999999]){
    const world=generatorVersion=>createGame(undefined,'fox',{size,seed,generatorVersion});
    const g=world(8),old=world(7);
    assert.ok(g.encounters);
    const found=new Set();
    for(let x=g.map.west;x<g.map.east;x+=16){
      const y=g.map.ground(x);
      assert.equal(y,old.map.ground(x));
      for(const h of [y,y+16]){
        const tile=g.map.baseAt(x,h,'front');
        if(!['sand','snow','ice'].includes(tile)) continue;
        assert.equal(g.map.biomeAt(x,h),tile==='sand'?'desert':'frost');
        assert.equal(old.map.baseAt(x,h,'front'),'dirt');
        found.add(tile);
      }
    }
    assert.deepEqual(found,new Set(['sand','snow','ice']));
    let gravel=false;
    for(let y=416;y<1600&&!gravel;y+=16)for(let x=-640;x<640;x+=16){
      if(g.map.baseAt(x,y,'front')!=='gravel') continue;
      assert.ok(y>g.map.ground(x));
      assert.equal(old.map.baseAt(x,y,'front'),'stone');
      gravel=true;
      break;
    }
    assert.ok(gravel);
    const liquids=new Set();
    for(const [key,[x,y,type]] of g.water.cells){
      if(!type) continue;
      assert.equal(g.map.biomeAt(x,y),biomes[type]);
      liquids.add(type);
      g.water.cells.delete(key);
    }
    assert.deepEqual(liquids,new Set(Object.keys(biomes)));
    assert.deepEqual(g.water.cells,old.water.cells);
    for(const map of [g,old]){
      map.used=true;
      const loaded=createGame(JSON.parse(JSON.stringify(snapshot(map))));
      assert.deepEqual(loaded.mapSpec,map.mapSpec);
      assert.deepEqual(loaded.water.cells,map.water.cells);
    }
  }
});
