import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { makeFixture, fixtureInfo } from '../game/craft.js';
import { editPack } from '../game/pack-controls.js';
import { stockCount, addStock } from '../game/inventory.js';
import { placeStation } from '../game/chest-placement.js';
import { CELL } from '../game/grid.js';
import { SMITHING_XP, MAX_XP, MAX_LEVEL, levelFor, PROFESSIONS } from '../game/professions.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const cells=stacks=>stacks.concat(Array(30-stacks.length).fill(null));
function setup(generated=false,iron=1) {
  const base=createGame(undefined,'fox',generated?{seed:42,size:'small',generatorVersion:7}:undefined);
  return createGame({...snapshot(base),x:264,y:208,
    inventory:{version:3,capacity:30,appleDefault:false,
      cells:cells(iron?[{item:'iron',count:iron}]:[]),quick:Array(10).fill(null)},
    knownRecipes:['R035'],
    stations:[{item:'anvil',x:264+3*CELL,y:208}],
  });
}
function refused(g,product='nail') {
  const before=snapshot(g);
  assert.equal(fixtureInfo(g,product).ready,false);
  assert.deepEqual(snapshot(g),before,'availability does not grant practice');
  assert.equal(makeFixture(g,product),false);
  assert.deepEqual(snapshot(g),before,'refusal preserves stocks and every profession');
}

for(const generated of [false,true]) {
  test(`anvil crafting through the recipe UI grants one batch and practice once, then survives reload (${generated?'v7':'valley'})`,()=>{
    const g=setup(generated),app={};
    const before=structuredClone(g.professions);
    const preview=fixtureInfo(g,'nail');assert.ok(preview.ready);
    assert.deepEqual(g.professions,before);
    editPack(g,app,'craft');editPack(g,app,'recipe:R035');
    assert.equal(editPack(g,app,'make:R035'),true);
    assert.equal(stockCount(g,'nail'),8);assert.equal(stockCount(g,'iron'),0);
    assert.equal(g.professions.smithing.xp,SMITHING_XP);
    for(const id of Object.keys(before).filter(id=>id!=='smithing'))assert.deepEqual(g.professions[id],before[id]);
    assert.equal(editPack(g,app,'make:R035'),false);
    assert.equal(g.professions.smithing.xp,SMITHING_XP);
    const next=reload(g);assert.equal(next.professions.smithing.xp,SMITHING_XP);
    assert.equal(levelFor(next.professions.smithing.xp),levelFor(SMITHING_XP));
    assert.equal(stockCount(next,'nail'),8);
    addStock(next,'iron',1);assert.ok(makeFixture(next,'nail'));
    assert.equal(next.professions.smithing.xp,2*SMITHING_XP);
    assert.equal(levelFor(next.professions.smithing.xp),2);
  });
}

test('missing one iron, unknown recipe, wrong station and distance beyond three cells grant no practice',()=>{
  refused(setup(false,0));
  const unknown=setup();unknown.knownRecipes.delete('R035');refused(unknown);
  const wrong=setup();wrong.stations[0].item='furnace';refused(wrong);
  const far=setup();far.stations[0].x++;refused(far);
});

test('a full backpack refuses the entire batch before consuming chest iron or granting practice',()=>{
  const g=setup(false,0);
  g.pack.cells=Array.from({length:30},()=>({item:'wood',count:999}));
  g.chests=[{id:1,x:264-CELL,y:208,slots:[{item:'iron',count:1},...Array(39).fill(null)]}];
  refused(g);
  assert.equal(g.chests[0].slots[0].count,1);assert.equal(g.professions.smithing.xp,0);
});

test('an iron from a repeated nearby chest reference pays for one operation and one practice event',()=>{
  const g=setup(false,0);
  const chest={id:1,x:264-CELL,y:208,slots:[{item:'iron',count:1},...Array(39).fill(null)]};
  g.chests=[chest,chest,{...chest,id:2}];
  assert.ok(makeFixture(g,'nail'));assert.equal(stockCount(g,'nail'),8);
  assert.equal(g.professions.smithing.xp,SMITHING_XP);assert.equal(chest.slots[0],null);
  refused(g);
});

test('practice caps at level ten while further successful forging still delivers its full output',()=>{
  let g=setup(true,MAX_XP/SMITHING_XP+2);
  for(let i=1;i<=MAX_XP/SMITHING_XP;i++) {
    assert.ok(makeFixture(g,'nail'));assert.equal(g.professions.smithing.xp,i*SMITHING_XP);
  }
  assert.equal(levelFor(g.professions.smithing.xp),MAX_LEVEL);
  assert.equal(g.professions.smithing.carry,0);
  g=reload(g);
  const before=structuredClone(g.professions.smithing),nails=stockCount(g,'nail');
  assert.ok(makeFixture(g,'nail'));assert.deepEqual(g.professions.smithing,before);
  assert.equal(stockCount(g,'nail'),nails+8);
  assert.deepEqual(reload(g).professions.smithing,before);
  assert.deepEqual(PROFESSIONS.smithing.unlocks,[{level:5,maxBatch:5}]);
});

test('constructing or placing the anvil, smelting and working at another station do not grant smithing',()=>{
  const g=setup(false,4);g.stations=[];g.workbenches=[{x:280,y:208}];g.knownRecipes.add('R004');
  addStock(g,'stone',2);assert.ok(makeFixture(g,'anvil'));
  assert.equal(g.professions.smithing.xp,0);
  assert.ok(placeStation(g,'anvil'));assert.equal(g.professions.smithing.xp,0);
  g.stations.push({item:'furnace',x:264+3*CELL,y:208});g.knownRecipes.add('R014');
  addStock(g,'ironOre',2);addStock(g,'wood',2);
  assert.ok(makeFixture(g,'iron'));assert.equal(g.professions.smithing.xp,0);
  g.knownRecipes.add('R030');assert.ok(makeFixture(g,'plank'));assert.equal(g.professions.smithing.xp,0);
});
