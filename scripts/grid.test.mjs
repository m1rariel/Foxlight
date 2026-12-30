import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CELL,
  chunkOf,
  createGrid,
  materialAt,
  mine,
  place,
  restore,
  serialize,
} from '../game/grid.js';

// A tiny stand-in for the seeded world. Coordinates are game pixels.
// Front: dirt from row 10, stone from row 12, air above.
// Back: a decorative wall behind rows 8..12 in columns 0..4.
function baseAt(x, y, layer) {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  if (layer === 'back') return cy >= 8 && cy <= 12 && cx >= 0 && cx <= 4 ? 'wall' : null;
  if (layer !== 'front') return null;
  if (cy >= 12) return 'stone';
  if (cy >= 10) return 'dirt';
  return null;
}

const at = (cx, cy) => [cx * CELL, cy * CELL];

test('Mining opens exactly its own cell and yields the material once', () => {
  const grid = createGrid();
  const [x, y] = at(1, 10);
  assert.equal(materialAt(grid, x, y, 'front', baseAt), 'dirt');

  const first = mine(grid, x, y, 'front', baseAt);
  assert.deepEqual(first, { ok: true, material: 'dirt' });
  assert.equal(materialAt(grid, x, y, 'front', baseAt), null);

  // Neighbours are untouched.
  assert.equal(materialAt(grid, x + CELL, y, 'front', baseAt), 'dirt');
  assert.equal(materialAt(grid, x, y + CELL, 'front', baseAt), 'dirt');

  const again = mine(grid, x, y, 'front', baseAt);
  assert.deepEqual(again, { ok: false, material: null });
});

test('Mining air yields nothing and does not create a delta', () => {
  const grid = createGrid();
  const [x, y] = at(1, 5);
  const result = mine(grid, x, y, 'front', baseAt);
  assert.deepEqual(result, { ok: false, material: null });
  assert.deepEqual(serialize(grid), { version: 1, chunks: {} });
});

test('Placing a solid block spends one material, occupied cells refuse', () => {
  const grid = createGrid();
  let stock = 2;
  const [x, y] = at(0, 5);

  const first = place(grid, x, y, 'wood', 'front', baseAt);
  assert.deepEqual(first, { ok: true, consumed: 1 });
  stock -= first.consumed;
  assert.equal(stock, 1);
  assert.equal(materialAt(grid, x, y, 'front', baseAt), 'wood');

  const second = place(grid, x, y, 'wood', 'front', baseAt);
  assert.deepEqual(second, { ok: false, consumed: 0 });
  stock -= second.consumed;
  assert.equal(stock, 1, 'refused placement spends nothing');

  const onBase = place(grid, ...at(0, 10), 'wood', 'front', baseAt);
  assert.deepEqual(onBase, { ok: false, consumed: 0 });
});

test('A mined base cell can be filled again', () => {
  const grid = createGrid();
  const [x, y] = at(2, 10);
  assert.equal(mine(grid, x, y, 'front', baseAt).material, 'dirt');
  const refill = place(grid, x, y, 'stone', 'front', baseAt);
  assert.deepEqual(refill, { ok: true, consumed: 1 });
  assert.equal(materialAt(grid, x, y, 'front', baseAt), 'stone');
});

test('Back walls survive mining the front block and layers stay independent', () => {
  const grid = createGrid();
  const [x, y] = at(1, 10);
  assert.equal(materialAt(grid, x, y, 'back', baseAt), 'wall');

  assert.equal(mine(grid, x, y, 'front', baseAt).material, 'dirt');
  assert.equal(materialAt(grid, x, y, 'front', baseAt), null);
  assert.equal(materialAt(grid, x, y, 'back', baseAt), 'wall', 'back wall remains');

  // The back layer can be mined separately and does not touch the front layer.
  const [ax, ay] = at(1, 5);
  const backPlace = place(grid, ax, ay, 'planks', 'back', baseAt);
  assert.deepEqual(backPlace, { ok: true, consumed: 1 });
  assert.equal(materialAt(grid, ax, ay, 'back', baseAt), 'planks');
  assert.equal(materialAt(grid, ax, ay, 'front', baseAt), null, 'front air untouched');
  assert.equal(mine(grid, ax, ay, 'front', baseAt).ok, false, 'no front block to mine');
  assert.equal(materialAt(grid, ax, ay, 'back', baseAt), 'planks');
});

