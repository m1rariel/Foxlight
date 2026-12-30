import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {award} from '../game/progression.js';
import {choose} from '../game/talents.js';

const saved=g=>JSON.parse(JSON.stringify(snapshot(g)));
function hidden(spec) {
  const g=createGame(undefined,'cat',spec);
  g.lit=g.knowsSpark=true;
  award(g,'beacon');
  tick(g,STEP,{ability:true});
  return g;
}

test('reloading Shadow Walk preserves only the remaining time and one triple attack',()=>{
  for(const spec of [undefined,{seed:42,size:'small',generatorVersion:9}]) {
    const g=hidden(spec);
    for(let i=0;i<120;i++)tick(g,STEP);
    const r=createGame(saved(createGame(saved(g))));
    assert.equal(r.h.shadow,g.h.shadow);
    assert.equal(r.h.shadowCooldown,g.h.shadowCooldown);
    const cast={x:r.h.x+50,y:r.h.y-15};
    tick(r,STEP,{cast});
    assert.equal(r.sparks[0].power,3);
    const after=createGame(saved(r));
    tick(after,STEP,{cast});
    assert.equal(after.sparks[0].power,1);
  }
});

test('20a preserves the fifth second, expires on schedule and cannot renew early',()=>{
  const g=createGame(undefined,'cat');
  for(const id of ['valley','mushroom','jungle','desert','frost','depths','sky','crystal']) {
    award(g,'boss',id);
    award(g,'mini',id);
    award(g,'biome',id);
  }
  assert.ok(choose(g,20,'a'));
  tick(g,STEP,{ability:true});
  const r=createGame(saved(g));
  assert.equal(r.h.shadow,5);
  for(let i=0;i<599;i++)tick(r,STEP);
  const end=createGame(saved(r));
  assert.ok(end.h.shadow>0);
  tick(end,STEP,{ability:true});
  assert.equal(end.h.shadow,0);
  assert.equal(end.h.ambush,false);
  assert.ok(end.h.shadowCooldown>0);
});

test('no shadow from old, invalid, non-Cat or respawn snapshots',()=>{
  const g=hidden(), raw=saved(g);
  for(const patch of [{shadow:undefined},{shadow:5},{shadow:'4'},{shadowCooldown:0},{species:'fox'}]) {
    const r=createGame({...raw,...patch});
    assert.ok(r.used);
    assert.equal(r.h.shadow,0);
    assert.equal(r.h.ambush,false);
  }
  g.h.hp=0;
  assert.equal(createGame(saved(g)).h.shadow,0);
});
