import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { RECIPES, fixtureInfo, makeFixture } from '../game/craft.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { MAX_XP, levelFor } from '../game/professions.js';
import {session} from '../game/session.js';
import {hud} from '../game/ui.js';
import {Screen} from '../game/art.js';

const profiles = [
  {id:'R035', skill:'smithing', station:'anvil', product:'nail', output:8, inputs:[['iron',1]]},
  {id:'R124', skill:'alchemy', station:'alchemy', product:'healingPotion', output:1, inputs:[['vial',1],['berry',2]]},
  {id:'R129', skill:'cooking', station:'kitchen', product:'soup', output:1, inputs:[['crop',2]]},
];
const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function setup(profile, portions = 5, xp = 40) {
  const g = createGame(undefined, 'fox', {seed:42, size:'small', generatorVersion:7});
  Object.assign(g.h, {x:264, y:208});
  g.pack.cells.fill(null);
  g.knownRecipes.add(profile.id);
  g.stations = [{item:profile.station, x:280, y:208}];
  g.professions[profile.skill].xp = xp;
  for (const [item, count] of profile.inputs) if (portions) addStock(g, item, count * portions);
  return g;
}
function chest(profile, portions = 5) {
  const slots = Array(40).fill(null);
  profile.inputs.forEach(([item, count], i) => { slots[i] = {item, count:count * portions}; });
  return {id:1, x:248, y:208, slots};
}
function unchangedRefusal(g, product, count) {
  const before = snapshot(g);
  assert.equal(makeFixture(g, product, count), false);
  assert.deepEqual(snapshot(g), before, 'refusal pays nothing and grants no practice');
}
function unchangedOtherSkills(g, before, skill) {
  for (const id of Object.keys(before).filter(id => id !== skill))
    assert.deepEqual(g.professions[id], before[id], id);
}

for (const p of profiles) {
  test(`${p.id}: level four cannot request any batch and another mastered skill cannot unlock it`, () => {
    const g = setup(p, 5, 39);
    assert.equal(levelFor(g.professions[p.skill].xp), 4);
    for (const other of profiles) if (other.skill !== p.skill) g.professions[other.skill].xp = MAX_XP;
    for (const count of [2, 3, 4, 5]) {
      assert.equal(fixtureInfo(g, p.product, count), undefined);
      unchangedRefusal(g, p.product, count);
    }
    assert.ok(makeFixture(g, p.product), 'ordinary single portion remains available');
    assert.equal(stockCount(g, p.product), p.output);
    assert.equal(g.professions[p.skill].xp, 44);
  });

  test(`${p.id}: all counts two through five scale full cost, output and practice without mutating recipe`, () => {
    const original = structuredClone(RECIPES.find(r => r.id === p.id));
    for (const count of [2, 3, 4, 5]) {
      const g = setup(p), before = structuredClone(g.professions), state = snapshot(g);
      const info = fixtureInfo(g, p.product, count);
      assert.ok(info.ready);
      assert.equal(info.recipe.output.count, count * p.output);
      assert.deepEqual(info.costs.map(({item, count}) => [item, count]), p.inputs.map(([item, n]) => [item, n * count]));
      assert.deepEqual(snapshot(g), state, 'preview has no effects');
      assert.ok(makeFixture(g, p.product, count));
      assert.equal(stockCount(g, p.product), count * p.output);
      for (const [item, n] of p.inputs) assert.equal(stockCount(g, item), n * (5 - count));
      assert.equal(g.professions[p.skill].xp, 40 + count * 5);
      unchangedOtherSkills(g, before, p.skill);
      assert.deepEqual(RECIPES.find(r => r.id === p.id), original);
      assert.equal(fixtureInfo(g, p.product).recipe.output.count, p.output, 'default is one portion');
    }
  });

  test(`${p.id}: the level five reward survives load and is usable from the recipe UI`, () => {
    let g = reload(setup(p));
    assert.equal(levelFor(g.professions[p.skill].xp), 5);
    const before = structuredClone(g.professions), app = {};
    editPack(g, app, 'craft');
    editPack(g, app, 'recipe:' + p.id);
    editPack(g, app, 'batch:5');
    assert.deepEqual(g.professions, before, 'selection does not grant practice');
    assert.ok(editPack(g, app, 'make:' + p.id));
    assert.equal(stockCount(g, p.product), 5 * p.output);
    for (const [item] of p.inputs) assert.equal(stockCount(g, item), 0);
    assert.equal(g.professions[p.skill].xp, 65);
    unchangedOtherSkills(g, before, p.skill);
    g = reload(g);
    assert.equal(stockCount(g, p.product), 5 * p.output);
    assert.equal(g.professions[p.skill].xp, 65);
  });

  test(`${p.id}: malformed or excessive counts are refused without state changes`, () => {
    const g = setup(p);
    for (const count of [0, -1, 1.5, 6, 999, NaN, Infinity, '5', null, {}, true]) {
      assert.equal(fixtureInfo(g, p.product, count), undefined, String(count));
      unchangedRefusal(g, p.product, count);
    }
  });

  test(`${p.id}: a one-unit ingredient shortage refuses the whole batch`, () => {
    const g = setup(p, 0), box = chest(p);
    box.slots[p.inputs.length - 1].count--;
    g.chests = [box];
    const info = fixtureInfo(g, p.product, 5);
    assert.equal(info.ready, false);
    assert.equal(info.missing, 1);
    unchangedRefusal(g, p.product, 5);
    assert.equal(stockCount(g, p.product), 0);
  });

  test(`${p.id}: insufficient output space refuses even when one portion would fit`, () => {
    const g = setup(p, 0);
    g.pack.cells = Array.from({length:30}, () => ({item:'wood', count:999}));
    g.pack.cells[0] = {item:p.product, count:999 - p.output};
    g.chests = [chest(p)];
    assert.ok(fixtureInfo(g, p.product).ready);
    assert.equal(fixtureInfo(g, p.product, 5).missing, 0);
    assert.equal(fixtureInfo(g, p.product, 5).space, false);
    unchangedRefusal(g, p.product, 5);
  });

  test(`${p.id}: a batch pays once across backpack and aliased nearby chest slots`, () => {
    const g = setup(p, 1), box = chest(p, 4);
    g.chests = [box, box, {...box, id:2}];
    assert.ok(fixtureInfo(g, p.product, 5).ready);
    assert.ok(makeFixture(g, p.product, 5));
    for (const [item] of p.inputs) assert.equal(stockCount(g, item), 0);
    assert.ok(box.slots.every(slot => slot === null));
    assert.equal(stockCount(g, p.product), 5 * p.output);
    assert.equal(g.professions[p.skill].xp, 65);
    unchangedRefusal(g, p.product, 5);
  });

  test(`${p.id}: unknown recipe, wrong station, remote station or remote chest cannot authorize a batch`, () => {
    for (const change of ['unknown', 'wrong', 'farStation', 'farChest']) {
      const g = setup(p);
      if (change === 'unknown') g.knownRecipes.delete(p.id);
      if (change === 'wrong') g.stations[0].item = 'furnace';
      if (change === 'farStation') g.stations[0].x += 200;
      if (change === 'farChest') {
        g.pack.cells.fill(null);
        g.chests = [{...chest(p), x:g.h.x + 200}];
      }
      assert.equal(fixtureInfo(g, p.product, 5).ready, false, change);
      unchangedRefusal(g, p.product, 5);
    }
  });

  test(`${p.id}: practice caps during a batch and capped crafting retains the full output and cost`, () => {
    let g = setup(p, 10, MAX_XP - 5);
    for (let made = 1; made <= 2; made++) {
      assert.ok(makeFixture(g, p.product, 5));
      assert.equal(stockCount(g, p.product), made * 5 * p.output);
      assert.equal(g.professions[p.skill].xp, MAX_XP);
      assert.equal(levelFor(g.professions[p.skill].xp), 10);
      for (const [item, n] of p.inputs) assert.equal(stockCount(g, item), (10 - made * 5) * n);
      g = reload(g);
    }
  });
}