test('Serialize round-trips the delta through JSON and restores behaviour', () => {
  const grid = createGrid();
  mine(grid, ...at(0, 10), 'front', baseAt); // explicit null over base dirt
  place(grid, ...at(0, 5), 'wood', 'front', baseAt);
  place(grid, ...at(0, 7), 'planks', 'back', baseAt);

  const data = JSON.parse(JSON.stringify(serialize(grid)));
  const restored = restore(data);

  assert.equal(materialAt(restored, ...at(0, 10), 'front', baseAt), null);
  assert.equal(materialAt(restored, ...at(0, 5), 'front', baseAt), 'wood');
  assert.equal(materialAt(restored, ...at(0, 7), 'back', baseAt), 'planks');
  assert.equal(materialAt(restored, ...at(0, 10), 'back', baseAt), 'wall');

  const mineAgain = mine(restored, ...at(0, 5), 'front', baseAt);
  assert.deepEqual(mineAgain, { ok: true, material: 'wood' });
});

test('Broken save data restores a safe empty grid', () => {
  for (const bad of [
    null,
    undefined,
    'broken',
    42,
    { version: 99, chunks: {} },
    { version: 1, chunks: 'nope' },
    { version: 1, chunks: { 'oops': {} } },
    { version: 1, chunks: { '0': { 'bad,key,extra': { front: 'dirt' } } } },
    { version: 1, chunks: { '0': { '0,0': { front: 123, back: { nope: true } } } } },
  ]) {
    const grid = restore(bad);
    assert.equal(materialAt(grid, 0, 0, 'front', baseAt), null, 'falls back to base air');
    assert.deepEqual(serialize(grid), { version: 1, chunks: {} });
  }
});

test('Chunks group cells by their pixel column', () => {
  assert.equal(chunkOf(0), chunkOf(CELL - 1));
  assert.notEqual(chunkOf(0), chunkOf(CELL * 32));
  const grid = createGrid();
  place(grid, 0, 0, 'wood', 'front', baseAt);
  place(grid, CELL * 32, 0, 'wood', 'front', baseAt);
  assert.equal(Object.keys(serialize(grid).chunks).length, 2);
});

test('mine-place-mine never restores the mined base block in either layer', () => {
  for (const layer of ['front', 'back']) {
    let grid = createGrid();
    const [x, y] = at(1, 10);
    const other = layer === 'front' ? 'back' : 'front';
    const untouched = materialAt(grid, x, y, other, baseAt);
    assert.equal(mine(grid, x, y, layer, baseAt).ok, true);
    for (let cycle = 0; cycle < 3; cycle++) {
      assert.equal(place(grid, x, y, 'wood', layer, baseAt).ok, true);
      grid = restore(JSON.parse(JSON.stringify(serialize(grid))));
      assert.deepEqual(mine(grid, x, y, layer, baseAt), { ok: true, material: 'wood' });
      assert.equal(materialAt(grid, x, y, layer, baseAt), null);
      assert.deepEqual(mine(grid, x, y, layer, baseAt), { ok: false, material: null });
      grid = restore(JSON.parse(JSON.stringify(serialize(grid))));
      assert.equal(materialAt(grid, x, y, layer, baseAt), null);
      assert.equal(materialAt(grid, x, y, other, baseAt), untouched);
    }
  }
});

test('invalid coordinates fail without calling base or creating deltas', () => {
  const grid = createGrid();
  const forbiddenBase = () => assert.fail('invalid coordinates must not reach baseAt');
  for (const invalid of [NaN, Infinity, -Infinity, '0', null, undefined, {}, 1e20, 1n, Symbol(), -1e7 * CELL - .01, (1e7 + 1) * CELL]) {
    for (const [x, y] of [[invalid, 0], [0, invalid]]) {
      assert.equal(materialAt(grid, x, y, 'front', forbiddenBase), null);
      assert.deepEqual(mine(grid, x, y, 'front', forbiddenBase), { ok: false, material: null });
      assert.deepEqual(place(grid, x, y, 'wood', 'front', forbiddenBase), { ok: false, consumed: 0 });
    }
  }
  assert.deepEqual(serialize(grid), { version: 1, chunks: {} });
});

