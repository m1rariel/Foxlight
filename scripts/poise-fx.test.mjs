import test from 'node:test';
import assert from 'node:assert/strict';
import { drawStun, effect } from '../game/effects.js';
import { Screen } from '../game/art.js';
import { createGame, hop } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { renderer } from '../game/render.js';
import { viewport } from '../game/viewport.js';

test('Stun stars and body light remain present through every gameplay frame, including the final instant', () => {
  for (const duration of [0.4, 0.5]) {
    for (const age of [...Array.from({length: Math.ceil(duration * 120)}, (_, i) => i / 120), duration - 1e-9]) {
      const calls = [], lights = [];
      const target = { w: 192, glow(...args) { lights.push(args); }, blit(sprite, x, y) {
        calls.push({ sprite, x, y });
      } };
      drawStun(target, 96, 120, duration - age, duration, duration === 0.5);
      assert.equal(lights.length, 1, `missing light at ${duration}/${age}`);
      assert.deepEqual(lights[0].slice(0, 2), [96, 102]);
      assert.ok(calls[0].sprite.data.some(pixel => pixel >>> 24 > 230), `missing stars at ${duration}/${age}`);
      // Opaque ring icons sit above the HP strip; translucent glow may extend below it.
      for (let i = 0; i < calls[0].sprite.data.length; i++) {
        if (calls[0].sprite.data[i] >>> 24 > 230)
          assert.ok(calls[0].y + Math.floor(i / calls[0].sprite.w) < 120 - 39);
      }
    }
  }
  for (const remaining of [undefined, 0, -0.01, NaN])
    drawStun({ glow() { assert.fail('inactive light'); }, blit() { assert.fail('inactive stars'); } }, 10, 80, remaining, 0.5, true);
});

test('Poise shards burst immediately, animate deterministically, and end by recovery', () => {
  const draw = age => {
    const b = new Screen(128, 96);
    effect(b, 'poise', 64, 72, age);
    return b.data;
  };
  const start = draw(0).slice(), later = draw(0.15).slice();
  assert.ok(start.some(pixel => pixel >>> 24 > 230));
  assert.notDeepEqual(start, later);
  assert.deepEqual(draw(0), start, 'cached playback is independent of render order');
  assert.ok(draw(0.5).every(pixel => pixel === 0));
  assert.ok(draw(1).every(pixel => pixel === 0));
});

test('Stun pixels translate with physical feet and the screen vertical offset', () => {
  const first = new Screen(180, 180), shifted = new Screen(180, 180);
  shifted.offsetY = -17;
  drawStun(first, 70, 110, 0.3, 0.5, true);
  drawStun(shifted, 81, 134, 0.3, 0.5, true);
  for (let y = 0; y < 160; y++) for (let x = 0; x < 160; x++)
    assert.equal(shifted.data[(y + 7) * shifted.w + x + 11], first.data[y * first.w + x]);
});

test('Renderer follows hopping feet, retains mob HP, signals an invulnerability blink, and hides respawn cues', () => {
  const g = createGame(), draw = renderer(), app = {mode: 'play'};
  g.t = 0.01; // hero is hidden in the existing invulnerability blink
  g.h.inv = 0.6; g.h.hurt = 0; g.h.stun = 0;
  const m = creature('slime', g.h.x + 60, 205, 'valley');
  m.phase = 1.17; m.hp = 2; m.damagedAt = g.t; m.stun = 0;
  g.slimes = [m];
  const baseline = draw(g, app).data.slice(), lights = [];
  const glow = Screen.prototype.glow;
  Screen.prototype.glow = function(...args) {
    if (args[3] === 'ffcf77') lights.push(args);
    return glow.apply(this, args);
  };
  try {
    m.stun = 0.5; g.h.stun = 0.4;
    const frame = draw(g, app), view = viewport(g);
    const x = Math.round(m.x - view.x), feet = Math.round(m.y - hop(m));
    assert.deepEqual(lights.map(args => args.slice(0, 2)), [
      [x, feet - 18], [Math.round(g.h.x - view.x), Math.round(g.h.y) - 18],
    ]);
    for (let y = feet - 39 - view.y; y < feet - 34 - view.y; y++)
      for (let px = x - 12; px < x + 13; px++)
        assert.equal(frame.data[y * frame.w + px], baseline[y * frame.w + px], 'HP strip was obscured');
    assert.notDeepEqual(frame.data, baseline);
    assert.equal(m.stun, 0.5); assert.equal(g.h.stun, 0.4);
    lights.length = 0;
    m.respawn = 1; g.h.stun = 0;
    draw(g, app);
    assert.equal(lights.length, 0);
    m.respawn = 0; m.stun = 0; m.freeze = 0.2;
    draw(g, app);
    assert.equal(lights.length, 0, 'ordinary freeze must not imply a poise break');
  } finally {
    Screen.prototype.glow = glow;
  }
});

test('#458 · vertical camera skips distant effects and preserves partly visible flames',()=>{
  const screen=new Screen(128,96);
  const blit=screen.blit.bind(screen);
  let calls=0;
  screen.blit=(...args)=>{calls++;blit(...args);};
  for(const offset of [-1800,1200]){
    screen.offsetY=offset;
    effect(screen,'camp',64,180,.2);
    assert.equal(calls,0);
  }
  for(const y of [8,105]){
    const plain=new Screen(128,96);
    effect(plain,'camp',64,y,.2);
    assert.ok(plain.data.some(Boolean));
    for(const offset of [-1800,1200]){
      screen.offsetY=offset;
      screen.data.fill(0);
      effect(screen,'camp',64,y-offset,.2);
      assert.deepEqual(screen.data,plain.data);
    }
  }
  assert.equal(calls,4);
});
