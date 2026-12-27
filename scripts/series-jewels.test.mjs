import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { series } from '../game/series.js';
import { healthLimit, manaLimit, staminaLimit, walkingRate, syncRingBonuses, savedHealth } from '../game/vitals.js';

function wear(g,slot,item) {
  const app={};
  if (item) {
    if (!g.pack.cells.some(c=>c?.item===item)) assert.equal(addStock(g,item,1),1);
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  }
  assert.ok(editPack(g,app,'wear:'+slot),item ?? slot);
}
const limits=h=>[healthLimit(h),manaLimit(h),staminaLimit(h),walkingRate(h,true)];
const reserves=h=>[h.hp,h.mana,h.stamina];

test('R109–123 stack distinct capacities, clamp on replacement and never refill on equip',()=>{
  const g=createGame(),h=g.h;
  wear(g,'ring1','heartRing');
  wear(g,'ring2','gearR110');
  wear(g,'amulet','gearR115');
  wear(g,'accessory1','beaconLens');
  wear(g,'accessory2','gearR119');
  wear(g,'accessory3','gearR121');
  assert.deepEqual(limits(h),[110,17,7,1]);
  assert.deepEqual(reserves(h),[100,5,5]);
  Object.assign(h,{hp:110,mana:17,stamina:7});
  wear(g,'amulet','gearR116');
  wear(g,'ring1','trailRing');
  assert.deepEqual(limits(h),[105,15,14,1]);
  assert.deepEqual(reserves(h),[105,15,7]);
  h.stamina=14;
  wear(g,'ring2');
  wear(g,'accessory3');
  assert.deepEqual(reserves(h),[105,10,12]);
  wear(g,'ring2','gearR110');
  wear(g,'accessory3','gearR121');
  syncRingBonuses(g);
  assert.deepEqual(reserves(h),[105,10,12]);
  assert.deepEqual(limits(h),[105,15,14,1]);
});

test('R113, R118 and ribbon add only on foot, repeated ring counts once',()=>{
  const g=createGame();
  wear(g,'ring1','gearR113');
  wear(g,'amulet','gearR118');
  wear(g,'accessory1','ribbon');
  assert.equal(walkingRate(g.h,false),1);
  assert.equal(walkingRate(g.h,true),1.15);
  g.gear.ring2='gearR113';
  syncRingBonuses(g);
  assert.equal(walkingRate(g.h,true),1.15);
  const loaded=createGame(snapshot(g));
  assert.ok(loaded.used);
  assert.equal(loaded.gear.ring2,undefined);
  assert.equal(walkingRate(loaded.h,true),1.15);
  wear(loaded,'amulet');
  assert.equal(walkingRate(loaded.h,true),1.1);
});

test('R112, R117 and R122 supply defense without changing reserves or walk speed',()=>{
  const g=createGame();
  for (const [slot,item] of [['ring2','gearR112'],['amulet','gearR117'],['accessory3','gearR122']]) {
    wear(g,slot,item);
    assert.equal(series[item].defense,1);
  }
  const loaded=createGame(snapshot(g));
  assert.ok(loaded.used);
  assert.deepEqual(loaded.gear,g.gear);
  assert.deepEqual(limits(loaded.h),[100,5,5,1]);
});

for (const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('series bonuses restore HP, spent reserves and recovery timers in v'+(spec?2:1),()=>{
    const g=createGame(undefined,'fox',spec);
    wear(g,'ring1','gearR110');
    wear(g,'ring2','trailRing');
    wear(g,'amulet','gearR114');
    wear(g,'accessory1','gearR119');
    wear(g,'accessory2','gearR121');
    wear(g,'accessory3','beaconLens');
    Object.assign(g.h,{hp:120,soupTime:45,mana:14,stamina:11,manaRecovery:3,staminaRecovery:-.4});
    const save=JSON.parse(JSON.stringify(snapshot(g)));
    const loaded=createGame(save);
    assert.ok(loaded.used);
    assert.deepEqual(limits(loaded.h),[120,15,12,1]);
    assert.deepEqual(reserves(loaded.h),[120,14,11]);
    assert.equal(loaded.h.manaRecovery,3);
    assert.equal(loaded.h.staminaRecovery,-.4);
    assert.equal(savedHealth({...save,hp:121}),null);
    wear(loaded,'amulet');
    wear(loaded,'amulet','gearR114');
    assert.equal(loaded.h.hp,115);
    save.inventory.cells=save.inventory.cells.map(c=>c?.item.startsWith('gearR')?null:c);
    const stripped=createGame(save);
    assert.ok(stripped.used);
    assert.deepEqual(stripped.gear,{ring2:'trailRing',accessory3:'beaconLens'});
    assert.deepEqual(reserves(stripped.h),[110,10,10]);
    assert.equal(stripped.h.manaRecovery,0);
    assert.equal(stripped.h.staminaRecovery,0);
  });
}

test('duplicate, incompatible or legacy slots cannot inflate saved HP',()=>{
  const gear={accessory1:'gearR119',accessory2:'gearR119',ring1:'gearR114'};
  assert.equal(savedHealth({hpUnit:'hp',hp:110,gear}),null);
  assert.equal(savedHealth({hp:5.25,gear}),null);
});
