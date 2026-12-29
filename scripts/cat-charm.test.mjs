import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock, stockCount, itemName, itemSection, readableInventory, toolFor } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { workshopIcons } from '../game/workshop-art.js';
import { workshopRecipes } from '../game/workshop.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function selected(g) {
  const app = {};
  const slot = g.pack.cells.findIndex(c => c?.item === 'catCharm');
  editPack(g, app, 'cell:' + slot);
  return app;
}

for (const spec of [undefined, {seed:42,size:'small',generatorVersion:8}]) {
  test('cat charm restores one life from the pack and survives reload v' + (spec?.generatorVersion ?? 1), () => {
    let g = createGame(undefined, 'cat', spec);
    g.lives = 0;
    assert.equal(addStock(g, 'catCharm', 2), 2);
    g = reload(g);
    assert.equal(readableInventory(snapshot(g)), true);
    assert.equal(stockCount(g, 'catCharm'), 2);
    const app = selected(g);
    assert.equal(editPack(g, app, 'consume'), true);
    assert.equal(g.lives, 1);
    assert.equal(stockCount(g, 'catCharm'), 1);
    assert.equal(editPack(g, app, 'consume'), false);
    g = reload(g);
    assert.equal(g.lives, 1);
    assert.equal(stockCount(g, 'catCharm'), 1);
    g.lives = 8;
    assert.equal(editPack(g, selected(g), 'consume'), true);
    assert.equal(g.lives, 9);
    assert.equal(stockCount(reload(g), 'catCharm'), 0);
  });
}

test('full reserve and other species keep the charm', () => {
  for (const species of ['cat', 'fox', 'rabbit']) {
    const g = createGame(undefined, species);
    if (species !== 'cat') g.lives = 0;
    const lives = g.lives;
    addStock(g, 'catCharm', 1);
    assert.equal(editPack(g, selected(g), 'consume'), false);
    assert.equal(g.lives, lives);
    assert.equal(stockCount(g, 'catCharm'), 1);
  }
});

test('charm rejects secondary use, death, respawn and invalid selections', () => {
  for (const reason of ['secondary', 'dead', 'respawn', 'chest', 'stale', 'empty']) {
    const g = createGame(undefined, 'cat');
    g.lives = 3;
    addStock(g, 'catCharm', 1);
    const app = selected(g);
    if (reason === 'dead') g.h.hp = 0;
    if (reason === 'respawn') g.respawn = 1;
    if (reason === 'chest') app.packSelection.chestId = 'foreign';
    if (reason === 'stale') app.packSelection.slot = g.pack.cells.findIndex(c => c?.item === 'sword');
    if (reason === 'empty') app.packSelection = null;
    assert.equal(editPack(g, app, 'consume', reason === 'secondary'), false, reason);
    assert.equal(g.lives, 3, reason);
    assert.equal(stockCount(g, 'catCharm'), 1, reason);
  }
});

test('cat charm has an original icon and no crafting or quick action', () => {
  assert.equal(itemName('catCharm'), 'Кошачий оберег');
  assert.equal(itemSection('catCharm'), 'materials');
  assert.equal(toolFor('catCharm'), null);
  assert.equal(workshopRecipes.some(r => r.output.item === 'catCharm'), false);
  const icon = workshopIcons.catCharm;
  assert.equal(icon.length, 14);
  assert.ok(icon.every(row => row.length === 14));
  assert.equal(Object.entries(workshopIcons).some(([id, rows]) => id !== 'catCharm' && rows.join('') === icon.join('')), false);
});
