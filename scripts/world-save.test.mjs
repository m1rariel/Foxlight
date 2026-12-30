import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { CELL, materialAt, mine, place } from '../game/grid.js';
import { blocked, editBlock } from '../game/terrain.js';
import { renderer } from '../game/render.js';

const valley = 'foxlight.valley.v1', world = 'foxlight.world.v2', active = 'foxlight.active';
const spec = seed => ({ seed, size: 'small', generatorVersion: 1 });
function launch(files) {
  const play = session({
    storage: { probe() {}, getItem: k => files.get(k), setItem: (k, v) => files.set(k, v) },
    sound: { enable() {}, play() {} },
  });
  let now = 1;
  function frame() { play.frame(now++); }
  function click(x, y, id) {
    frame();
    assert.equal(play.point(x, y)?.id, id);
    play.pointerDown(0, x, y, false, false);
    play.release(0);
  }
  function menu() {
    if (play.status().mode === 'create') click(440, 26, 'worlds');
    else {
      play.keyDown('Escape');
      click(256, 275, 'worlds');
    }
    assert.equal(play.status().mode, 'worlds');
  }
  return { play, click, menu, frame };
}

test('Two independent slots: old valley, explicit seed, relaunch, switch back and cancel replacement', () => {
  const old = JSON.stringify({ ...snapshot(createGame(undefined, 'cat')), clock: 602, dirt: 9 });
  const files = new Map([[valley, old]]);
  let p = launch(files);
  assert.equal(p.play.status().species, 'cat');
  p.menu();
  for (const k of ['Digit9', 'Digit6', 'Backspace', 'Digit0']) p.play.keyDown(k);
  p.click(310, 184, 'world-create');
  assert.equal(files.get(valley), old);
  assert.deepEqual(JSON.parse(files.get(world)).mapSpec, { ...spec(90), generatorVersion: 9 });
  assert.equal(files.get(active), world);
  p = launch(files);
  p.play.save();
  assert.equal(JSON.parse(files.get(world)).version, 2);
  p.menu();
  const before = files.get(world);
  p.click(310, 184, 'world-create');
  p.play.save();
  assert.equal(files.get(world), before);
  p.click(256, 254, 'world-cancel');
  assert.equal(p.play.status().mode, 'help');
  p.click(256, 275, 'worlds');
  p.click(370, 224, 'valley-resume');
  assert.equal(files.get(active), valley);
  p = launch(files);
  p.play.save();
  assert.equal(files.get(valley), old);
  p.menu();
  p.click(140, 224, 'world-resume');
  assert.equal(files.get(active), world);
  assert.equal(files.get(world), before);
});

test('Fresh seed 0 keeps the selected hero, replacement requires a second visible confirmation', () => {
  const files = new Map();
  const p = launch(files);
  p.play.keyDown('Digit3');
  p.menu();
  p.play.keyDown('Digit0');
  p.play.keyDown('Enter');
  const first = JSON.parse(files.get(world));
  assert.equal(first.species, 'wolf');
  assert.equal(first.mapSpec.seed, 0);
  assert.equal(files.has(valley), false);
  p.menu();
  p.play.keyDown('Digit7');
  p.play.keyDown('Enter');
  p.play.keyDown('Enter');
  assert.equal(JSON.parse(files.get(world)).mapSpec.seed, 0);
  p.frame();
  p.play.keyDown('Enter');
  assert.equal(JSON.parse(files.get(world)).mapSpec.seed, 7);
  p.menu();
  assert.equal(p.play.point(370,224)?.id,undefined);
  assert.equal(files.get(active),world);
  assert.equal(files.has(valley),false);
});

test('Distant edits, independent back wall, inventory and exact position survive two application sessions', () => {
  const g = createGame(undefined, 'fox', spec(321));
  const coords = [-8008, 8248].map(x => [x, g.map.ground(x)]);
  for (const [x, y] of coords) {
    Object.assign(g.h, { x, y });
    assert.ok(editBlock(g, { x, y }));
    assert.ok(editBlock(g, { x: x + CELL, y: g.map.ground(x + CELL) }));
    assert.ok(editBlock(g, { x: x + CELL, y: y - CELL, place: true, material: 'dirt' }));
    assert.ok(mine(g.grid, x, y, 'back', g.map.baseAt).ok);
    assert.ok(place(g.grid, x, y, 'dirt', 'back', g.map.baseAt).ok);
  }
  for (let i = 0; i < 80; i++) tick(g, STEP);
  const original = snapshot(g);
  assert.equal(original.dirt, 2);
  assert.equal(original.y, coords[1][1] + CELL);
  assert.ok(Object.keys(original.grid.chunks).length >= 2);
  const files = new Map([[world, JSON.stringify(original)]]);
  for (let i = 0; i < 2; i++) {
    const p = launch(files);
    p.frame();
    p.play.save();
    const saved = JSON.parse(files.get(world));
    assert.deepEqual(saved, original);
    const loaded = createGame(saved);
    for (const [x, y] of coords) {
      assert.equal(materialAt(loaded.grid, x, y, 'front', loaded.map.baseAt), null);
      assert.equal(materialAt(loaded.grid, x, y, 'back', loaded.map.baseAt), 'dirt');
      assert.equal(materialAt(loaded.grid, x + CELL, y - CELL, 'front', loaded.map.baseAt), 'dirt');
    }
  }
});

