import test from 'node:test';
import assert from 'node:assert/strict';
import { effect } from '../game/effects.js';
import { meta } from 'pixelfx/fx/fire/campfire';

// The crossed logs protrude on both sides below the flame. Count opaque
// pixels separately from the warm translucent halo that should remain.
function footprint(id, time) {
  let ends = 0, fire = 0;
  effect({ w: 128, blit(sprite, x, y) {
    for (let i = 0; i < sprite.data.length; i++) {
      if ((sprite.data[i] >>> 24) <= 230) continue;
      const dx = Math.abs(x + i % sprite.w - 64);
      const dy = y + Math.floor(i / sprite.w) - 90;
      if (dx >= 14 && dy >= -2 && dy <= 5) ends++;
      if (dx < 12 && dy < -6) fire++;
    }
  } }, id, 64, 90, time);
  return { ends, fire };
}

test('Every beacon frame retains flame without log ends, ordinary camps retain their logs', () => {
  for (let frame = 0; frame < meta.duration * meta.fps; frame++) {
    const time = frame / meta.fps;
    const torch = footprint('torch', time);
    assert.ok(torch.fire > 0, 'missing flame at frame ' + frame);
    assert.equal(torch.ends, 0, 'wood below flame at frame ' + frame);
    assert.ok(footprint('camp', time).ends > 0, 'campfire lost logs at frame ' + frame);
  }
});
