import assert from 'node:assert/strict';
import test from 'node:test';
import { session } from '../game/session.js';
import { combatOptions } from '../game/combat-options.js';
import { createGame, snapshot } from '../game/world.js';

const defaults = { numbers:true, bars:true, elite:true, flashes:true, trails:true, edges:true,
  shake:0.5, particles:'high' };
const minimum = { numbers:false, bars:false, elite:false, flashes:false, trails:false, edges:false,
  shake:0, particles:'off' };
const key = 'foxlight.combat.v1', world = 'foxlight.valley.v1';
function files() {
  return new Map([[world, JSON.stringify(snapshot(createGame()))]]);
}
function open(data, fail = false) {
  return session({
    storage: { probe() {}, getItem:k => data.get(k), setItem(k, v) {
      if (fail && k === key) throw new Error('Preferences unavailable');
      data.set(k, v);
    } },
    sound: { enable() {}, play() {} },
  });
}

test('Invalid fields fall back independently and an unreadable preference leaves saves enabled', () => {
  assert.deepEqual(combatOptions({ numbers:0, bars:false, extra:true, shake:'1', particles:'max' }),
    { ...defaults, bars:false });
  const data = files();
  data.set(key, '{');
  const play = open(data, true);
  assert.deepEqual(play.status().combatOptions, defaults);
  play.keyDown('Digit2');
  // The selected slot has a marker immediately above the belt.
  const marker = () => play.frame(1,512,288).slice(4*(238*512+156),4*(238*512+394));
  const selected = marker();
  play.keyDown('Escape');
  play.keyDown('KeyC');
  play.keyDown('Digit1');
  assert.equal(play.status().combatOptions.numbers, false);
  play.frame(1, 512, 288);
  data.delete(world);
  play.save();
  assert.ok(data.has(world));
  assert.equal(play.status().persistence, true);
});

test('Eight independent shortcuts persist immediately and do not change the quick belt', () => {
  const data = files(), play = open(data);
  assert.deepEqual(play.status().combatOptions, defaults);
  play.keyDown('Digit2');
  // The selected slot has a marker immediately above the belt.
  const marker = () => play.frame(1,512,288).slice(4*(238*512+156),4*(238*512+394));
  const selected = marker();
  play.keyDown('Escape');
  assert.equal(play.status().mode, 'help');
  const before = data.get(world);
  play.keyDown('KeyC');
  assert.equal(play.status().mode, 'combat');
  const expected = { ...defaults };
  Object.keys(minimum).forEach((field, i) => {
    play.keyDown('Digit' + (i + 1));
    expected[field] = minimum[field];
    assert.deepEqual(JSON.parse(data.get(key)), expected);
  });
  play.save();
  assert.equal(data.get(world), before);
  play.keyDown('Escape');
  play.keyDown('Escape');
  assert.deepEqual(marker(), selected);
  const next = open(data);
  assert.deepEqual(next.status().combatOptions, minimum);
  next.keyDown('Escape');
  next.keyDown('KeyC');
  next.keyDown('Digit7');
  next.keyDown('Digit8');
  assert.deepEqual(open(data).status().combatOptions, { ...minimum, shake:1, particles:'low' });
  next.keyDown('Digit7');
  next.keyDown('Digit8');
  assert.deepEqual(open(data).status().combatOptions, { ...minimum, shake:0.5, particles:'high' });
  next.keyDown('Escape');
  assert.equal(next.status().mode, 'help');
  next.keyDown('Escape');
  assert.equal(next.status().mode, 'play');
});

test('Pointer opens, changes each row and returns to pause at both window sizes', () => {
  for (const [w,h] of [[512,288],[699,384]]) {
    const play = open(files());
    let now = 1;
    function click(x,y) {
      play.frame(now += 16,w,h);
      play.pointerDown(0,x + Math.floor((w-512)/2),y + Math.floor((h-288)/2),false,false);
      play.release(0);
    }
    play.keyDown('Escape');
    click(352,276);
    assert.equal(play.status().mode, 'combat');
    for (let i=0;i<8;i++) click(256,56 + i*23);
    assert.deepEqual(play.status().combatOptions, minimum);
    click(256,254);
    assert.equal(play.status().mode, 'help');
  }
});
