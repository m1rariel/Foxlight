import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, surface, c } from '../game/art.js';
import { packItem } from '../game/item-art.js';
import { recipeSilhouette } from '../game/discovery-art.js';
import { MAX_STACK } from '../game/backpack.js';
import { CHEST_SIZE } from '../game/chests.js';
import { stackName } from '../game/inventory.js';
import { createGame } from '../game/world.js';
import { hud } from '../game/ui.js';
import { locateRecipe } from '../game/recipe-book.js';
import { text, width } from '../game/type.js';

const items = [
  'healingPotion', 'clarityPotion', 'staminaPotion', 'defensePotion', 'windPotion',
  'soup', 'bakedApple', 'stew', 'berryPie', 'mintSalad',
  'floor', 'wall', 'window', 'door', 'ladder', 'slope', 'bed', 'table', 'chair',
  'wardrobe', 'shelf', 'frame', 'carpet', 'curtains', 'lamp', 'torch', 'fence',
  'gate', 'roof', 'paving', 'sign', 'bench', 'lantern', 'campfire', 'flowerBox', 'vane',
];
const icon = item => surface(14, 14, b => packItem(b, 7, 7, item));

test('R124–159 have distinct silhouettes even before unlocking the recipes', () => {
  const masks = new Map();
  for (const item of items) {
    packItem({ stamp(x, y, rows, palette) {
      assert.deepEqual([x, y, rows.length], [3, 3, 14], item);
      for (const row of rows) {
        assert.equal(row.length, 14, item);
        for (const key of row) if (key !== '.') assert.match(palette[key], /^[0-9a-f]{6}$/i, item);
      }
    } }, 10, 10, item);
    const pixels = icon(item).data;
    assert.ok(new Set(pixels.filter(Boolean)).size >= 3, item);
    const shadow = surface(32, 32, b => recipeSilhouette(b, 16, 16, item));
    const key = shadow.data.join();
    assert.ok(!masks.has(key), item + ' duplicates ' + masks.get(key));
    masks.set(key, item);
    for (const [i, p] of shadow.data.entries()) {
      const x = Math.floor(i % 32 / 2) - 1, y = Math.floor(i / 64) - 1;
      const filled = x >= 0 && x < 14 && y >= 0 && y < 14 && pixels[y * 14 + x];
      assert.equal(p, filled ? c('493b50') : 0, item);
    }
  }
  assert.equal(masks.size, 36);
});

function checkPixels(screen, expected, left, top, label) {
  for (const [i, p] of expected.data.entries()) if (p) {
    const x = left + i % expected.w, y = top + Math.floor(i / expected.w);
    assert.equal(screen.data[y * screen.w + x], p, label + ' at ' + [x, y]);
  }
}

test('R124–159 fit the backpack and chest with counts and a named hover hint', () => {
  const g = createGame(), b = new Screen();
  const app = { mode: 'pack', px: -1, py: -1 };
  const slots = Array(CHEST_SIZE).fill(null);
  g.chests = [{ id: 1, x: g.h.x, y: g.h.y, slots }];
  g.pack.quick.fill(null);
  const digits = surface(25, 22, s => text(s, MAX_STACK, 23, 13, 'fff1c8', 1));
  for (const item of items) {
    const stack = { item, count: MAX_STACK };
    g.pack.cells[0] = slots[0] = stack;
    Object.assign(app, { chestOpen: false, px: -1, py: -1 });
    b.data.fill(0);
    hud(b, g, 0, app);
    const cell = app.hits.find(h => h.id === 'cell:0');
    checkPixels(b, digits, cell.x, cell.y, item);
    g.pack.cells[0] = { item, count: 1 };
    b.data.fill(0);
    hud(b, g, 0, app);
    checkPixels(b, icon(item), cell.x + 4, cell.y + 4, item);

    app.chestOpen = true;
    hud(b, g, 0, app);
    const take = app.hits.find(h => h.id === 'take:0');
    Object.assign(app, { px: take.x + 5, py: take.y + 5 });
    b.data.fill(0);
    hud(b, g, 0, app);
    checkPixels(b, icon(item), take.x + 6, take.y + 2, item);
    assert.notEqual(stackName(stack), item);
    const label = stackName(stack) + ' · ' + MAX_STACK + ' шт.';
    assert.ok(width(label) <= 221, label);
    const hint = surface(221, 10, s => text(s, label, 0, 0, 'fff1c8'));
    checkPixels(b, hint, take.x, take.y + 154, item);
  }
});

test('R124–159 show the matching backpack sprite at 3× in the recipe book', () => {
  const g = createGame(), b = new Screen(512, 288);
  const app = { mode: 'pack', chestOpen: true, chestCraft: true, recipeFilter: 'all', px: -1, py: -1 };
  for (const [index, item] of items.entries()) {
    const id = 'R' + (124 + index);
    g.knownRecipes.add(id);
    locateRecipe(g, app, id);
    assert.equal(app.recipeId, id);
    b.data.fill(0);
    hud(b, g, 0, app);
    const enlarged = surface(42, 42, s => {
      for (const [i, pixel] of icon(item).data.entries()) {
        if (pixel) s.r(i % 14 * 3, Math.floor(i / 14) * 3, 3, 3, pixel);
      }
    });
    // The book is inset by 8 px. Its portrait is centred at (338, 87).
    checkPixels(b, enlarged, 8 + 338 - 21, 8 + 87 - 21, id + ' ' + item);
  }
});
