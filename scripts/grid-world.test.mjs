import { hold } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { CELL, materialAt } from '../game/grid.js';
import { baseAt, blocked } from '../game/terrain.js';
import { ground, SPAWN } from '../game/valley.js';
import { session } from '../game/session.js';
import { activateTool, addStock, bindQuick, stockRoom } from '../game/inventory.js';

const at = (g, x, y, layer = 'front') => materialAt(g.grid, x, y, layer, baseAt);
function swing(g, x, y, material) {
  if (material && g.h.tool===1 && g.pack.cells.some(c=>c?.item===material)) hold(g,material);
  tick(g, STEP, { block: { x, y, place: !!material, material } });
  for (let i = 0; i < (material ? 80 : 146); i++) tick(g, STEP);
}

test('Pick opens exactly one cell, keeps its background, restores it without duplicating stock', () => {
  const g = createGame();
  g.h.tool = 1;
  const x = SPAWN + CELL, y = ground(x);
  const back = at(g, x, y, 'back');
  assert.ok(back);
  swing(g, x, y);
  assert.equal(g.dirt, 1);
  assert.equal(at(g, x, y), null);
  assert.equal(at(g, x + CELL, y), 'dirt');
  assert.equal(at(g, x, y + CELL), 'dirt');
  assert.equal(at(g, x, y, 'back'), back);
  swing(g, x, y);
  assert.equal(g.dirt, 1);
  swing(g, x, y, 'dirt');
  assert.equal(at(g, x, y), 'dirt');
  assert.equal(g.dirt, 0);
  activateTool(g,'pickaxe');
  swing(g, x, y);
  const restored = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(restored.dirt, 1);
  assert.equal(at(restored, x, y), null);
  assert.equal(at(restored, x, y, 'back'), back);
});

test('Digging down reaches stone, fills the existing stone slot and preserves underground position', () => {
  const g = createGame();
  g.h.tool = 1;
  const x = g.h.x += CELL / 2, start = g.h.y;
  for (let i = 0; i < 3; i++) swing(g, x, g.h.y);
  assert.equal(g.dirt, 2);
  assert.equal(g.bag[1], 1);
  assert.equal(g.h.y, start + CELL * 3);
  assert.equal(g.h.grounded, true);
  assert.equal(blocked(g, x, g.h.y), false);
  const loaded = createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(loaded.h.y, g.h.y);
  assert.equal(loaded.bag[1], 1);
  loaded.h.tool = 1;
  swing(loaded, x, loaded.h.y - CELL * 3, 'stone');
  assert.equal(at(loaded, x, start), 'stone');
  assert.equal(loaded.bag[1], 0);
});

test('No change for full storage, occupied, self, distant, empty stock or a different tool', () => {
  const g = createGame();
  const x = g.h.x + CELL, y = g.h.y;
  swing(g, x, y);
  g.h.tool = 1;
  addStock(g, 'dirt', 999);
  addStock(g, 'wood', stockRoom(g, 'wood'));
  swing(g, x, y);
  swing(g, x, y, 'dirt');
  swing(g, g.h.x, y - 1, 'dirt');
  swing(g, x + 128, y - 1, 'dirt');
  swing(g, x, y - 1, 'stone');
  assert.equal(g.dirt, 999);
  assert.equal(g.bag[1], 0);
  assert.deepEqual(snapshot(g).grid.chunks, {});
});

test('Placing from a quick slot consumes that stack and clears its empty link', () => {
  const g = createGame();
  addStock(g, 'stone', 1000);
  const slot = g.pack.cells.findIndex(cell => cell?.item === 'stone' && cell.count === 1);
  assert.ok(bindQuick(g, 9, { slot }));
  activateTool(g, 'stone');
  assert.equal(g.quickSlot, 9);
  const x = g.h.x + CELL, y = g.h.y - 1;
  swing(g, x, y, 'stone');
  assert.equal(at(g, x, y), 'stone');
  assert.equal(g.pack.cells[slot], null);
  assert.equal(g.pack.quick[9], null);
  assert.equal(g.pack.cells.find(cell => cell?.item === 'stone')?.count, 999);
});

test('Real resized mouse input mines, selects stone, places a wall and reopens the passage', () => {
  let saved = JSON.stringify({ ...snapshot(createGame()), bag: [0, 2, 0, 0] });
  const play = session({
    storage: { probe() {}, getItem: key => key.endsWith('.mute') ? null : saved,
      setItem: (key, value) => { if (!key.endsWith('.mute')) saved = value; } },
    sound: { enable() {}, play() {} },
  });
  let now = 1;
  const frames = n => { while (n--) play.frame(now += 60, 640, 360); };
  frames(1);
  play.keyDown('Digit2');
  frames(1);
  function click(x, y, secondary = false) {
    play.pointerDown('mouse', x, y, secondary, false);
    if (!secondary) frames(14);
    play.release('mouse');
    frames(11);
    play.save();
    return createGame(JSON.parse(saved));
  }
  const x = SPAWN + 24, y = ground(x);
  assert.equal(click(x + 64, y + 36).dirt, 1);
  play.keyDown('KeyB');frames(1);
  for (const id of ['cell:0','slot9']) {
    let hit;
    for(let v=0;v<360 && !hit;v+=5) for(let u=0;u<640;u+=5)
      if(play.point(u,v)?.id===id) {hit={u,v};break;}
    assert.ok(hit,id);
    click(hit.u,hit.v);
  }
  play.keyDown('KeyB');frames(1);
  play.keyDown('Digit0');frames(1);
  let g = click(x + 64, y + 35, true);
  assert.equal(g.bag[1], 1);
  assert.equal(at(g, x, y - 1), 'stone');
  g = click(x + 64, y + 35, true);
  assert.equal(g.bag[1], 1);
  play.keyDown('KeyD');
  frames(6);
  play.release('KeyD');
  play.save();
  assert.ok(JSON.parse(saved).x <= x - 8 - 6);
  play.keyDown('Digit2');frames(1);
  g = click(335, y + 35);
  assert.equal(g.bag[1], 2);
  assert.equal(at(g, x, y - 1), null);
  play.keyDown('KeyD');
  frames(8);
  play.save();
  assert.ok(JSON.parse(saved).x > x);
});
