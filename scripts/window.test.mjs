import assert from 'node:assert/strict';
import test from 'node:test';
import { renderer } from '../game/render.js';
import { session } from '../game/session.js';
import { createGame } from '../game/world.js';

test('The valley covers each resized frame and the HUD follows its edges', () => {
  const draw = renderer();
  const game = createGame();
  const app = { mode: 'play' };
  const frames = [[512, 288], [512, 320], [512, 384], [699, 288], [1024, 288], [512, 288]];
  for (const [w, h] of frames) {
    const frame = draw(game, app, w, h);
    assert.equal(frame.bytes.length, w * h * 4);
    assert.equal(frame.data.findIndex(pixel => pixel >>> 24 !== 255), -1, `Blank pixel in ${w}×${h}`);
    const hit = id => app.hits.find(v => v.id === id);
    assert.equal(hit('pause').x, w - 36);
    assert.equal(hit('slot4').y, h - 45);
  }
  app.mode = 'help';
  const frame = draw(game, app, 512, 384);
  assert.equal(frame.data.findIndex(pixel => pixel >>> 24 !== 255), -1);
  assert.equal(app.hits.find(v => v.id === 'resume').y, 265);
});

test('Mouse attacks use the camera displayed in the resized frame', () => {
  function strike(x) {
    const play = session({
      storage: { probe() {}, getItem() {}, setItem() {} },
      sound: { enable() {}, play() {} },
    });
    const w = 768, h = 288, center = w / 2;
    assert.equal(play.status().mode, 'create');
    play.keyDown('Enter');
    assert.equal(play.status().mode, 'play');
    play.frame(1, w, h);
    play.pointerDown(0, x, 185, false, false);
    play.release(0);
    let frame;
    for (let i = 1; i <= 12; i++) frame = play.frame(1 + i * 1000 / 60, w, h);
    // The cyan slash pixels should appear on the clicked side of the hero.
    const count = [0, 0];
    for (let y = 175; y < 224; y++) {
      for (let u = center - 55; u < center + 55; u++) {
        const i = (y * w + u) * 4;
        const [r, g, b] = frame.subarray(i, i + 3);
        if (g > r + 55 && b > r + 35 && g > 110) count[Number(u >= center)]++;
      }
    }
    return count;
  }
  const [left, right] = strike(350);
  assert.ok(left > right, `Expected a left attack, got ${left} left and ${right} right pixels`);
  const [zeroLeft, zeroRight] = strike(128);
  assert.ok(zeroLeft > zeroRight, "Aiming at world X=0 should turn the hero left");
  const [otherLeft, otherRight] = strike(420);
  assert.ok(otherRight > otherLeft, `Expected a right attack, got ${otherLeft} left and ${otherRight} right pixels`);
});
