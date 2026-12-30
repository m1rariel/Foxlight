import { createHash } from 'node:crypto';
import { Screen } from '../game/art.js';
import { createGame } from '../game/world.js';
import { drawTerrain } from '../game/grid-art.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../game/generator.js';
import { CELL } from '../game/grid.js';

const spec = (seed, size = 'small') => ({ seed, size, generatorVersion: 6 });
const neighbors = [[1,0],[-1,0],[0,1],[0,-1]];

test('Mine layouts repeat for a seed, differ between seeds and stay below the cave line', () => {
  for (const size of ['small', 'medium', 'large']) {
    const a = generateMap(spec(4242, size)), b = generateMap(spec(9191, size));
    const copy = generateMap(spec(4242, size));
    assert.ok(a.tunnels, 'v6 exposes the mine layout');
    assert.equal(generateMap({ ...spec(4242, size), generatorVersion: 4 }).tunnels, undefined);
    let different = 0, air = 0;
    const west = a.west / CELL, wide = (a.east - a.west) / CELL, deep = a.bottom / CELL;
    for (let x = west; x < west + wide; x += 3) for (let y = 26; y < deep - 2; y += 2) {
      const value = a.tunnels(x, y);
      assert.equal(value, copy.tunnels(x, y));
      if (value) air++;
      if (value !== b.tunnels(x, y)) different++;
    }
    assert.ok(air > 0 && different > air * 0.2);
    // Shaft entrances must not sit right under the surface: the first rows stay solid.
    for (let x = west; x < west + wide; x += 7) for (let y = 26; y < 30; y++)
      assert.equal(a.tunnels(x, y), 0);
  }
});

test('Every chamber belongs to one connected network; blind branches exist but stay a minority', () => {
  for (const seed of [0, 1, 147, 876, 999999]) {
    const map = generateMap(spec(seed));
    const west = map.west / CELL, wide = (map.east - map.west) / CELL, deep = map.bottom / CELL;
    const { chambers, deadEnds } = map.tunnels;
    assert.equal(map.tunnels.crossroads, 0);
    assert.ok(deadEnds > 0 && deadEnds < chambers / 2);
    const air = new Set();
    for (let x = west; x < west + wide; x++) for (let y = 26; y < deep - 2; y++)
      if (map.tunnels(x, y)) air.add((x - west) + y * wide);
    let largest = 0, components = 0;
    for (const first of air) {
      components++;
      const queue = [first];
      air.delete(first);
      for (const i of queue) for (const [dx, dy] of neighbors) {
        const col = i % wide + dx, j = i + dx + dy * wide;
        if (col >= 0 && col < wide && air.delete(j)) queue.push(j);
      }
      largest = Math.max(largest, queue.length);
    }
    assert.ok(largest > 500, 'The network must span the map, not scatter isolated pockets');
    assert.equal(components, 1, 'All chambers and drifts connect, including buried ones');
  }
});

test('Timber props appear only under a solid ceiling and never block the walking line', () => {
  let beams = 0, posts = 0;
  for (const seed of [0, 1, 42, 147, 876, 999999]) {
    const map = generateMap(spec(seed));
    const west = map.west / CELL, wide = (map.east - map.west) / CELL, deep = map.bottom / CELL;
    for (let x = west; x < west + wide; x++) for (let y = 30; y < deep - 2; y++) {
      const value = map.tunnels(x, y);
      if (value < 2) continue;
      beams++;
      if (value === 3) posts++;
      assert.equal(map.tunnels(x, y - 1), 0, 'A beam needs rock right above it');
      assert.ok([1,2,3,4].every(i => map.tunnels(x, y + i)), 'The drift keeps a walkable floor below');
    }
  }
  assert.ok(beams > 0 && posts > 0, 'Some seeds must produce timbered galleries');
});

test('Scrolling past timber and crystal lights preserves the overlapping terrain pixels', () => {
  const g = createGame(undefined, 'fox', spec(147));
  for (const [x,y] of [[-1528,6400],[-8648,1504],[-8536,784]]) {
    const wide = new Screen(512,288), inset = new Screen(320,160);
    wide.offsetY = 144-y;
    inset.offsetY = wide.offsetY-85;
    drawTerrain(wide,g,x-256);
    drawTerrain(inset,g,x-256+93);
    for (let row=0; row<inset.h; row++) {
      const i = (row+85)*wide.w+93;
      assert.deepEqual(inset.data.subarray(row*inset.w,(row+1)*inset.w),wide.data.subarray(i,i+inset.w));
    }
  }
});

// Fingerprints from before the spatial index (v6) and stroke reuse (v5). A changed
// cell can strand an existing character or invalidate previous mining edits.
test('#265 #358 · old and irregular shafts keep the exact saved terrain across all world sizes',()=>{
  for(const [size,seed,hash,generatorVersion=6] of [
    ['small',0,'5c2a77bb67b357cb47fd3e70b982afbfce4f85e5955b15d68423dbf9c377e399'],
    ['medium',42,'a216299f80602005b2762bb65be1b9184fcce1b3435bc01dd3c91f17c8184889'],
    ['large',999999,'5c82512362966d52bb03e89ebe937da98dbbf3209efe21049189b9203c0362c6'],
    ['small',0,'db31a3c8992f055c1f8a46cf47c4c8fcefc2de4efbf04fb3f4ddf06ae3d862c5',5],
    ['medium',42,'22c37589bd0f04f5d1b92ad02a980535dbc655ae94f17569c2eb047e9c77e25d',5],
    ['large',999999,'136ea3b81549b3136ed20c35f6404d6f65dd0f0c96c012490a433febe3213a6b',5],
  ]){
    const map=generateMap({seed,size,generatorVersion});
    const west=map.west/CELL, width=(map.east-map.west)/CELL, height=map.bottom/CELL;
    const cells=new Uint8Array(width*height);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)cells[y*width+x]=map.tunnels(west+x,y);
    assert.equal(createHash('sha256').update(cells).digest('hex'),hash,size);
  }
});
