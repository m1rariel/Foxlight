import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { session } from '../game/session.js';
import { createGrid, place, materialAt } from '../game/grid.js';
import { blocked, horizontal, vertical, walkGround, settleHero, solid } from '../game/terrain.js';

const empty = (x, y, layer) => layer === 'front' && y >= 192 ? 'stone' : null;
function arena() {
  const g = createGame();
  g.grid = createGrid();
  g.map = { ...g.map, top: 0, bottom: 512, west: -1000, east: 1000, ground: () => 192, baseAt: empty };
  g.slimes = [];
  g.h.x = 8; g.h.y = 192; g.h.vy = 0; g.h.grounded = true;
  return g;
}
const put = (g, x, y, material) => assert.ok(place(g.grid, x, y, material, 'front', g.map.baseAt).ok);
const advance = (g, input, n) => { for (let i = 0; i < n; i++) tick(g, STEP, input); };

test('house materials: walls collide, openings and ladders pass', () => {
  for (const material of ['window', 'roof', 'doorBottom', 'doorTop', 'openDoorBottom', 'openDoorTop', 'ladder']) {
    const g = arena(); put(g, 32, 160, material);
    const collides = !material.startsWith('open') && material !== 'ladder';
    assert.equal(solid(g, 40, 168), collides, material);
    assert.equal(blocked(g, 40, 192), collides, material);
    assert.equal(horizontal(g, g.h, 80) < 80, collides, material);
  }
});

test('one-way platform catches falling feet, allows upward and side passage', () => {
  const g = arena(); put(g, 0, 128, 'platform');
  assert.equal(blocked(g, 8, 144), false);
  assert.equal(vertical(g, {x:8,y:120}, 160), 128);
  assert.equal(vertical(g, {x:8,y:160}, 100), -Infinity);
  assert.equal(vertical(g, {x:8,y:128}, 150, 6, 32, true), Infinity);
  assert.equal(vertical(g, {x:8,y:132}, 150), Infinity);
  assert.equal(horizontal(g, {x:-16,y:144}, 32), 32);
});

for (const material of ['slopeRight', 'slopeLeft']) test(material + ': walk both ways across floor and crest without sticking', () => {
  const g = arena();
  const right = material === 'slopeRight';
  put(g, 32, 176, material);
  for (let x = right ? 48 : -48; right ? x < 96 : x < 32; x += 16) put(g, x, 176, 'stone');
  g.h.x = right ? 8 : 72;
  for (const dir of [right ? 1 : -1, right ? -1 : 1]) {
    for (let i = 0; i < 64; i++) {
      const target = g.h.x + dir;
      const x = walkGround(g, g.h, target);
      assert.equal(x, target, 'continuous floor must never block walking');
      g.h.x = x;
      assert.equal(blocked(g, g.h.x, g.h.y), false);
      assert.ok(Math.abs(g.h.y - (vertical(g, g.h, g.h.y + 1))) < 1e-6);
    }
  }
  assert.equal(g.h.y, 192);
});

test('walking cannot step up a square wall and dash cannot skip it', () => {
  const g = arena(); put(g, 32, 176, 'roof');
  assert.equal(walkGround(g, g.h, 100), 26);
  assert.equal(horizontal(g, g.h, 200), 26);
});

test('ladder climbs onto platform, descends through it and holds while idle', () => {
  const g = arena();
  for (let y = 128; y < 192; y += 16) put(g, 0, y, 'ladder');
  put(g, 0, 112, 'platform');
  advance(g, {up:true, jump:true}, 1);
  advance(g, {up:true}, 149);
  advance(g, {}, 80);
  assert.equal(g.h.y, 112);
  assert.equal(g.h.grounded, true);
  advance(g, {down:true}, 65);
  assert.ok(g.h.y > 140 && g.h.y < 180, String(g.h.y));
  const y = g.h.y;
  advance(g, {}, 30);
  assert.equal(g.h.y, y);
  advance(g, {down:true}, 100);
  assert.equal(g.h.y, 192);
});

test('Space leaves ladder while W outside it retains ordinary jump', () => {
  const g = arena();
  put(g, 0, 176, 'ladder');
  advance(g, {up:true}, 5);
  advance(g, {jump:true}, 1);
  assert.equal(g.h.climbing, false);
  assert.ok(g.h.vy < 0);
  const outside = arena();
  advance(outside, {up:true,jump:true}, 1);
  assert.ok(outside.h.vy < 0);
});

test('saved structure materials reload unchanged and slopes settle without overlap', () => {
  const g = createGame();
  for (const [i, material] of ['window', 'roof', 'doorBottom', 'doorTop', 'openDoorBottom', 'openDoorTop', 'ladder', 'platform', 'slopeRight', 'slopeLeft'].entries())
    assert.ok(place(g.grid, -256 + i * 16, 48, material, 'front', g.map.baseAt).ok);
  const copy = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  for (let i = 0; i < 10; i++) assert.equal(materialAt(copy.grid, -256+i*16, 48, 'front', copy.map.baseAt), materialAt(g.grid, -256+i*16, 48, 'front', g.map.baseAt));
  const a = arena(); put(a, 0, 176, 'slopeRight');
  a.h.x = 8; settleHero(a, 178);
  assert.equal(a.h.y, 178);
  assert.equal(blocked(a, a.h.x, a.h.y), false);
  assert.equal(a.h.grounded, true);
});

for (const material of ['slopeRight', 'slopeLeft']) test(material + ': actual player crosses joined ramps and returns', () => {
  const g = arena(), right = material === 'slopeRight';
  put(g, 32, 176, material);
  put(g, right ? 48 : 16, 160, material);
  put(g, right ? 48 : 16, 176, 'stone');
  for (let x = right ? 64 : -96; right ? x < 160 : x < 16; x += 16) {
    put(g, x, 160, 'stone'); put(g, x, 176, 'stone');
  }
  g.h.x = right ? 8 : 72;
  advance(g, right ? {right:true} : {left:true}, 110);
  assert.equal(g.h.y, 160);
  assert.equal(blocked(g, g.h.x, g.h.y), false);
  advance(g, right ? {left:true} : {right:true}, 140);
  assert.equal(g.h.y, 192);
  assert.equal(blocked(g, g.h.x, g.h.y), false);
});

test('S drops through a platform without a ladder and lands on solid ground',()=>{
  const g=arena();
  put(g,0,128,'platform');
  g.h.y=128;
  advance(g,{down:true},1);
  advance(g,{},100);
  assert.equal(g.h.y,192);
  assert.ok(g.h.grounded);
});


test('holding W or Up climbs and holding S descends through the normal session controls',()=>{
  const key='foxlight.valley.v1';
  for (const up of ['KeyW','ArrowUp']) {
    const g=createGame();
    Object.assign(g.h,{x:264,y:208,grounded:true});
    for(let y=160;y<208;y+=16) put(g,256,y,'ladder');
    put(g,256,144,'platform');
    const saves=new Map([[key,JSON.stringify(snapshot(g))]]);
    const play=session({storage:{probe(){},getItem:k=>saves.get(k),setItem:(k,v)=>saves.set(k,v)},
      sound:{enable(){},play(){}}});
    let now=0;
    function move(keyCode) {
      play.keyDown(keyCode);
      for(let i=0;i<24;i++) play.frame(now+=60,512,288);
      play.release(keyCode);
      for(let i=0;i<8;i++) play.frame(now+=60,512,288);
      play.save();
      return JSON.parse(saves.get(key)).y;
    }
    play.frame(now,512,288);
    assert.equal(move(up),144);
    assert.equal(move('KeyS'),208);
  }
});