test('level five in all three professions does not enable batching or grant their practice at other stations', () => {
  for (const [id, product, station, inputs] of [
    ['R030', 'plank', 'workbench', [['wood',5]]],
    ['R033', 'vial', 'furnace', [['glass',5],['wood',5]]],
  ]) {
    const g = setup(profiles[0], 0);
    for (const p of profiles) g.professions[p.skill].xp = 40;
    g.knownRecipes.add(id);
    if (station === 'workbench') g.workbenches = [{x:280, y:208}];
    else g.stations.push({item:station, x:280, y:208});
    for (const [item, n] of inputs) addStock(g, item, n);
    assert.equal(fixtureInfo(g, product, 5), undefined);
    unchangedRefusal(g, product, 5);
    const professions = structuredClone(g.professions);
    assert.ok(makeFixture(g, product));
    assert.deepEqual(g.professions, professions);
  }
});

test('#506 · blocked page turns keep a five-portion order before and after the frame',()=>{
  for(const profile of profiles) {
    const raw=JSON.stringify(snapshot(setup(profile)));
    let app,live,now=0;
    const screen=new Screen();
    const p=session({
      storage:{probe(){},getItem:k=>k==='foxlight.world.v2'?raw:null,setItem(){}},
      sound:{enable(){},play(){}},
      draw(g,state){app=state;live=g;hud(screen,g,0,state);return screen;},
    });
    const frame=()=>p.frame(now+=40,512,288);
    function click(id){
      const h=app.hits.find(hit=>hit.id===id);
      assert.ok(h,id);
      p.pointerDown(0,h.x+2,h.y+2,false,false);
      p.release(0);
    }
    p.keyDown('KeyB');frame();
    click('craft');frame();
    assert.notEqual(p.wheel(1),null);
    assert.notEqual(p.wheel(-1),null);
    assert.equal(p.wheel(-1),null);
    frame();
    click('recipes:ready');frame();
    click('recipe:'+profile.id);frame();
    click('batch:5');
    for(let i=0;i<2;i++) {
      assert.equal(p.wheel(-1),null);
      assert.equal(p.wheel(1),null);
      assert.equal(app.batch.count,5);
      frame();
    }
    click('make:'+profile.id);
    assert.equal(stockCount(live,profile.product),5*profile.output);
    for(const [item] of profile.inputs)assert.equal(stockCount(live,item),0);
  }
});
