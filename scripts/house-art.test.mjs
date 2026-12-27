import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { CELL, createGrid, place, serialize, restore } from '../game/grid.js';
import { houseTile } from '../game/house-art.js';
import { drawTerrain } from '../game/grid-art.js';
import { createGame } from '../game/world.js';

const materials = ['window', 'roof', 'platform', 'ladder', 'slopeRight', 'slopeLeft',
  'doorBottom', 'doorTop', 'openDoorBottom', 'openDoorTop'];

test('construction tiles are distinct, opaque pixel palettes and immutable cached surfaces', () => {
  const images = new Set();
  for (const material of materials) {
    const tile = houseTile(material);
    assert.equal(tile.w, CELL);
    assert.equal(tile.h, CELL);
    assert.equal(houseTile(material), tile);
    const colors = new Set(tile.data);
    assert.ok(colors.size >= 4, material);
    assert.ok([...colors].every(c => !c || c >>> 24 === 255), material);
    images.add([...tile.data].join(','));
  }
  assert.equal(images.size, materials.length);
  for (const material of [null, undefined, 'stone', 'dirt', 'other']) assert.equal(houseTile(material), null);
});

test('slope silhouettes mirror and rise in the named direction with no filled air above', () => {
  const right = houseTile('slopeRight'), left = houseTile('slopeLeft');
  for (let x = 0; x < CELL; x++) for (let y = 0; y < CELL; y++) {
    assert.equal(!!right.data[y * CELL + x], y >= CELL - x - 1);
    assert.equal(!!left.data[y * CELL + x], y >= x);
    assert.equal(!!right.data[y * CELL + x], !!left.data[y * CELL + CELL - x - 1]);
  }
});

test('ladder, platform and open door retain transparent passage; two door halves join', () => {
  const at = (m, x, y) => houseTile(m).data[y * CELL + x];
  assert.equal(at('platform', 8, 8), 0);
  assert.ok(at('platform', 8, 0));
  assert.equal(at('ladder', 8, 7), 0);
  assert.ok(at('ladder', 8, 3));
  for (const prefix of ['', 'open']) {
    const bottom = prefix ? 'openDoorBottom' : 'doorBottom';
    const top = prefix ? 'openDoorTop' : 'doorTop';
    for (let x = 0; x < CELL; x++) assert.equal(at(top, x, 15), at(bottom, x, 0));
    for (const half of [top, bottom]) {
      assert.equal(!!at(half, 8, 7), !prefix);
      assert.ok(at(half, 1, 7));
    }
  }
});

function scene(version, front, back = null) {
  const g = createGame();
  g.grid = createGrid();
  g.map = {...g.map, west:-256, east:256, bottom:512, ground:()=>384, baseAt:()=>null};
  if (version) {
    g.map.biomeAt = () => 'valley';
    g.mapSpec = {seed:42, size:'small', generatorVersion:version};
  } else {
    delete g.map.biomeAt;
    delete g.mapSpec;
  }
  if (front) assert.ok(place(g.grid, -16, 400, front, 'front', g.map.baseAt).ok);
  if (back) assert.ok(place(g.grid, -16, 400, back, 'back', g.map.baseAt).ok);
  return g;
}
function render(g, cam = -32, offset = -384) {
  const b = new Screen(64, 64);
  b.offsetY = offset;
  drawTerrain(b, g, cam);
  return b;
}

for (const version of [0, 3, 7]) {
  test(`terrain path v${version || 1} overlays exact construction tile and retains underlying wall`, () => {
    for (const back of [null, 'stone']) for (const material of materials) {
      const g = scene(version, material, back);
      const empty = render(scene(version, null, back));
      const actual = render(g);
      const tile = houseTile(material);
      for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
        const i = (16 + y) * actual.w + 16 + x;
        assert.equal(actual.data[i], tile.data[y * CELL + x] || empty.data[i], `${material}/${back}/${x},${y}`);
      }
      const before = serialize(g.grid);
      g.grid = restore(JSON.parse(JSON.stringify(before)));
      assert.deepEqual(render(g).data, actual.data, `${material} survives reload`);
      assert.deepEqual(serialize(g.grid), before, 'rendering does not edit the grid');
    }
  });

  test(`terrain path v${version || 1} clips and translates construction with both camera axes`, () => {
    const g = scene(version, 'openDoorTop', 'stone');
    const reference = render(g);
    for (const [cam, offset] of [[-29, -387], [-8, -408], [-25, -389]]) {
      const shifted = render(g, cam, offset);
      for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
        const sx = -16 - cam + x, sy = 400 + offset + y;
        if (sx >= 0 && sy >= 0 && sx < shifted.w && sy < shifted.h)
          assert.equal(shifted.data[sy * shifted.w + sx], reference.data[(16 + y) * reference.w + 16 + x]);
      }
    }
  });
}
