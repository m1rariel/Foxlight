import test from 'node:test';
import assert from 'node:assert/strict';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { BEACON, ground } from '../game/valley.js';
import { characters } from '../game/characters.js';

// Use a save at the final stop of the quest. All interactions go through player input.
function atBeacon(species, legacy = false, outside = false) {
  const save = snapshot(createGame(undefined, species));
  save.x = BEACON - 23;
  save.lit = legacy;
  save.bag = legacy ? [0, 0, 0, 0] : [1, 1, 1, 1];
  if (legacy) delete save.knowsSpark;
  if (outside) Object.assign(save,{x:918,lit:true,knowsSpark:true,bag:[0,0,0,0]});
  const data = new Map([['foxlight.valley.v1', JSON.stringify(save)]]);
  return function load(w = 512, h = 288) {
    const play = session({
      storage: { probe() {}, getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) },
      sound: { enable() {}, play() {} },
    });
    let now = 1, frame = play.frame(now, w, h);
    function advance(count, step = 50) {
      for (let i = 0; i < count; i++) frame = play.frame(now += step, w, h);
      return frame;
    }
    function press(key, count) {
      play.keyDown(key);
      advance(count);
      play.release(key);
    }
    // Sample one pixel inside each filled HUD segment.
    function bars() {
      return [34, 45].map(y => [95, 104, 113, 122, 131].filter(x =>
        frame[4 * (y * w + x)] !== 0x64).length);
    }
    play.point(w / 2 + 120, 90);
    return { play, advance, press, bars };
  };
}

test('Every hero must light the beacon before K works and retains the spell on reload', () => {
  for (const { id } of characters) {
    const load = atBeacon(id);
    const first = load();
    first.press('KeyK', 2);
    assert.deepEqual(first.bars(), [5, 5]);
    first.press('KeyE', 12);
    assert.equal(first.play.status().lit, true);
    first.press('KeyK', 8);
    assert.deepEqual(first.bars(), [4, 5]);
    first.play.blur();
    const next = load();
    assert.equal(next.play.status().species, id);
    assert.deepEqual(next.bars(), [4, 5]);
    next.press('KeyK', 2);
    assert.deepEqual(next.bars(), [3, 5]);
  }
});

test('An old lit valley teaches on E, empty mana permits a dash, pause stops recovery', () => {
  const load = atBeacon('cat', true);
  const { play, press, advance, bars } = load();
  press('KeyK', 2);
  assert.deepEqual(bars(), [5, 5]);
  press('KeyE', 12);
  for (let i = 1; i <= 6; i++) {
    press('KeyK', 2);
    assert.deepEqual(bars(), [Math.max(0, 5 - i), 5]);
  }
  press('KeyC', 2);
  assert.deepEqual(bars(), [0, 4]);
  play.keyDown('Escape');
  advance(1, 10000);
  play.keyDown('Escape');
  advance(1);
  assert.deepEqual(bars(), [0, 4]);
  advance(91);
  assert.equal(bars()[0], 1);
  play.blur();
  const resumed = load();
  resumed.press('KeyK', 2);
  assert.equal(resumed.bars()[0], 0);
});

test('Separate key presses between frames each cast once, entering pause cancels pending input', () => {
  const { play, press, advance, bars } = atBeacon('fox')();
  press('KeyE', 12);
  press('KeyK', 0);
  press('KeyK', 1);
  assert.deepEqual(bars(), [3, 5]);
  press('KeyK', 0);
  press('Escape', 1);
  press('Escape', 1);
  advance(2);
  assert.deepEqual(bars(), [3, 5]);
});

test('Aimed K from the protected beacon leaves the outside slime untouched', () => {
  const { play, press, advance, bars } = atBeacon('rabbit')();
  press('KeyE', 12);
  play.point(388, 161);
  play.keyDown('KeyK');
  const frame = advance(10);
  assert.deepEqual(bars(), [4, 5]);
  // The target is to the right of the beacon. Each filled segment is 7×3.
  let filled = 0;
  for (let y = 110; y < 150; y++) {
    for (let x = 355; x < 420; x++) {
      const i = (y * 512 + x) * 4;
      if (frame[i] === 255 && frame[i + 1] === 100 && frame[i + 2] === 111) filled++;
    }
  }
  assert.equal(filled, 0);
});

test('Aimed K outside protection hits the slime and shows two thirds of the health bar',()=>{
  const {play,advance,bars}=atBeacon('rabbit',false,true)();
  play.point(270,ground(932)-14);
  play.keyDown('KeyK');
  const frame=advance(3);
  assert.deepEqual(bars(),[4,5]);
  let filled=0;
  for(let y=110;y<150;y++)for(let x=250;x<300;x++) {
    const i=(y*512+x)*4;
    if(frame[i]===255 && frame[i+1]===100 && frame[i+2]===111)filled++;
  }
  assert.equal(filled,Math.ceil(23*20/30)*3);
});

test('A missed spark lights the cursor direction in both wide and tall frames', () => {
  for (const [width, height, side] of [[768, 288, -1], [512, 419, 1]]) {
    function render(cast) {
      const { play, press, advance } = atBeacon('wolf', true)(width, height);
      press('KeyE', 12);
      const x = width / 2 + side * 72;
      const y = ground(BEACON - 23) - 16 + Math.floor((height - 288) / 2) - 54;
      play.point(x, y);
      if (cast) play.keyDown('KeyK');
      return { frame: advance(6), x, y };
    }
    const { frame, x, y } = render(true);
    const base = render(false).frame;
    let brighter = 0;
    for (let j = y - 10; j <= y + 10; j++)
      for (let i = x - 10; i <= x + 10; i++) {
        const index = (j * width + i) * 4;
        if (frame[index] > base[index] + 30) brighter++;
      }
    assert.ok(brighter > 10, 'No visible light near cursor in ' + width + '×' + height);
  }
});
