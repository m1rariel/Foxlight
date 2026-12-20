import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap, SIZES } from '../game/generator.js';
import { CELL } from '../game/grid.js';
import { createGame, snapshot } from '../game/world.js';
import { act, at, reload } from './route-actions.mjs';

const spec = (seed, size = 'small', generatorVersion = 5) => ({seed,size,generatorVersion});
const sample = (map,x,y) => map.baseAt(x*CELL,y*CELL,'front');
const neighbors = [[0,1],[0,-1],[-1,0],[1,0]];

test('Geology varies across seeds and repeats across reloads, including negative columns', () => {
  for (const generatorVersion of [4,5,6]) for (const size of Object.keys(SIZES)) {
    const a = generateMap(spec(12345,size,generatorVersion)), b = generateMap(spec(67890,size,generatorVersion));
    const copy = generateMap(spec(12345,size,generatorVersion));
    let different = 0;
    for (let x = -137; x < 23; x++) for (let y = 26; y < 146; y++) {
      const value = sample(a,x,y);
      assert.equal(value,sample(copy,x,y));
      assert.equal(a.baseAt(x*CELL,y*CELL,'back'),'stone');
      if (value !== sample(b,x,y)) different++;
      if (value === 'rareOre') assert.equal(a.biomeAt(x*CELL,y*CELL),'depths');
    }
    assert.ok(different > 160*120*0.15);
    assert.equal(sample(a,0,25),'stone');
    assert.equal(sample(a,0,a.bottom/CELL-1),'stone');
    assert.equal(sample(a,0,a.bottom/CELL),null);
  }
});

test('Chambers have connected headroom and varied spacing, with veins instead of isolated dots', () => {
  for (const generatorVersion of [4,5,6]) for (const seed of [0,1,147,999999]) {
    const map = generateMap(spec(seed,'small',generatorVersion)), get = (x,y) => sample(map,x,y);
    const air = new Set(), ores = {ore:0, rareOre:0}, grouped = {ore:0, rareOre:0};
    const W = 160, H = 120;
    const offsets = [[48,0],[0,28],[10,0],[0,10]];
    const repeats = offsets.map(() => 0);
    for (let i=0; i<W*H; i++) {
      const x = i%W-80, y = 105+Math.floor(i/W), v = get(x,y);
      if (!v && !get(x,y-1)) air.add(i);
      if (v === 'ore' || v === 'rareOre') {
        ores[v]++;
        if (neighbors.some(([dx,dy])=>get(x+dx,y+dy)===v)) grouped[v]++;
      }
      offsets.forEach(([dx,dy],j)=>{if (v===get(x+dx,y+dy)) repeats[j]++});
    }
    assert.ok(air.size > W*H*0.12 && air.size < W*H*0.65);
    assert.ok(repeats.every(n=>n < W*H*0.9));
    assert.ok(ores.rareOre > 0 && ores.rareOre < ores.ore);
    for (const id of Object.keys(ores)) assert.ok(grouped[id] > ores[id]*0.7);
    // Inspect every component instead of assuming one fixed point is empty.
    let largest = 0;
    for (const first of air) {
      const queue = [first];
      air.delete(first);
      for (const i of queue) for (const [dx,dy] of neighbors) {
        const col = i%W + dx, j = i + dx + dy*W;
        if (col>=0 && col<W && air.delete(j)) queue.push(j);
      }
      largest = Math.max(largest,queue.length);
    }
    assert.ok(largest >= 200, 'A chamber must fit a traversable two-cell body');
  }
});

test('A natural deposit yields its own resource once, not the surrounding rock', () => {
  const deposits = [
    [4,472,1280,'ore'],[4,-5752,800,'ore'],[4,4952,1584,'rareOre'],
    [5,5720,976,'ore'],[5,-7544,688,'ore'],[5,8008,6224,'rareOre'],
    [6,-8648,1504,'ore'],[6,-8536,784,'ore'],[6,-5432,4416,'rareOre'],
  ];
  for (const [generatorVersion,x,y,id] of deposits) {
    const world = createGame(undefined,'fox',spec(generatorVersion===6?147:876,'small',generatorVersion));
    const g = createGame({...snapshot(world),x,y});
    assert.ok(g.h.grounded);
    assert.deepEqual([g.h.x,g.h.y],[x,y]);
    assert.equal(at(g,x,y),id);
    const bag = g.bag.slice();
    act(g,x,y);
    const next = reload(g);
    assert.equal(next[id],1);
    assert.equal(next.professions.mining.xp,5);
    assert.deepEqual(next.bag,bag);
    assert.equal(at(next,x,y),null);
    assert.equal(next.map.baseAt(x,y,'front'),id);
    assert.equal(next.map.baseAt(x,y,'back'),'stone');
  }
});

test('The top and bottom of the cave field cannot truncate a passage to one or two cells', () => {
  for (const generatorVersion of [4,5,6]) for (const size of Object.keys(SIZES)) {
    const m = generateMap(spec(147,size,generatorVersion));
    for (let x = -80; x < 80; x++) {
      let run = 0;
      for (let y = 26; y < m.bottom/CELL; y++) {
        if (sample(m,x,y) === null) run++;
        else {
          assert.ok(!run || run >= 3);
          run = 0;
        }
      }
      assert.equal(run,0);
    }
  }
});
