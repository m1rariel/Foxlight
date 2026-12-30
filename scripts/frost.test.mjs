import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { drawFrost } from '../game/frost.js';
import { drawTerrain } from '../game/grid-art.js';
import { createGame, snapshot } from '../game/world.js';
import { GENERATOR_VERSION, SIZES } from '../game/generator.js';

// Compare rendered pixels in world coordinates, independently of the shape or palette.
function scene(g, x, y, w = 512, h = 512) {
  const b = new Screen(w, h);
  b.offsetY = -y;
  drawFrost(b, g, x);
  return b;
}
function edge(g) {
  let x = g.map.west;
  assert.equal(g.map.biomeAt(x, 0), 'frost');
  while (x < g.map.east && g.map.biomeAt(x, 0) === 'frost') x += 16;
  assert.equal(g.map.biomeAt(x - 1, 0), 'frost');
  assert.equal(g.map.biomeAt(x, 0), 'mushroom');
  return x;
}
function assertCrop(whole, part, dx, dy, context) {
  for (let row = 0; row < part.h; row++) {
    const start = (row + dy) * whole.w + dx;
    assert.deepEqual(part.data.subarray(row * part.w, (row + 1) * part.w),
      whole.data.subarray(start, start + part.w), `${context}, row ${row}`);
  }
}
function skyline(b) {
  // Occupied-pixel contour ignores colour changes: texture noise alone cannot
  // satisfy the requirement for different mountain silhouettes.
  return Array.from({ length: b.w }, (_, x) => {
    for (let y = 0; y < b.h; y++) if (b.data[y * b.w + x]) return y;
    return b.h;
  });
}

for (const size of Object.keys(SIZES)) {
  test(`frost ${size}: world-space crops, ground heights, seam and saved reload`, () => {
    for (const seed of [0, 147, 999999]) {
      const g = createGame(undefined, 'cat', { seed, size, generatorVersion: GENERATOR_VERSION });
      const boundary = edge(g);
      // Include negative camera positions and both sides of the actual biome seam.
      for (const x of [g.map.west + 193, boundary - 401]) {
        const y = g.map.ground(x) - 384;
        const whole = scene(g, x, y, 768, 640);
        assert.ok(whole.data.some(Boolean), `${size}/${seed}/${x}: visible frost background`);
        for (const [dx, dy] of [[37, 29], [191, 113]]) {
          const part = scene(g, x + dx, y + dy, 384, 384);
          assertCrop(whole, part, dx, dy, `${size}/${seed}/${x}`);
        }
        const restored = createGame(JSON.parse(JSON.stringify(snapshot(g))));
        assert.deepEqual(scene(restored, x, y, 768, 640).data, whole.data,
          `${size}/${seed}/${x}: save/load must preserve all rendered details`);
        // Never leak frost artwork into the neighbouring mushroom forest.
        for (let column = Math.max(0, boundary - x); column < whole.w; column++) {
          for (let row = 0; row < whole.h; row++) {
            assert.equal(whole.data[row * whole.w + column], 0,
              `${size}/${seed}: frost leaks across boundary at ${x + column}`);
          }
        }
      }
    }
  });
}

test('Frost remains visible above the path and solid surface blocks cover it', () => {
  for (const generatorVersion of [3, GENERATOR_VERSION]) {
    const g = createGame(undefined, 'fox', { seed: 147, size: 'small', generatorVersion });
    const x = -4688;
    const background = scene(g, x, 0, 512, 320);
    const terrain = new Screen(512, 320);
    drawTerrain(terrain, g, x);
    let visible = 0;
    for (let u = 0; u < terrain.w; u++) {
      const floor = g.map.ground(x + u);
      for (let v = 0; v < floor - 8; v++) {
        const index = v * terrain.w + u;
        if (background.data[index] && background.data[index] === terrain.data[index]) visible++;
      }
      const under = (floor + 8) * terrain.w + u;
      assert.equal(terrain.data[under] >>> 24, 255);
      assert.notEqual(terrain.data[under], background.data[under]);
    }
    assert.ok(visible > 512 * 8, 'The terrain renderer must include the mountain layer');
  }
});

test('frost long routes contain different silhouettes rather than one repeated strip', () => {
  const seedContours = new Set();
  for (const seed of [0, 147, 999999]) {
    const g = createGame(undefined, 'cat', { seed, size: 'small', generatorVersion: GENERATOR_VERSION });
    const end = edge(g) - 512;
    const contours = new Set();
    let nonflat = 0, frames = 0;
    for (let x = g.map.west + 32; x < end; x += 512) {
      const contour = skyline(scene(g, x, -256, 512, 768));
      contours.add(JSON.stringify(contour));
      nonflat += new Set(contour).size > 1;
      frames++;
    }
    assert.ok(frames >= 4, 'test must cover a long frost route');
    assert.ok(nonflat >= 3, `${seed}: mountain outlines must be visible in several frames`);
    assert.ok(contours.size >= 3, `${seed}: route repeats the same mountain outline`);
    seedContours.add([...contours].join('|'));
  }
  assert.ok(seedContours.size > 1, 'different seeds must not produce an identical entire route');
});

test('#352 · reuse only the current map and seed, evict distant chunks',()=>{
  const g=createGame(undefined,'cat',{size:'medium',seed:77,generatorVersion:GENERATOR_VERSION});
  const west=Math.ceil(g.map.west/256)*256;
  const tile=(game,i=0)=>{
    let image;
    drawFrost({offsetY:0,w:1,h:288,blit(source){image=source;}},game,west+i*256);
    assert.ok(image);
    return image;
  };
  const first=tile(g);
  assert.equal(tile(g),first);
  for(let i=1;i<=12;i++)tile(g,i);
  const again=tile(g);
  assert.notEqual(again,first);
  assert.deepEqual(again.data,first.data);
  const other=tile({...g,map:{...g.map}});
  assert.notEqual(other,again);
  assert.deepEqual(other.data,first.data);
  const returned=tile(g);
  assert.notEqual(returned,again);
  const different=tile({...g,mapSpec:{...g.mapSpec,seed:42}});
  assert.notEqual(different,returned);
  assert.deepEqual(tile(g).data,first.data);
});
