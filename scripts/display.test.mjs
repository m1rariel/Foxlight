import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { compatibleDisplay, putDisplay, takeDisplay, restoreDisplay } from '../game/display.js';

const stack = (item = 'sword', id = 'starter:' + item) => ({item, count:1, instanceId:id});
function setup(item = 'rack') {
  const g = createGame();
  const decor = {x:0, y:128, item};
  g.decor = [decor];
  return {g, decor, slot:g.pack.cells.findIndex(cell => cell?.item === 'sword')};
}

for (const kind of ['rack', 'mannequin']) test(kind + ': transfers one existing item and returns it without duplication', () => {
  const {g, decor, slot} = setup(kind);
  const before = structuredClone(g.pack.cells[slot]);
  const count = () => g.pack.cells.filter(cell => cell?.instanceId === before.instanceId).length + Number(decor.display?.instanceId === before.instanceId);
  assert.equal(count(), 1);
  assert.equal(putDisplay(g, decor, slot), true);
  assert.deepEqual(decor.display, before);
  assert.equal(g.pack.cells[slot], null);
  assert.equal(count(), 1);
  assert.equal(putDisplay(g, decor, slot), false);
  assert.equal(g.pack.quick.some(ref => ref?.slot === slot), false);
  assert.equal(takeDisplay(g, decor), true);
  assert.deepEqual(g.pack.cells[slot], before);
  assert.equal(decor.display, undefined);
  assert.equal(takeDisplay(g, decor), false);
  assert.equal(count(), 1);
});

test('available hand equipment fits mannequins and tools fit racks; materials do not', () => {
  for (const kind of ['rack', 'mannequin']) {
    for (const item of ['sword','axe','pickaxe']) assert.equal(compatibleDisplay(kind, stack(item)), true);
    for (const item of ['seeds','stone','head','helmet','apple','rack']) assert.equal(compatibleDisplay(kind, stack(item)), false);
  }
  assert.equal(compatibleDisplay('chair', stack()), false);
  for (const value of [null, [], {}, {item:'sword',count:1}, {...stack(),count:2}, {...stack(),item:['sword']}, {...stack(),instanceId:''}, {...stack(),instanceId:'a'.repeat(97)}])
    assert.equal(compatibleDisplay('rack', value), false);
});

test('worn items cannot be displayed; invalid slots, foreign decor and occupied displays are atomic', () => {
  const {g, decor, slot} = setup();
  for (const hand of ['mainHand', 'offHand']) {
    g.gear = {[hand]:'sword'};
    const before = JSON.stringify(g.pack);
    assert.equal(putDisplay(g, decor, slot), false);
    assert.equal(JSON.stringify(g.pack), before);
  }
  g.gear = {};
  for (const bad of [-1, 10000, '0', NaN, null]) assert.equal(putDisplay(g, decor, bad), false);
  assert.equal(putDisplay(g, {...decor}, slot), false);
  decor.display = stack('axe');
  const before = JSON.stringify([g.pack, decor]);
  assert.equal(putDisplay(g, decor, slot), false);
  assert.equal(JSON.stringify([g.pack, decor]), before);
});

test('a full backpack retains the displayed instance unchanged until a cell is free', () => {
  const {g, decor, slot} = setup();
  assert.equal(putDisplay(g, decor, slot), true);
  g.pack.cells = g.pack.cells.map((cell, i) => cell ?? {item:'stone',count:999});
  const before = JSON.stringify([g.pack, decor]);
  assert.equal(takeDisplay(g, decor), false);
  assert.equal(JSON.stringify([g.pack, decor]), before);
  g.pack.cells[0] = null;
  assert.equal(takeDisplay(g, decor), true);
  assert.equal(g.pack.cells[0].instanceId, 'starter:sword');
});

test('instance metadata and favorites survive transfers and restore without shared property arrays', () => {
  const {g, decor, slot} = setup();
  const original = {...stack('sword','unique:17'),rarity:3,properties:[{id:'damage',value:12}],flags:{identified:true},favorite:true};
  g.pack.cells[slot] = original;
  assert.equal(putDisplay(g, decor, slot), true);
  assert.deepEqual(decor.display, original);
  assert.notEqual(decor.display, original);
  assert.notEqual(decor.display.properties, original.properties);
  const seen = new Set();
  const restored = restoreDisplay(JSON.parse(JSON.stringify(decor.display)), decor.item, seen);
  assert.deepEqual(restored, original);
  assert.ok(seen.has('unique:17'));
  assert.equal(restoreDisplay(original, 'mannequin', seen), null);
  assert.equal(takeDisplay(g, decor), true);
  assert.deepEqual(g.pack.cells[slot], original);
});

test('duplicate instance IDs in backpack or other displays cannot move or multiply', () => {
  const {g, decor, slot} = setup();
  g.pack.cells[29] = stack();
  assert.equal(putDisplay(g, decor, slot), false);
  g.pack.cells[29] = null;
  const other = {item:'mannequin',display:stack()};
  g.decor.push(other);
  assert.equal(putDisplay(g, decor, slot), false);
  decor.display = stack();
  assert.equal(takeDisplay(g, decor), false);
  delete other.display;
  assert.equal(takeDisplay(g, decor), false, 'backpack already owns this ID');
});

test('restore validates compatibility before reserving IDs and does not mutate saved stacks', () => {
  const seen = new Set(['pack:item']);
  for (const raw of [null, {}, {...stack(),count:2}, stack('seeds'), stack('sword','pack:item')])
    assert.equal(restoreDisplay(raw, 'rack', seen), null);
  assert.deepEqual([...seen], ['pack:item']);
  const raw = {...stack(),properties:[{id:'damage',value:12},{id:'bad',value:Infinity}],extra:'ignored'};
  const before = structuredClone(raw);
  assert.deepEqual(restoreDisplay(raw, 'rack', seen), {...stack(),properties:[{id:'damage',value:12}]});
  assert.deepEqual(raw, before);
});

test('inventory saves do not recreate a starter sword while its instance is displayed', () => {
  const {g, decor, slot} = setup();
  assert.equal(putDisplay(g, decor, slot), true);
  const saved = JSON.parse(JSON.stringify(snapshot(g)));
  assert.equal(saved.inventory.version, 3);
  const loaded = createGame(saved);
  assert.equal(loaded.pack.cells.some(cell => cell?.item === 'sword'), false);
  const seen = new Set(loaded.pack.cells.filter(Boolean).map(cell => cell.instanceId).filter(Boolean));
  const restored = restoreDisplay(JSON.parse(JSON.stringify(decor.display)), 'rack', seen);
  assert.ok(restored);
  loaded.decor = [{...decor,display:restored}];
  assert.equal(takeDisplay(loaded, loaded.decor[0]), true);
  assert.equal(loaded.pack.cells.filter(cell => cell?.instanceId === 'starter:sword').length, 1);
});

test('taking an incomplete trophy cannot make the backpack unreadable',()=>{
  const {g,decor}=setup('mannequin');
  decor.display=stack('fangBlade','fang:0');
  const loaded=createGame(snapshot(g));
  assert.ok(loaded.used);
  assert.deepEqual(loaded.decor[0].display,decor.display);
  const before=snapshot(loaded);
  assert.equal(takeDisplay(loaded,loaded.decor[0]),false);
  assert.deepEqual(snapshot(loaded),before);
  const after=createGame(snapshot(loaded));
  assert.ok(after.used);
  assert.deepEqual(after.decor[0].display,decor.display);
});
