import test from 'node:test';
import assert from 'node:assert/strict';
import { rates } from '../game/encounter-rates.js';
import { gearItems, changeGear, restoreGear } from '../game/gear.js';
import { huntGear } from '../game/hunt-gear.js';
import { addStock, removeStock, stockCount, packSection, itemName } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { width } from '../game/type.js';
import { healthLimit, manaLimit, staminaLimit, walkingRate, savedHealth } from '../game/vitals.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const limits = h => [healthLimit(h), manaLimit(h), staminaLimit(h)];
const reserves = h => [h.hp, h.mana, h.stamina];
function equip(g, item, slot = huntGear[item].slots[0]) {
  const app = {};
  if (!stockCount(g,item)) assert.equal(addStock(g,item,1),1,item);
  editPack(g,app,'cell:' + g.pack.cells.findIndex(c => c?.item === item));
  assert.equal(editPack(g,app,'wear:' + slot),true,item);
  assert.equal(app.packHint,gearItems[item].name+' · '+gearItems[item].effect);
  return app.packHint;
}

test('47 species trophies and 8 crafts have unique names, effects and wearable slots', () => {
  const expected = Object.entries(rates).flatMap(([zone,{weights}]) =>
    ['hunt-'+zone, ...Object.keys(weights).filter(id => id !== 'mimic').map(id => 'trophy-'+id)]);
  assert.deepEqual(Object.keys(huntGear).sort(),expected.sort());
  assert.equal(new Set(Object.values(huntGear).map(j => j.name)).size,55);
  assert.equal(new Set(Object.values(huntGear).map(j => j.effect)).size,55);
  const g = createGame();
  for (const [item,jewel] of Object.entries(huntGear)) {
    assert.equal(itemName(item),jewel.name);
    assert.equal(packSection(item),'equipment');
    assert.deepEqual(changeGear({},'mainHand',item),{});
    const {hp=0,mana=0,stamina=0,walk=0,unhurt=0} = jewel.bonuses;
    for (const slot of jewel.slots) {
      const hint = equip(g,item,slot);
      assert.ok(width(hint) <= 265,hint);
      assert.deepEqual(g.gear,{[slot]:item});
      assert.deepEqual(limits(g.h),[100+hp,5+mana,5+stamina]);
      assert.deepEqual(reserves(g.h),[100,5,5]);
      assert.equal(walkingRate(g.h,true),1+(walk+(hp ? 0 : unhurt))/100);
      assert.equal(stockCount(g,item),1);
    }
    assert.ok(editPack(g,{},'wear:'+jewel.slots.at(-1)));
    assert.deepEqual(limits(g.h),[100,5,5]);
    assert.equal(walkingRate(g.h,true),1);
    removeStock(g,item,1);
  }
});

test('conditional movement tracks current HP, mana and stamina without reslotting or boosting jumps', () => {
  const g = createGame(), h = g.h;
  equip(g,'trophy-leech');
  equip(g,'trophy-jelly');
  equip(g,'trophy-scorpion');
  equip(g,'trophy-dragonfly','accessory2');
  equip(g,'hunt-valley','accessory3');
  assert.equal(healthLimit(h),118);
  h.hp = 118;
  assert.equal(walkingRate(h,true),1.08);
  h.hp = 59.01;
  assert.equal(walkingRate(h,true),1.03);
  h.hp = 59;
  assert.equal(walkingRate(h,true),1.09);
  h.stamina = 0;
  assert.equal(walkingRate(h,true),1.16);
  h.mana = 0;
  assert.equal(walkingRate(h,true),1.22);
  assert.equal(walkingRate(h,false),1);
  h.mana = h.stamina = 1;
  assert.equal(walkingRate(h,true),1.09);
});

test('a wounded hunter actually walks faster on the valley floor', () => {
  const g = createGame();
  equip(g,'trophy-leech');
  for (const hp of [53,52,53]) {
    g.h.hp = hp;
    for (let i=0; i<20; i++) tick(g,STEP,{right:true});
    assert.equal(g.h.vx,hp === 52 ? 148.4 : 140);
  }
});

for (const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('mixed gear reloads without refilling and loses its bonus with the last owned copy in '+(spec?'v7':'valley'), () => {
    const g = createGame(undefined,'fox',spec);
    equip(g,'trophy-cursed-knight');
    equip(g,'hunt-depths','ring2');
    equip(g,'gearR114','amulet');
    equip(g,'trophy-crystal-crab');
    assert.deepEqual(limits(g.h),[143,13,9]);
    Object.assign(g.h,{hp:141.5,mana:11,stamina:8});
    const save = JSON.parse(JSON.stringify(snapshot(g)));
    assert.equal(savedHealth({...save,hp:144}),null);
    const loaded = createGame(save);
    assert.ok(loaded.used);
    assert.deepEqual(loaded.gear,g.gear);
    assert.deepEqual(reserves(loaded.h),[141.5,11,8]);
    const item = 'trophy-crystal-crab';
    assert.equal(addStock(loaded,item,1),1);
    removeStock(loaded,item,1);
    assert.equal(loaded.gear.accessory1,item);
    removeStock(loaded,item,1);
    assert.equal(loaded.gear.accessory1,undefined);
    assert.deepEqual(reserves(loaded.h),[130,9,8]);
    equip(loaded,item);
    assert.deepEqual(reserves(loaded.h),[130,9,8]);
    save.inventory.cells = save.inventory.cells.map(c => c?.item === item ? null : c);
    const missing = createGame(save);
    assert.ok(missing.used);
    assert.equal(missing.gear.accessory1,undefined);
    assert.deepEqual(reserves(missing.h),[130,9,8]);
  });
}

test('a duplicate trophy or one in an incompatible slot cannot inflate saved HP', () => {
  const item = 'trophy-crystal-crab';
  const gear = {accessory1:item, accessory2:item, ring1:item};
  assert.deepEqual(restoreGear(gear),{accessory1:item});
  assert.equal(savedHealth({hpUnit:'hp',hp:114,gear}),null);
});