test('Optional fields may be absent and unsupported generator versions never auto-replace a slot', () => {
  const data = snapshot(createGame(undefined, 'rabbit', spec(24)));
  for (const key of ['professions','cropKeys','cropSeq','timers','slimes','dirt']) delete data[key];
  assert.ok(createGame(data).used);
  data.mapSpec.generatorVersion = 10;
  const raw = JSON.stringify(data);
  const files = new Map([[world, raw], [active, world]]);
  const p = launch(files);
  assert.equal(p.play.status().mode, 'create');
  p.play.save();
  p.menu();
  p.click(140, 224, 'world-resume');
  assert.equal(p.play.status().mode, 'worlds');
  assert.equal(files.get(world), raw);
});

test('New worlds allow safe movement and jumping on multiple seeds, with complete frames beyond the valley', () => {
  const draw = renderer();
  for (const seed of [0, 127, 999999]) {
    const g = createGame(undefined, 'fox', spec(seed));
    const { x, y, hp } = g.h;
    let high = y;
    for (let i = 0; i < 120; i++) {
      tick(g, STEP, { left: i < 40, jump: i === 1 });
      assert.equal(blocked(g, g.h.x, g.h.y), false);
      high = Math.min(high, g.h.y);
    }
    assert.ok(high < y && g.h.x < x && g.h.grounded);
    assert.equal(g.h.hp, hp);
    for (const x of [g.map.west + 12, 2840, g.map.east - 12]) {
      const loaded = createGame({ ...snapshot(g), x, y: g.map.ground(x) });
      const app = { mode: 'play' };
      const frame = draw(loaded, app, 640, 360);
      assert.ok(app.cam >= g.map.west && app.cam + frame.w <= g.map.east);
      assert.ok(frame.data.every(p => p >>> 24 === 255));
    }
  }
});

test('An unknown grid format cannot be silently replaced by autosave', () => {
  const saved = snapshot(createGame(undefined, 'cat', spec(81)));
  saved.grid.version = 99;
  const raw = JSON.stringify(saved);
  const files = new Map([[world, raw], [active, world]]);
  const p = launch(files);
  assert.equal(p.play.status().mode, 'create');
  p.play.save();
  assert.equal(files.get(world), raw);
});

test('#429 · loading mid-jump cannot grant repeated jumps without a floor',()=>{
  for(const species of ['fox','cat','wolf','raccoon','rabbit'])for(const map of [undefined,spec(42),{...spec(42),generatorVersion:9}]){
    let g=createGame(undefined,species,map);
    g.used=true;
    const ground=g.h.y;
    tick(g,STEP,{jump:true});
    for(let i=1;i<30;i++)tick(g,STEP);
    assert.ok(g.h.y<ground-16 && !g.h.grounded);
    const uninterrupted=g;
    for(let i=0;i<5;i++){
      g=createGame(JSON.parse(JSON.stringify(snapshot(g))));
      assert.ok(g.used && !g.h.grounded);
      tick(g,STEP,{jump:true});
      tick(uninterrupted,STEP);
      assert.deepEqual([g.h.y,g.h.vy],[uninterrupted.h.y,uninterrupted.h.vy],
        species+' '+(map?.generatorVersion??'valley'));
    }
    for(let i=0;i<120;i++)tick(g,STEP);
    assert.ok(g.h.grounded);
    g=createGame(snapshot(g));
    tick(g,STEP,{jump:true});
    assert.ok(g.h.vy<0);
  }
});

test('#451 · each bed retains seed kind, growth and irrigation through two loads',()=>{
  const base=snapshot(createGame());
  assert.equal(base.cropKinds,undefined);
  assert.equal(base.watered,undefined);
  const old=createGame({...base,crops:[-1,4.5,9]});
  assert.ok(old.used);
  assert.deepEqual(old.cropKinds,['crop','crop','crop']);
  assert.deepEqual(old.watered,[false,false,false]);
  for(let i=0;i<3;i++)for(const [kind,ripe] of [['crop',9],['mint',12]]){
    for(const age of [0,ripe/2,ripe])for(const wet of [false,true]){
      const crops=[-1,-1,-1],cropKinds=['crop','crop','crop'],watered=[false,false,false];
      crops[i]=age;cropKinds[i]=kind;watered[i]=wet;
      const loaded=createGame({...base,crops,cropKinds,watered});
      assert.ok(loaded.used);
      const again=createGame(JSON.parse(JSON.stringify(snapshot(loaded))));
      assert.ok(again.used);
      assert.deepEqual(again.crops,crops);
      assert.deepEqual(again.cropKinds,cropKinds);
      assert.deepEqual(again.watered,watered);
    }
  }
});