test('the first and last supported cells keep their full pixel interval on both layers', () => {
  const edge = 1e7 * CELL;
  let grid = createGrid();
  for (const layer of ['front', 'back']) {
    for (const x of [-edge, edge + CELL - .01]) {
      for (const y of [-edge, edge + CELL - .01]) {
        assert.equal(place(grid, x, y, 'wood', layer).ok, true);
        grid = restore(serialize(grid));
        assert.equal(materialAt(grid, Math.sign(x) * edge, Math.sign(y) * edge, layer), 'wood');
        assert.deepEqual(mine(grid, x, y, layer), { ok: true, material: 'wood' });
      }
    }
  }
});

test('negative fractional pixel coordinates map to the containing cell', () => {
  const grid = createGrid();
  assert.equal(place(grid, -0.5, -0.5, 'wood', 'front', baseAt).ok, true);
  assert.equal(materialAt(grid, -CELL, -CELL, 'front', baseAt), 'wood');
  assert.equal(materialAt(grid, 0, 0, 'front', baseAt), null);
  const restored = restore(JSON.parse(JSON.stringify(serialize(grid))));
  assert.deepEqual(mine(restored, -1, -1, 'front', baseAt), { ok: true, material: 'wood' });
  assert.deepEqual(serialize(restored), { version: 1, chunks: {} });
});

test('restore discards cell keys stored in the wrong chunk or noncanonical form', () => {
  const grid = restore({ version: 1, chunks: { '0': {
    '32,0': { front: 'wood' }, '01,0': { front: 'wood' }, ',0': { front: 'wood' },
  } } });
  assert.deepEqual(serialize(grid), { version: 1, chunks: {} });
});

test('Adjacent chunks at the x=-1/0 boundary keep layers independent through mine, place and JSON', () => {
  const grid = createGrid();
  const left = [-CELL, 10 * CELL];   // cell cx=-1, chunk -1
  const right = [0, 10 * CELL];      // cell cx=0, chunk 0

  assert.equal(chunkOf(left[0]), -1);
  assert.equal(chunkOf(right[0]), 0);

  function edgeBaseAt(x, y, layer) {
    const cx = Math.floor(x / CELL);
    if (cx === -1) return layer === 'front' ? 'front-left' : 'back-left';
    if (cx === 0) return layer === 'front' ? 'front-right' : 'back-right';
    return null;
  }

  // Both layers are present and independent on each side of the boundary.
  assert.equal(materialAt(grid, ...left, 'front', edgeBaseAt), 'front-left');
  assert.equal(materialAt(grid, ...left, 'back', edgeBaseAt), 'back-left');
  assert.equal(materialAt(grid, ...right, 'front', edgeBaseAt), 'front-right');
  assert.equal(materialAt(grid, ...right, 'back', edgeBaseAt), 'back-right');

  // Left cell: mine front, round-trip, place wood, round-trip, mine again.
  assert.deepEqual(mine(grid, ...left, 'front', edgeBaseAt), { ok: true, material: 'front-left' });
  assert.deepEqual(mine(grid, ...left, 'front', edgeBaseAt), { ok: false, material: null }); // no duplicate
  let data = JSON.parse(JSON.stringify(serialize(grid)));
  let cur = restore(data);

  assert.deepEqual(place(cur, ...left, 'wood', 'front', edgeBaseAt), { ok: true, consumed: 1 });
  assert.deepEqual(place(cur, ...left, 'wood', 'front', edgeBaseAt), { ok: false, consumed: 0 });
  data = JSON.parse(JSON.stringify(serialize(cur)));
  cur = restore(data);

  assert.deepEqual(mine(cur, ...left, 'front', edgeBaseAt), { ok: true, material: 'wood' });
  assert.deepEqual(mine(cur, ...left, 'front', edgeBaseAt), { ok: false, material: null }); // no duplicate

  assert.deepEqual(mine(cur, ...left, 'back', edgeBaseAt), { ok: true, material: 'back-left' });
  assert.deepEqual(mine(cur, ...left, 'back', edgeBaseAt), { ok: false, material: null }); // no duplicate

  // Right cell: same pattern, completing both layers so both chunks carry null markers.
  assert.deepEqual(mine(cur, ...right, 'front', edgeBaseAt), { ok: true, material: 'front-right' });
  assert.deepEqual(mine(cur, ...right, 'front', edgeBaseAt), { ok: false, material: null });

  assert.deepEqual(place(cur, ...right, 'stone', 'front', edgeBaseAt), { ok: true, consumed: 1 });
  data = JSON.parse(JSON.stringify(serialize(cur)));
  cur = restore(data);

  assert.deepEqual(mine(cur, ...right, 'front', edgeBaseAt), { ok: true, material: 'stone' });
  assert.deepEqual(mine(cur, ...right, 'front', edgeBaseAt), { ok: false, material: null });

  assert.deepEqual(mine(cur, ...right, 'back', edgeBaseAt), { ok: true, material: 'back-right' });
  assert.deepEqual(mine(cur, ...right, 'back', edgeBaseAt), { ok: false, material: null });

  // Final state: exactly two chunks; mined cells stay empty and layers remain independent.
  const final = serialize(cur);
  assert.equal(Object.keys(final.chunks).length, 2);
  assert.equal(materialAt(cur, ...left, 'front', edgeBaseAt), null);
  assert.equal(materialAt(cur, ...left, 'back', edgeBaseAt), null);
  assert.equal(materialAt(cur, ...right, 'front', edgeBaseAt), null);
  assert.equal(materialAt(cur, ...right, 'back', edgeBaseAt), null);

  const leftCell = final.chunks['-1']['-1,10'];
  const rightCell = final.chunks['0']['0,10'];
  assert.deepEqual(leftCell, { front: null, back: null });
  assert.deepEqual(rightCell, { front: null, back: null });
});

