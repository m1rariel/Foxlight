import { equipForVein } from './ore-loadout.mjs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { CELL, materialAt } from '../game/grid.js';
import { ORES } from '../game/ore-veins.js';
import { selectSlot } from '../game/pack-controls.js';
import { stockCount } from '../game/inventory.js';

// Standalone route with the appropriate pickaxe equipped at spawn. All world changes are tick input;
// map inspection only chooses a shaft, never prepares it or moves the hero.
// Usage: node scripts/ore-traversal.mjs [small|medium|large] [seed] [oreId] [attempts] [--version=7|9]
// With no arguments checks all seven ores on all 12 required v7 maps.
const at = (g,x,y) => materialAt(g.grid,x,y,'front',g.map.baseAt);
function step(g, input = {}) {
  tick(g, STEP, input);
  assert.ok(g.h.hp > 0 && !g.respawn, 'hero died');
}
function wait(g, n) { for(let i=0;i<n;i++)step(g); }
function mine(g,x,y) {
  assert.ok(selectSlot(g,{},1));
  for(let retry=0;retry<3 && at(g,x,y);retry++) {
    step(g,{block:{x,y}});wait(g,105);
  }
  assert.equal(at(g,x,y),null,'mining did not clear block');
}
function surface(g,x) {
  for(let i=0;i<30000;i++) {
    const distance=x-g.h.x;
    if(Math.abs(distance)<1.5) {
      wait(g,30);
      if(Math.abs(x-g.h.x)<2 && g.h.grounded)return;
    }
    step(g,{left:distance<0,right:distance>0,jump:Math.abs(distance)>12 && g.h.grounded});
  }
  throw new Error('surface walk timed out');
}
function candidates(g,id,limit) {
  const found=[];
  for(let x=g.map.west+CELL;x<g.map.east-CELL;x+=CELL) {
    for(let y=Math.max(32,g.map.ground(x));y<Math.min(g.map.bottom,2400);y+=CELL) {
      if(g.map.baseAt(x,y,'front')!==id)continue;
      found.push({x,y,score:Math.abs(x+8-256)+y*.2});break;
    }
  }
  return found.sort((a,b)=>a.score-b.score).slice(0,limit);
}
export function traverse(parameters,id,target) {
  const g=createGame(undefined,'fox',parameters);
  equipForVein(g,id);
  let stage='surface';
  try {
    surface(g,target.x+CELL/2);
    stage='shaft';
    for(let floor=0;floor<180 && !stockCount(g,id);floor++) {
      for(let frame=0;frame<1200 && !g.h.grounded;frame++)step(g);
      assert.ok(g.h.grounded,'hero must settle before mining');
      const y=g.h.y;
      assert.ok(y<=target.y, 'fell past target');
      mine(g,target.x,y);
      wait(g,30);
      assert.ok(g.h.y>y || stockCount(g,id)>0,'shaft did not advance');
    }
    assert.equal(stockCount(g,id),1,'target must drop exactly one ore');
    assert.equal(at(g,target.x,target.y),null);
    // A second real strike on the exhausted cell must not duplicate the drop.
    step(g,{block:{x:target.x,y:target.y}});wait(g,105);
    assert.equal(stockCount(g,id),1);
    stage='reload';
    const next=createGame(JSON.parse(JSON.stringify(snapshot(g))));
    assert.equal(stockCount(next,id),stockCount(g,id));
    assert.equal(at(next,target.x,target.y),null);
    assert.equal(next.h.hp,g.h.hp);
    assert.deepEqual(next.mapSpec,parameters);
    assert.deepEqual([next.h.x,next.h.y],[g.h.x,g.h.y]);
    step(next,{block:{x:target.x,y:target.y}});wait(next,105);
    assert.equal(stockCount(next,id),1);
    return {ok:true,...parameters,id,target,hero:{x:g.h.x,y:g.h.y,hp:g.h.hp},stock:stockCount(g,id)};
  } catch(error) {
    return {ok:false,...parameters,id,target,stage,hero:{x:g.h.x,y:g.h.y,hp:g.h.hp},reason:error.message};
  }
}
export function main(args=process.argv.slice(2)) {
  const versionArg=args.find(arg=>arg.startsWith('--version='));
  const generatorVersion=versionArg ? Number(versionArg.split('=')[1]) : 7;
  assert.ok([7,9].includes(generatorVersion),'supported traversal versions are 7 and 9');
  args=args.filter(arg=>arg!==versionArg);
  const [sizeFilter,seedFilter,oreFilter,attemptFilter]=args;
  assert.ok(args.length<=4,'too many arguments');
  assert.ok(!sizeFilter || ['small','medium','large'].includes(sizeFilter),'unknown size');
  assert.ok(seedFilter===undefined || /^(0|[1-9][0-9]*)$/.test(seedFilter) && Number.isSafeInteger(Number(seedFilter)), 'seed must be a nonnegative integer');
  assert.ok(!oreFilter || ORES.includes(oreFilter),'unknown ore');
  const attempts=Number(attemptFilter??8);
  assert.ok(Number.isInteger(attempts) && attempts>0,'attempts must be a positive integer');
  let passed=0,failed=0;
  for(const size of sizeFilter?[sizeFilter]:['small','medium','large'])
    for(const seed of seedFilter!==undefined?[Number(seedFilter)]:[42,0,1,999999]) {
      const parameters={size,seed,generatorVersion};
      const probe=createGame(undefined,'fox',parameters);
      for(const id of oreFilter?[oreFilter]:ORES) {
        assert.ok(ORES.includes(id),'unknown ore');
        const targets=candidates(probe,id,attempts);
        let result;
        for(const target of targets) {
          result=traverse(parameters,id,target);
          console.log(JSON.stringify(result));
          if(result.ok)break;
        }
        if(result?.ok)passed++;else failed++;
      }
    }
  console.log(JSON.stringify({summary:true,passed,failed}));
  if(failed)process.exitCode=1;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)main();
