import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { addStock, quickItem } from '../game/inventory.js';

const valley = 'foxlight.valley.v1', world = 'foxlight.world.v2', active = 'foxlight.active';
function launch(files) {
  const play = session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}}});
  let now = 1;
  const frame = () => play.frame(now++);
  frame();
  function position(id) {
    for (let y=2;y<288;y+=4) for (let x=2;x<512;x+=4) {
      if (play.point(x,y)?.id === id) return [x,y];
    }
    assert.fail('Missing hit ' + id + ' in ' + play.status().mode);
  }
  function raw([x,y]) {
    play.pointerDown(0,x,y,false,false);
    play.release(0);
  }
  function click(id, repeats=1) {
    const pos = position(id);
    // Real pointer events deliberately share one rendered hit map.
    for (let i=0;i<repeats;i++) raw(pos);
    frame();
  }
  function press(key) { play.keyDown(key); play.release(key); frame(); }
  function menu() {
    if (play.status().mode === 'pack') press('Escape');
    if (play.status().mode === 'play') press('Escape');
    click('worlds');
    assert.equal(play.status().mode,'worlds');
  }
  return {play,click,press,menu,read(key){play.save();return createGame(JSON.parse(files.get(key)));}};
}
function contents(g) {
  const stacks = [...g.pack.cells, ...g.chests.flatMap(chest=>chest.slots)].filter(Boolean);
  const totals = {};
  for (const cell of stacks) totals[cell.item] = (totals[cell.item] ?? 0) + cell.count;
  const ids = stacks.filter(cell=>cell.instanceId).map(cell=>cell.instanceId).sort();
  assert.equal(new Set(ids).size, ids.length, 'Unique equipment instances must occur exactly once');
  return {totals,ids};
}

for (const version of [1,2]) test('Session rapid clicks, interrupted transfers, R001 and world round trip survive restart v'+version, () => {
  const legacy = createGame();
  const generated = createGame(undefined,'fox',{seed:147,size:'small',generatorVersion:6});
  const source = version === 1 ? legacy : generated;
  // Saved-stock fixture isolates R001 accounting; gathering itself is covered by first-craft.test.mjs.
  assert.equal(addStock(source,'wood',7),7);
  const slots = Array(40).fill(null);
  slots[0] = {item:'wood',count:1};
  source.chests = [{id:1,x:source.h.x + 16,y:source.h.y,slots}];
  const key = version === 1 ? valley : world;
  const otherKey = version === 1 ? world : valley;
  const files = new Map([[valley,JSON.stringify(snapshot(legacy))],
    [world,JSON.stringify(snapshot(generated))],[active,key]]);
  const otherBefore = files.get(otherKey);
  const expected = contents(source);
  let p = launch(files);
  p.click('pack');
  const apple = source.pack.cells.findIndex(cell=>cell?.item === 'apple');
  const empty = source.pack.cells.findIndex(cell=>cell === null);
  p.click('cell:'+apple,12);
  p.click('cell:'+empty,12);
  let saved = p.read(key);
  assert.equal(saved.pack.cells[apple],null);
  assert.equal(saved.pack.cells[empty].item,'apple');
  assert.deepEqual(contents(saved),expected);

  const sword = saved.pack.cells.findIndex(cell=>cell?.item === 'sword');
  p.click('cell:'+sword);
  p.click('wear:mainHand',12);
  p.click('cell:'+sword);
  p.click('slot9',12);
  p.click('cell:'+sword,12); // Reserve a real tool on the cursor, then interrupt it.
  assert.deepEqual(contents(p.read(key)),expected);
  p.menu();
  p.click(version === 1 ? 'world-resume' : 'valley-resume');
  assert.equal(files.get(active),otherKey);
  assert.equal(files.get(otherKey),otherBefore);
  p.menu();
  p.click(version === 1 ? 'valley-resume' : 'world-resume');
  assert.equal(files.get(active),key);
  p.click('pack');
  p.click('cell:'+apple); // Empty cell must not receive the interrupted tool.
  saved = p.read(key);
  assert.equal(saved.pack.cells[apple],null);
  assert.equal(saved.pack.cells[sword].instanceId,'starter:sword');
  assert.equal(saved.gear.mainHand,'sword');
  assert.equal(quickItem(saved,9),'sword');
  assert.deepEqual(contents(saved),expected);

  p.click('craft');
  p.click('makeWorkbench',12);
  // Enough for two crafts, but a burst on a single frame must only pay once.
  saved = p.read(key);
  const crafted = structuredClone(expected);
  crafted.totals.wood -= 4;
  crafted.totals.workbench = 1;
  assert.deepEqual(contents(saved),crafted);
  assert.equal(saved.workbenchKits,1);
  p.click('makeWorkbench',12);
  crafted.totals.workbench = 2;
  delete crafted.totals.wood;
  assert.deepEqual(contents(p.read(key)),crafted);
  p.click('makeWorkbench',12);
  assert.deepEqual(contents(p.read(key)),crafted);
  for (let restart=0;restart<2;restart++) {
    p = launch(files);
    const loaded = p.read(key);
    assert.deepEqual(contents(loaded),crafted);
    assert.equal(loaded.gear.mainHand,'sword');
    assert.equal(quickItem(loaded,9),'sword');
    assert.equal(loaded.pack.cells[loaded.pack.quick[9].slot].instanceId,'starter:sword');
  }
  assert.equal(files.get(otherKey),otherBefore);
});
