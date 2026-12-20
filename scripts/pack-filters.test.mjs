import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { expand } from '../game/backpack.js';
import { editPack } from '../game/pack-controls.js';
import { text } from '../game/type.js';
import { hud, includes } from '../game/ui.js';
import { createGame } from '../game/world.js';

const hitFor = (app, id) => app.hits.find(hit => hit.id === id);
const pixel = (screen, x, y) => screen.data[y * screen.w + x];

function renderPack(g, app, w = 512, h = 288) {
  const screen = new Screen(w, h);
  hud(screen, g, 0, app);
  return screen;
}

test('Backpack lays out 10 columns and 3 or 6 rows inside supported viewports', () => {
  const g = createGame(), app = { mode: 'pack' };
  for (const capacity of [30, 60]) {
    if (capacity === 60) g.pack = expand(g.pack);
    for (const [w, h] of [[512, 288], [640, 360], [1024, 480]]) {
      renderPack(g, app, w, h);
      const cells = app.hits.filter(hit => hit.id.startsWith('cell:'));
      assert.equal(cells.length, capacity);
      assert.equal(new Set(cells.map(hit => hit.x)).size, 10);
      assert.equal(new Set(cells.map(hit => hit.y)).size, capacity / 10);
      for (const [slot, hit] of cells.entries()) {
        assert.equal(hit.id, `cell:${slot}`);
        assert.equal(hit.x, cells[slot % 10].x);
        assert.equal(hit.y, cells[Math.floor(slot / 10) * 10].y);
      }
      assert.equal(app.hits.filter(hit => /^slot\d$/.test(hit.id)).length, 10);
      assert.equal(Boolean(hitFor(app, 'expand')), capacity === 30);
      for (const id of ['sort', 'craft', 'pack', 'chests', 'wear:mainHand', 'wear:offHand', 'filter:all', 'filter:materials', 'filter:equipment']) {
        assert.ok(hitFor(app, id), id);
      }
      for (const [i, a] of app.hits.entries()) {
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= w && a.y + a.h <= h, a.id);
        for (const b of app.hits.slice(i + 1)) {
          const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          assert.ok(!overlaps, `${a.id} overlaps ${b.id}`);
        }
      }
    }
  }
});

test('Filters keep slot coordinates, selected items and shortcuts intact', () => {
  const g = createGame(), app = { mode: 'pack' };
  function click(id) {
    assert.ok(hitFor(app, id), id);
    editPack(g, app, id);
    return renderPack(g, app);
  }

  renderPack(g, app);
  const apple = g.pack.cells.findIndex(stack => stack?.item === 'apple');
  const sword = g.pack.cells.findIndex(stack => stack?.item === 'sword');
  const appleHit = hitFor(app, `cell:${apple}`);
  const swordHit = hitFor(app, `cell:${sword}`);
  const emptyHit = hitFor(app, 'cell:29');
  assert.equal(g.pack.cells[29], null);
  const before = structuredClone(g.pack);
  const visible = renderPack(g, app);
  const reserved = click(appleHit.id);
  assert.deepEqual(app.packSelection, { slot: apple, item:'apple', count:before.cells[apple].count });
  const filtered = click('filter:equipment');
  const x = appleHit.x + 3, y = appleHit.y + 18;
  assert.equal(pixel(visible, x, y), c('ffffff'));
  assert.notEqual(pixel(reserved,x,y),pixel(visible,x,y));
  assert.notEqual(pixel(filtered, x, y), pixel(visible, x, y));
  assert.ok(!app.hits.some(hit => includes(hit, x, y)));
  assert.deepEqual(hitFor(app, swordHit.id), swordHit);
  assert.deepEqual(hitFor(app, emptyHit.id), emptyHit);
  assert.deepEqual(app.packSelection, { slot: apple, item:'apple', count:before.cells[apple].count });
  assert.deepEqual(g.pack, before);

  click('filter:materials');
  assert.deepEqual(hitFor(app, appleHit.id), appleHit);
  assert.equal(hitFor(app, swordHit.id), undefined);
  assert.deepEqual(app.packSelection, { slot: apple, item:'apple', count:before.cells[apple].count });
  click('filter:all');
  assert.deepEqual(hitFor(app, swordHit.id), swordHit);
  assert.deepEqual(g.pack, before);

  click('slot9');
  assert.deepEqual(g.pack.quick[9], { slot: apple });
  click(appleHit.id);
  click(emptyHit.id);
  assert.equal(g.pack.cells[apple], null);
  assert.deepEqual(g.pack.cells[29], before.cells[apple]);
  assert.deepEqual(g.pack.quick[9], { slot: 29 });
});

test('The seven rarity markings and the hovered rarity label are rendered', () => {
  const g = createGame(), app = { mode: 'pack' };
  const colors = ['ffffff', '78df89', '70b8ff', 'c788ff', 'ffad59', 'ff6575'];
  const rainbow = ['ff6575', 'ffad59', 'ffdb8d', '78df89', '70b8ff', 'c788ff'];
  for (let rarity = 0; rarity < 7; rarity++) {
    const stack = { item: 'sword', count: 1, instanceId: `sword:${rarity}` };
    if (rarity > 0) stack.rarity = rarity;
    g.pack.cells[10 + rarity] = stack;
  }
  const screen = renderPack(g, app);
  for (const [i, color] of [...colors, null].entries()) {
    const hit = hitFor(app, `cell:${10 + i}`);
    const marker = rainbow.map((_, x) => pixel(screen, hit.x + 3 + x, hit.y + 18));
    assert.deepEqual(marker, (color ? Array(6).fill(color) : rainbow).map(c));
  }

  const ancient = hitFor(app, 'cell:16');
  app.px = ancient.x + 5;
  app.py = ancient.y + 5;
  const hovered = renderPack(g, app);
  const expected = new Screen(hovered.w, hovered.h);
  const y = hitFor(app, 'slot0').y - 22;
  text(expected, 'Меч · Древняя', 36, y, 'fff1c8');
  for (let dy = 0; dy < 7; dy++) {
    for (let x = 36; x < 146; x++) {
      assert.equal(pixel(hovered, x, y + dy) === c('fff1c8'), pixel(expected, x, y + dy) === c('fff1c8'));
    }
  }
});

test('Backpack highlights only compatible hands and keeps their actions visible', () => {
  const g = createGame(), app = { mode: 'pack' };
  for (const [item, hand, effect] of [['pickaxe', 'mainHand', 'Добыча камня'], ['axe', 'offHand', 'Рубка деревьев']]) {
    editPack(g, app, 'cell:' + g.pack.cells.findIndex(stack => stack?.item === item));
    const screen = renderPack(g, app);
    const slots = app.hits.filter(hit => hit.id.startsWith('wear:'));
    assert.equal(slots.length, 16);
    assert.deepEqual(slots.filter(hit => pixel(screen, hit.x + 2, hit.y + 3) === c('a4e6cc'))
      .map(hit => hit.id), ['wear:mainHand', 'wear:offHand']);
    editPack(g, app, 'wear:' + hand);
    app.packHint = '';
    const equipped = renderPack(g, app);
    const hit = hitFor(app, 'wear:' + hand);
    const expected = new Screen(hit.w, hit.h);
    text(expected, effect, hit.w / 2, 20, 'a4e6cc', 0.5);
    for (let y = 20; y < 28; y++) for (let x = 0; x < hit.w; x++) {
      assert.equal(pixel(equipped, hit.x + x, hit.y + y) === c('a4e6cc'), pixel(expected, x, y) === c('a4e6cc'));
    }
  }
});