test('#318 · each material lookup reads its chunk once on either side of zero',()=>{
  const grid=createGrid();
  for(const cx of [-33,-32,-1,0,31,32]){
    assert.ok(place(grid,cx*CELL,0,'wood','front',baseAt).ok);
    assert.ok(place(grid,cx*CELL,0,'brick','back',baseAt).ok);
  }
  const loaded=restore(JSON.parse(JSON.stringify(serialize(grid))));
  const reads=[];
  loaded.chunks=new Proxy(loaded.chunks,{get(chunks,k){reads.push(k);return chunks[k];}});
  for(const cx of [-65,-33,-32,-1,0,31,32,64])for(const layer of ['front','back']){
    reads.length=0;
    const value=materialAt(loaded,cx*CELL+.25,.5,layer,baseAt);
    assert.equal(value,cx===-65||cx===64?null:layer==='front'?'wood':'brick');
    assert.deepEqual(reads,[String(chunkOf(cx*CELL))]);
  }
});

test('#478 · placement reads the cell once and preserves the opposite layer',()=>{
  for(const cx of [-33,-32,-1,0,31,32])for(const layer of ['front','back']){
    const grid=createGrid(), x=cx*CELL, index=chunkOf(x);
    const opposite=layer==='front'?'back':'front';
    assert.ok(place(grid,x,0,'brick',opposite,baseAt).ok);
    let reads=0;
    grid.chunks[index]=new Proxy(grid.chunks[index],{get(chunk,key){
      if(key===cx+',0')reads++;
      return chunk[key];
    }});
    assert.ok(place(grid,x,0,'wood',layer,baseAt).ok);
    assert.equal(reads,1);
    const loaded=restore(serialize(grid));
    assert.equal(materialAt(loaded,x,0,layer,baseAt),'wood');
    assert.equal(materialAt(loaded,x,0,opposite,baseAt),'brick');
  }
});

test('#487 · dismantling a chunk counts cells only when it may be empty',()=>{
  for(const x of [-CELL,0]) {
    const grid=createGrid(), index=chunkOf(x);
    for(let i=0;i<64;i++)assert.ok(place(grid,x,i*CELL,'wood','front').ok);
    let scans=0;
    grid.chunks[index]=new Proxy(grid.chunks[index],{ownKeys(chunk){
      scans++;
      return Reflect.ownKeys(chunk);
    }});
    for(let i=0;i<32;i++)assert.ok(mine(grid,x,i*CELL,'front').ok);
    assert.equal(scans,1);
    // Refill a removed cell and keep the second layer of another.
    assert.ok(place(grid,x,0,'brick','front').ok);
    assert.ok(place(grid,x,40*CELL,'wood','back').ok);
    for(let i=32;i<64;i++)assert.ok(mine(grid,x,i*CELL,'front').ok);
    assert.equal(scans,1);
    assert.ok(mine(grid,x,40*CELL,'back').ok);
    assert.equal(scans,2);
    assert.equal(materialAt(grid,x,0,'front'),'brick');
    const loaded=restore(serialize(grid));
    for(const g of [grid,loaded]){
      assert.ok(mine(g,x,0,'front').ok);
      assert.equal(Object.hasOwn(g.chunks,index),false);
    }
  }
});
