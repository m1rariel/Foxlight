import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { generateMap, SIZES, GENERATOR_VERSION } from '../game/generator.js';
import { renderer } from '../game/render.js';
import { CELL, materialAt } from '../game/grid.js';
import { editBlock } from '../game/terrain.js';

const slot = 'foxlight.world.v2';
function launch(files) {
  const play = session({
    storage: { probe() {}, getItem: key => files.get(key), setItem: (key, value) => files.set(key, value) },
    sound: { enable() {}, play() {} },
  });
  let now = 1;
  const frame = () => play.frame(now++);
  function click(x, y, id) {
    frame();
    assert.equal(play.point(x, y)?.id, id);
    play.pointerDown('mouse', x, y, false, false);
    play.release('mouse');
  }
  function menu() {
    if (play.status().mode === 'create') click(440, 26, 'worlds');
    else { play.keyDown('Escape'); click(256, 275, 'worlds'); }
  }
  return { play, frame, click, menu };
}

for (const [index, [size, dimensions]] of Object.entries(SIZES).entries()) {
  test(`${size}: menu selection, relaunch, regeneration, replacement and cancellation preserve parameters`, () => {
    const files = new Map();
    let p = launch(files);
    p.menu();
    p.click(100 + index * 152, 49, 'size-' + size);
    for (const digit of '123456') p.play.keyDown('Digit' + digit);
    p.click(310, 184, 'world-create');
    const first = JSON.parse(files.get(slot));
    assert.deepEqual(first.mapSpec, { seed: 123456, size, generatorVersion: GENERATOR_VERSION });
    const g = createGame(first);
    assert.equal((g.map.east - g.map.west) / CELL, dimensions[0]);
    assert.equal((g.map.bottom - g.map.top) / CELL, dimensions[1]);
    const x = g.map.west + 20 * CELL, y = g.map.ground(x);
    Object.assign(g.h, { x, y });
    assert.ok(editBlock(g, { x, y }));
    files.set(slot, JSON.stringify(snapshot(g)));
    p = launch(files);
    p.play.save();
    const restored = createGame(JSON.parse(files.get(slot)));
    assert.deepEqual(restored.mapSpec, first.mapSpec);
    assert.equal(materialAt(restored.grid, x, y, 'front', restored.map.baseAt), null);
    p.menu();
    const before = files.get(slot);
    p.click(310, 184, 'world-create');
    assert.equal(files.get(slot), before);
    p.click(256, 254, 'world-cancel');
    assert.equal(files.get(slot), before);
    p.click(256, 275, 'worlds');
    p.click(310, 184, 'world-create');
    p.click(310, 184, 'world-create');
    const regenerated = JSON.parse(files.get(slot));
    assert.deepEqual(regenerated.mapSpec, first.mapSpec);
    assert.deepEqual(regenerated.grid, first.grid);
    const map = generateMap(regenerated.mapSpec);
    assert.equal(map.baseAt(x, y, 'front'), g.map.baseAt(x, y, 'front'));
    // The existing pause → character confirmation path retains the generator version.
    p.play.keyDown('Escape');
    p.click(352, 229, 'new');
    p.play.keyDown('Enter');
    assert.deepEqual(JSON.parse(files.get(slot)).mapSpec, first.mapSpec);
  });
}

test('changing size invalidates a pending replacement confirmation', () => {
  const initial = snapshot(createGame(undefined, 'fox', { seed: 10, size: 'small', generatorVersion: GENERATOR_VERSION }));
  const files = new Map([[slot, JSON.stringify(initial)]]);
  const p = launch(files);
  p.menu();
  p.click(310, 184, 'world-create');
  p.click(253, 49, 'size-medium');
  p.click(310, 184, 'world-create');
  assert.equal(JSON.parse(files.get(slot)).mapSpec.size, 'small');
  p.click(310, 184, 'world-create');
  assert.equal(JSON.parse(files.get(slot)).mapSpec.size, 'medium');
});

test('restarting a v1 world retains its generator version', () => {
  const parameters = { seed: 987, size: 'small', generatorVersion: 1 };
  const files = new Map([[slot, JSON.stringify(snapshot(createGame(undefined, 'fox', parameters)))]]);
  const p = launch(files);
  p.play.keyDown('Escape');
  p.click(352, 229, 'new');
  p.play.keyDown('Enter');
  assert.deepEqual(JSON.parse(files.get(slot)).mapSpec, parameters);
});

test('ore count appears separately in pickaxe HUD without a placement button', () => {
  const g = createGame();
  g.h.tool = 1;
  const draw = renderer(), app = { mode: 'play' };
  g.ore = 0;
  const first = draw(g, app).data.slice();
  g.ore = 7;
  const second = draw(g, app);
  assert.equal(app.hits.filter(hit => hit.id.startsWith('block-')).length, 2);
  assert.ok(app.hits.every(hit => hit.id !== 'block-ore'));
  let changed = 0;
  for (let y = 106; y < 118; y++) for (let x = 151; x < 215; x++)
    changed += first[y * second.w + x] !== second.data[y * second.w + x];
  assert.ok(changed > 0);
});


test('world menu restores saved size and seed when the active slot is the valley', () => {
  const parameters = { seed: 777, size: 'large', generatorVersion: GENERATOR_VERSION };
  const files = new Map([
    [slot, JSON.stringify(snapshot(createGame(undefined, 'fox', parameters)))],
    ['foxlight.valley.v1', JSON.stringify(snapshot(createGame(undefined, 'cat')))],
    ['foxlight.active', 'foxlight.valley.v1'],
  ]);
  const p = launch(files);
  assert.equal(p.play.status().species, 'cat');
  p.menu();
  p.click(310, 184, 'world-create');
  p.click(310, 184, 'world-create');
  assert.deepEqual(JSON.parse(files.get(slot)).mapSpec, parameters);
  assert.equal(JSON.parse(files.get(slot)).species, 'cat');
});
