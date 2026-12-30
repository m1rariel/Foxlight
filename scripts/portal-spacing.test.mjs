import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot } from '../game/world.js';
import { gateId } from '../game/gates.js';
import { CELL } from '../game/grid.js';
import { blocked, vertical } from '../game/terrain.js';
import { filled } from '../game/water.js';

for(const size of ['small','medium','large']){
  test('#554 · separated, usable portals survive reload in '+size,()=>{
    const surface=[],caves=[];
    for(const seed of [0,42,808,4411,571918,999999]){
      const spec={size,seed,generatorVersion:9};
      const g=createGame(undefined,'fox',spec);
      const portals=[g.greenPortal,...g.gates];
      assert.equal(new Set(g.gates.map(gateId)).size,24);
      assert.deepEqual(createGame(undefined,'fox',spec).gates,g.gates);
      for(const p of portals){
        const {x,y}=p;
        const gap=Math.min(...portals.filter(q=>q!==p).map(q=>Math.hypot(q.x-x,q.y-y)))/CELL;
        assert.ok(gap>=16,JSON.stringify({seed,x,y,gap}));
        if(y>=0)(y>g.map.ground(x)?caves:surface).push(gap);
        // The fixed green entrance uses the player footprint on stepped ground.
        assert.equal(blocked(g,x,y),false);
        if(p!==g.greenPortal)assert.equal(blocked(g,x,y,10,48),false,JSON.stringify({seed,p}));
        assert.equal(vertical(g,{x,y},y),y);
        assert.ok(!filled(g,x,y-1));
        Object.assign(g.h,{x,y});
        assert.equal(promptFor(g)?.type,'portal');
      }
      const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
      assert.equal(loaded.used,true);
      assert.deepEqual(loaded.gates,g.gates);
      assert.deepEqual(loaded.greenPortal,g.greenPortal);
    }
    for(const gaps of [surface,caves]){
      assert.ok(gaps.sort((a,b)=>a-b)[Math.floor(gaps.length/2)]>=48);
    }
  });
}
