import test from 'node:test';
import assert from 'node:assert/strict';
import { c, Screen } from '../game/art.js';
import { stationNames } from '../game/workshop.js';
import { drawStation, drawDrop } from '../game/station-art.js';
import { beacon, paintObjects } from '../game/props.js';
import { BEACON, ground } from '../game/valley.js';
import { beds } from '../game/world.js';
import { growthFor } from '../game/seeds.js';

const pixel = (b, x, y) => b.data[y * b.w + x];
const row = (b, y) => b.data.slice(b.w * y, b.w * (y + 1));

const wide = new Set(['workbench', 'alchemy', 'jeweler', 'enchanting']);
test('All world stations have distinct silhouettes with stable feet and animated details', () => {
  const sprites = new Set();
  for (const item of Object.keys(stationNames)) {
    const frames = new Set();
    let feet;
    for (let i = 0; i < 48; i++) {
      const b = new Screen(28, 28);
      b.offsetY = -100;
      drawStation(b, item, 14, 126, i / 12);
      const key = b.data.join();
      frames.add(key);
      if (i === 0) {
        sprites.add(key);
        feet = row(b, 25);
        assert.ok(feet.some(Boolean), item);
        assert.ok(feet.every((p,x) => !p || (x >= 6 && x < 22)), item);
      }
      assert.deepEqual(row(b, 25), feet, item);
      const size = wide.has(item) ? 24 : 16;
      assert.ok(b.data.every((p, j) => !p ||
        (j % b.w >= 14-size/2 && j % b.w < 14+size/2 && j >= b.w * (26-size) && j < b.w * 26)), item);
      if (wide.has(item)) {
        assert.equal(row(b, 14).filter(Boolean).length, 24, item);
        assert.ok(b.data.slice(0, b.w * 4).some(Boolean), item);
        assert.ok(b.data.filter(Boolean).length >= 300, item);
      }
      assert.ok(!b.data.includes(c('000000')), item);
    }
    assert.ok(frames.size > 1, item);
  }
  assert.equal(sprites.size, Object.keys(stationNames).length);
});

test('Partial world sprites match the visible strip, unknown station IDs draw nothing', () => {
  const b = new Screen(24, 24);
  for (const item of ['missing', 'constructor', '__proto__']) drawStation(b, item, 8, 16, 0);
  assert.ok(!b.data.some(Boolean));
  for (const item of Object.keys(stationNames)) {
    b.data.fill(0);
    drawStation(b, item, 12, 24, 0.3);
    for (const [x,y] of [[19,19],[20,10],[0,10],[12,0]]) {
      const clipped = new Screen(4, 5);
      clipped.offsetY = -y;
      drawStation(clipped, item, 12-x, 24, 0.3);
      for (let i = 0; i < 5; i++) assert.deepEqual(row(clipped, i), row(b, y + i).slice(x,x+4), item);
    }
  }
});

test('A rotating coin keeps a visible rim, spark and treasure remain independent of the coin', () => {
  const widths = new Set(), sparkHeights = new Set();
  for (let frame = 0; frame < 72; frame++) {
    const t = frame / 30, b = new Screen(24, 32);
    drawDrop(b, {spark:true}, 12, 22, t);
    widths.add(row(b, 22).filter(Boolean).length);
    assert.ok(pixel(b, 12, 27));
    sparkHeights.add(Math.floor(b.data.indexOf(c('fffedb')) / b.w));
    b.data.fill(0);
    drawDrop(b, {coin:false, treasure:'gift'}, 12, 22, t);
    assert.ok(!b.data.some(Boolean));
    drawDrop(b, {coin:false, spark:true}, 12, 22, t);
    assert.ok(pixel(b, 12, 22));
    assert.ok(!row(b, 12).some(Boolean));
  }
  assert.deepEqual([...widths].sort(), [3, 5, 7, 9]);
  assert.deepEqual([...sparkHeights].sort(), [11, 12, 13]);
});

test('All 16 resource combinations drive the four sockets and only a ready beacon shows its star', () => {
  const b = new Screen(160, 140);
  b.offsetY = 130 - ground(BEACON);
  for (let mask = 0; mask < 16; mask++) {
    b.data.fill(0);
    const bag = [0, 1, 2, 3].map(i => (mask >> i) & 1);
    beacon(b, {lit:false, bag, t:0}, BEACON - 80);
    for (const [i, count] of bag.entries()) {
      const center = pixel(b, 74 + 13 * (i % 2), 92 + 14 * Math.floor(i / 2));
      assert.equal(center === c('fffed5'), count === 1);
    }
    assert.equal(pixel(b, 80, 54) === c('ffeba9'), mask === 15);
    assert.equal(Boolean(pixel(b, 80, 48)), false);
  }
  b.data.fill(0);
  beacon(b, {lit:true, bag:[0, 0, 0, 0], t:0}, BEACON - 80);
  assert.ok(pixel(b, 80, 48));
  for (const x of [74, 87]) for (const y of [92, 106]) {
    assert.equal(pixel(b, x, y) & 255, 255);
  }
});

test('Mint and crop retain their growth stages, ready glints and stationary planter', () => {
  const b = new Screen(22, 30);
  b.offsetY = 25 - ground(beds[0]);
  for (const kind of ['mint', 'crop']) {
    const duration = growthFor(kind), stages = new Set();
    let planter;
    for (const age of [-1, 0, duration / 3, 2 * duration / 3, duration - 0.01, duration]) {
      b.data.fill(0);
      paintObjects(b, {nodes:[], crops:[age, -1, -1], cropKinds:[kind], t:0}, beds[0] - 11);
      stages.add(b.data.join());
      assert.equal(b.data.includes(c('fffacd')), age === duration);
      planter ??= row(b, 27);
      assert.deepEqual(row(b, 27), planter);
    }
    assert.equal(stages.size, 5);
  }
});
