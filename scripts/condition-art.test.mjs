import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { text } from '../game/type.js';
import { drawConditions, drawAfflictions } from '../game/condition-art.js';

const keys = ['poison', 'bleed', 'burn', 'slow', 'blind', 'vulnerable', 'frost'];
const frame = () => new Screen(256, 144);
const count = b => b.data.filter(Boolean).length;

test('Inactive and malformed conditions draw nothing in either layer', () => {
  for (const conditions of [undefined, {}, {unknown: {remaining: 2}}, ...[0, -1, NaN, Infinity, undefined].map(remaining => ({poison: {remaining}, blind: {remaining}, frost: {remaining}}))]) {
    const b = frame();
    drawConditions(b, {conditions}, 11, 10);
    drawAfflictions(b, {conditions}, 100, 100, 0);
    assert.equal(count(b), 0);
  }
});

test('Seven unique silhouettes and upward-rounded timers fit the reserved HUD strip', () => {
  const b = frame(), signatures = [];
  const h = {conditions: Object.fromEntries(keys.map(key => [key, {remaining: 3.01, level: 3}]))};
  const original = structuredClone(h);
  drawConditions(b, h, 11, 10);
  for (let i = 0; i < 7; i++) {
    const left = 11 + 19 * i;
    const silhouette = [];
    for (let y = 10; y < 18; y++) for (let x = left + 4; x < left + 13; x++) silhouette.push(b.data[y * b.w + x] !== c('201c31'));
    signatures.push(JSON.stringify(silhouette));
    const expected = frame();
    text(expected, '4', left + 9, 19, 'ffffff', 0.5, 1, 0);
    for (let y = 19; y < 26; y++) for (let x = left; x < left + 18; x++)
      assert.equal(b.data[y * b.w + x] !== c('201c31'), expected.data[y * b.w + x] !== 0);
  }
  assert.equal(new Set(signatures).size, 7);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++)
    if (b.data[y * b.w + x]) assert.ok(x >= 11 && x < 145 && y >= 10 && y < 26);
  assert.deepEqual(h, original);
});

test('Icon hover shows its name, fractional seconds and frost stage; edges and timer do not hover', () => {
  const h = {conditions: {frost: {remaining: 2.71, level: 2}}};
  const expected = frame();
  text(expected, 'Обморожение 2/3 · 2.71 С', 16, 33, 'fff2c5', 0, 1, 0);
  for (const [px, py] of [[11, 10], [28, 17]]) {
    const b = frame(); drawConditions(b, h, 11, 10, {px, py});
    for (let i = 0; i < b.data.length; i++) if (expected.data[i]) assert.equal(b.data[i], expected.data[i]);
  }
  for (const [px, py] of [[10, 10], [29, 10], [11, 18], [11, 9]]) {
    const b = frame(); drawConditions(b, h, 11, 10, {px, py});
    assert.ok(b.data.slice(29 * b.w).every(pixel => pixel === 0));
  }
});

test('Frost grows from two to six crystals and persists until the last active instant', () => {
  const counts = [];
  for (let level = 1; level <= 3; level++) {
    const b = frame();
    drawAfflictions(b, {conditions: {frost: {remaining: 1e-9, level}}}, 100, 100, 0);
    counts.push(count(b));
  }
  assert.ok(counts[0] > 0 && counts[1] > counts[0] && counts[2] > counts[1]);
});

test('Blindness is local and animated, preserves the centre and most world pixels', () => {
  const draw = t => {
    const b = frame(); b.data.fill(c('c4d8e0'));
    drawAfflictions(b, {conditions: {blind: {remaining: 1.5}}}, 100, 100, t);
    return b;
  };
  const b = draw(0), later = draw(0.125);
  let changed = 0;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.data[y * b.w + x] !== c('c4d8e0')) {
    changed++;
    assert.ok(Math.abs(x - 100) <= 31 && Math.abs(y - 82) <= 26);
  }
  assert.ok(changed > 100 && changed < 1200);
  assert.equal(b.data[82 * b.w + 100], c('c4d8e0'));
  assert.notDeepEqual(b.data, later.data);
  assert.deepEqual(b.data, draw(0).data);
});

test('World overlays respect Screen offset and tolerate offscreen feet', () => {
  const h = {conditions: {frost: {remaining: 2, level: 3}, blind: {remaining: 1}}};
  const a = frame(), b = frame();
  a.data.fill(c('c4d8e0')); b.data.fill(c('c4d8e0'));
  b.offsetY = -17;
  drawAfflictions(a, h, 100, 100, 0.2);
  drawAfflictions(b, h, 100, 117, 0.2);
  assert.deepEqual(a.data, b.data);
  assert.equal(b.offsetY, -17);
  for (const [x, y] of [[-100, -100], [0, 0], [256, 144], [1000, 1000]]) drawAfflictions(b, h, x, y, 0);
});

test('Play HUD places the countdown above HP and refreshes the same slot', async () => {
  const { renderer } = await import('../game/render.js');
  const { createGame, tick, STEP } = await import('../game/world.js');
  const { applyCondition } = await import('../game/conditions.js');
  const g = createGame(), draw = renderer();
  const strip = () => {
    const b = draw(g, {mode:'play', px:-1, py:-1});
    return Array.from({length:16}, (_, i) => b.data.slice((1+i)*b.w+11, (1+i)*b.w+29));
  };
  const empty = strip();
  applyCondition(g.h, 'poison');
  const four = strip();
  assert.notDeepEqual(four, empty);
  for (let i=0; i<120; i++) tick(g, STEP);
  const three = strip();
  assert.deepEqual(three.slice(0,8), four.slice(0,8));
  assert.notDeepEqual(three.slice(9), four.slice(9));
  applyCondition(g.h, 'poison');
  assert.deepEqual(strip(), four);
});
