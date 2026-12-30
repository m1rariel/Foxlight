import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, readableProgress } from '../game/world.js';
import { award, points, xp } from '../game/progression.js';
import { buyTalent } from '../game/talents.js';
import { launcher } from '../game/launcher.js';
import { session } from '../game/session.js';

const spec={seed:42,size:'small',generatorVersion:9};
const slot='foxlight.slot.'+'a'.repeat(32), last='foxlight.last.v1';
const sound={play(){},enable(){}};
function purchased(map) {
  const g=createGame(undefined,'cat',map);
  g.lit=g.knowsSpark=true;
  assert.equal(award(g,'beacon'),100);
  assert.ok(buyTalent(g,'breath'));
  return JSON.parse(JSON.stringify(snapshot(g)));
}

for(const [key,map] of [['foxlight.valley.v1',undefined],['foxlight.world.v2',spec]]) {
  test('#581 · '+key+' checks event receipts, purchases and the unspent balance',()=>{
    const save=purchased(map), {progression:p,talents:t}=save;
    const invalid=[
      {progression:null},{progression:undefined},{talents:null},{talents:undefined},
      ...[{events:null},{events:[null]},{events:[['beacon',null]]},{events:[['unknown']]},
        {events:[['beacon'],['beacon']]},{xp:101},{points:-1},{points:0.5},{points:1},{points:2}]
        .map(patch=>({progression:{...p,...patch}})),
      ...[{learned:null},{learned:[]},{learned:['unknown']},{learned:[['breath']]},
        {learned:['breath','reach']},{species:'wolf'},{choices:null},{choices:{10:'a'}},
        {choices:{1:'a'}},{cooldown:1},{cooldown:-1},{cooldown:31}]
        .map(patch=>({talents:{...t,...patch}})),
      {talents:{...t,learned:['glow']},knowsSpark:false},
      {talents:{...t,learned:['breath','breath']},
        progression:{xp:250,points:0,events:[['beacon'],['boss','valley']]}},
    ];
    for(const patch of invalid) {
      const bad={...save,...patch};
      assert.equal(readableProgress(bad),false,JSON.stringify(patch));
      assert.equal(createGame(bad).used,false,JSON.stringify(patch));
    }
    const restored=createGame(save);
    assert.ok(restored.used);
    assert.deepEqual(restored.h.talents,['breath']);
    assert.equal(points(restored),0);
    delete save.progression;
    delete save.talents;
    const migrated=createGame(save);
    assert.ok(migrated.used);
    assert.equal(points(migrated),1);
    const reloaded=createGame(snapshot(migrated));
    assert.equal(xp(reloaded),100);
    assert.equal(award(reloaded,'beacon'),0);
  });

  test('#581 · '+key+' cannot be overwritten by session or Continue after damage',()=>{
    const good=JSON.stringify(snapshot(createGame(undefined,'wolf',spec)));
    for(const field of ['events','learned']) {
      const save=purchased(map);
      save[field==='events'?'progression':'talents'][field]=null;
      const raw=JSON.stringify(save);
      const files=new Map([[key,raw],[last,key]]);
      const storage={probe(){},slots:()=>[slot],getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
      const direct=session({storage,sound});
      assert.equal(direct.status().mode,'create');
      direct.blur();
      assert.equal(files.get(key),raw);
      files.set(slot,good);
      const play=launcher({storage,sound,fullscreen(){}});
      play.frame(1,512,288);
      play.pointerDown(0,380,160,false,false);
      play.release(0,380,160);
      play.frame(41,512,288);
      assert.equal(play.status().mode,'library');
      assert.equal(play.point(120,74),undefined);
      assert.equal(play.point(120,110).id,'open:1');
      play.keyDown('Escape');
      play.keyDown('Enter');
      assert.equal(play.status().species,'wolf');
      play.blur();
      assert.equal(files.get(last),slot);
      assert.equal(files.get(key),raw);
    }
  });
}
