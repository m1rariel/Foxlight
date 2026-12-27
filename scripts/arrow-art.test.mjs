import test from 'node:test';
import assert from 'node:assert/strict';
import { c, surface } from '../game/art.js';
import { drawArrow, drawBow } from '../game/arrow-art.js';
import { drawArena } from '../game/boss-arena.js';
import { drawProjectile } from '../game/effects.js';

const pixel = (b, x, y) => b.data[Math.round(x) + Math.round(y) * b.w];
const shots = [
  { kind:'arrow', charged:false, feather:'ef6755', facet:'a2c6df' },
  { kind:'poisonArrow', charged:false, feather:'bbf754', facet:'9df047' },
  { kind:'arrow', charged:true, feather:'ffdc57', facet:'ffdd57' },
];

test('arrow tip, shaft and fletching follow the shot vector without gaps at 72 angles', () => {
  for (let i = 0; i < 72; i++) {
    const dx = Math.cos(i * Math.PI / 36), dy = Math.sin(i * Math.PI / 36);
    const shot = surface(64, 64, b => drawArrow(b, 32, 32, dx, dy, 'arrow', false));
    assert.equal(pixel(shot, 32, 32), c('fff8dc'));
    for (let d = 0; d <= 23; d++) {
      assert.ok(pixel(shot, 32 - dx*d, 32 - dy*d), 'angle ' + i*5 + ', depth ' + d);
    }
    for (const [p, color] of shot.data.entries()) {
      if (!color) continue;
      const u = p % 64 - 32, v = Math.floor(p / 64) - 32;
      assert.ok(u*dx + v*dy <= .5, 'painted past impact point');
      assert.ok(Math.abs(v*dx - u*dy) <= 3.5, 'outside the feather width');
    }
  }
});

test('poison and charge change both the broadhead and feathers even without glow', () => {
  for (const { kind, charged, feather, facet } of shots) {
    const b = surface(64, 64, s => drawArrow(s, 32, 32, 1, 0, kind, charged));
    assert.equal(pixel(b, 11, 30), c(feather));
    assert.equal(pixel(b, 28, 32), c(facet));
    assert.equal(pixel(b, 17, 32), c('ffd183'));
    assert.equal(pixel(b, 17, 33), c('884233'));
  }
});

test('the world and boss arena draw identical shots after camera and floor offsets', () => {
  const g = { t:.25, bossWins:new Set() };
  const arena = { portal:{ biome:'valley' }, boss:{ phase:1, intro:0, hp:18, time:0 } };
  for (const { kind, charged } of shots) {
    const a = { x:-20.25, y:-68.25, dx:-.8, dy:.6, kind, charged };
    const expected = surface(512, 288, b => drawArena(b, g, arena));
    expected.offsetY = -32;
    drawProjectile(expected, { ...a, x:a.x + 256 + 120, y:a.y + 208 + 32 }, 120);
    const actual = surface(512, 288, b => drawArena(b, g, { ...arena, arrows:[a] }));
    assert.ok(expected.data.every((p, i) => p === actual.data[i]), kind);
  }
});

test('drawing the bow flexes both metal tips and keeps the arrow on the string until release', () => {
  const bow = tension => surface(80, 64, b => drawBow(b, 36, 32, tension));
  const idle = bow(0);
  for (let step = 1; step <= 10; step++) {
    const b = bow(step / 10);
    const nock = 31 - step;
    assert.equal(pixel(b, nock, 32), c('fff8dc'));
    assert.equal(pixel(b, nock + 24, 32), c('fff8dc'));
    const tip = 31 - Math.round(.4 * step);
    const reach = 13 - Math.round(.2 * step);
    for (const side of [-1, 1]) {
      assert.equal(pixel(b, tip, 32 + side*reach), c('d2effb'));
    }
  }
  assert.ok(!idle.data.includes(c('ffdd57')));
  assert.deepEqual(bow(0).data, idle.data);
});
