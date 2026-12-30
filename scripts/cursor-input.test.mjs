import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { addStock } from '../game/inventory.js';

function launch(count = 12) {
  const game = createGame();
  game.chests = [{ id: 1, x: game.h.x + 16, y: game.h.y, slots: Array(40).fill(null) }];
  addStock(game, 'stone', count);
  const source = game.pack.cells.findIndex(cell => cell?.item === 'stone');
  const destination = game.pack.cells.findIndex(cell => !cell);
  const key = 'foxlight.valley.v1';
  const files = new Map([[key, JSON.stringify(snapshot(game))]]);
  const play = session({ storage: { probe() {}, getItem: k => files.get(k), setItem: (k,v) => files.set(k,v) },
    sound: { enable() {}, play() {} } });
  let time = 1;
  const frame = () => play.frame(time += 80, 512, 288);
  const advance = (n = 12) => { for (let i=0;i<n;i++) frame(); };
  frame();
  play.keyDown('KeyB');
  frame();
  function locate(id) {
    for (let y=4;y<288;y+=4) for (let x=4;x<512;x+=4)
      if (play.point(x,y)?.id === id) return [x,y];
    assert.fail('Missing hit ' + id);
  }
  function down(slot, secondary = false, modifiers = {}) {
    play.pointerDown('mouse', ...locate('cell:' + slot), secondary, false, modifiers);
  }
  function click(slot, secondary = false, modifiers = {}) {
    down(slot, secondary, modifiers);
    play.release('mouse');
    frame();
  }
  const read = () => { play.save(); return JSON.parse(files.get(key)); };
  const cells = () => createGame(read()).pack.cells;
  function clickId(id, secondary = false, modifiers = {}) {
    play.pointerDown('mouse', ...locate(id), secondary, false, modifiers);
    play.release('mouse');
    frame();
  }
  return { play, source, destination, frame, advance, down, click, clickId, locate, read, cells };
}

test('Option-click toggles favorite and Ctrl-click reserves one item', () => {
  const p = launch();
  p.click(p.source, false, { altKey: true });
  assert.equal(p.cells()[p.source].favorite, true);
  p.click(p.source, false, { altKey: true });
  assert.equal(p.cells()[p.source].favorite, undefined);
  p.click(p.source, false, { ctrlKey: true });
  p.click(p.destination);
  assert.equal(p.cells()[p.destination].count, 1);
  assert.equal(p.cells()[p.source].count, 11);
});

test('Held secondary click reserves more from its source after the initial delay', () => {
  const p = launch();
  p.down(p.source, true);
  p.advance(3);
  p.play.release('mouse');
  p.click(p.destination);
  assert.equal(p.cells()[p.destination].count, 1);
  p.down(p.source, true);
  p.advance(9);
  p.play.release('mouse');
  p.click(p.destination);
  assert.ok(p.cells()[p.destination].count > 2);
});

test('Held secondary deposit stops at cursor exhaustion without picking the target back up', () => {
  const p = launch(3);
  p.click(p.source);
  p.down(p.destination, true);
  p.advance(25);
  p.play.release('mouse');
  assert.equal(p.cells()[p.source], null);
  assert.equal(p.cells()[p.destination].count, 3);
  // An exhausted cursor must remain empty, including after several more frames.
  const empty = p.cells().findIndex(cell => !cell);
  p.click(empty);
  assert.equal(p.cells()[empty], null);
});

for (const stop of ['release', 'leave', 'other-cell', 'blur', 'close'])
  test('Secondary repeat stops on ' + stop, () => {
    const p = launch();
    p.click(p.source);
    p.down(p.destination, true);
    assert.equal(p.play.needsTimedFrame(),true);
    if (stop === 'release') p.play.release('mouse');
    if (stop === 'leave') p.play.point(-1, -1);
    if (stop === 'other-cell') p.play.point(...p.locate('cell:' + p.source));
    if (stop === 'blur') p.play.blur();
    if (stop === 'close') p.play.keyDown('Escape');
    assert.equal(p.play.needsTimedFrame(),stop === 'close');
    p.advance();
    const cells = p.cells();
    assert.equal(cells[p.destination].count, 1);
    assert.equal(cells[p.source].count, 11);
    if (stop === 'blur' || stop === 'close') {
      if (stop === 'close') p.play.keyDown('KeyB');
      p.frame();
      const empty = cells.findIndex(cell => !cell);
      p.click(empty);
      assert.equal(p.cells()[empty], null);
    }
  });

test('Shift-click quickly transfers the whole stack between backpack and chest', () => {
  const p = launch();
  p.clickId('chests');
  p.clickId('deposit:stone:' + p.source, false, { shiftKey: true });
  assert.equal(p.cells()[p.source], null);
  assert.equal(p.read().chests[0].slots[0].count, 12);
  p.clickId('take:0', false, { shiftKey: true });
  assert.equal(p.read().chests[0].slots[0], null);
  assert.equal(p.cells().filter(cell => cell?.item === 'stone').reduce((n,c) => n+c.count,0), 12);
});

test('Secondary deposit keeps repeating when an empty backpack cell changes its hit item', () => {
  const p = launch(3);
  p.clickId('chests');
  p.clickId('deposit:stone:' + p.source, false, { shiftKey: true });
  p.clickId('take:0');
  p.play.pointerDown('mouse', ...p.locate('deposit::' + p.destination), true, false);
  p.advance(20);
  p.play.release('mouse');
  assert.equal(p.cells()[p.destination].count, 3);
  assert.equal(p.read().chests[0].slots[0], null);
});

test('#315 · waking an idle backpack starts a fresh delay and stops after the last deposit',()=>{
  const p=launch(2);
  assert.equal(p.play.needsTimedFrame(),false);
  p.click(p.source);
  p.down(p.destination,true);
  assert.equal(p.play.needsTimedFrame(),true);
  for(const ms of [60000,60080,60160,60240,60320]){
    p.play.frame(ms,512,288);
    assert.equal(p.play.needsTimedFrame(),true);
  }
  p.play.frame(60360,512,288);
  assert.equal(p.play.needsTimedFrame(),false);
  assert.equal(p.cells()[p.destination].count,2);
});

test('#315 · holding on a fully reserved source stops the clock but keeps the selected items',()=>{
  const p=launch(2);
  p.down(p.source,true);
  p.advance(8);
  assert.equal(p.play.needsTimedFrame(),false);
  p.play.release('mouse');
  p.click(p.destination);
  assert.equal(p.cells()[p.destination].count,2);
});
