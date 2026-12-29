import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { isFang, nextFang, fangDescription } from '../game/fang.js';
import { expand } from '../game/backpack.js';
import { bindQuick, syncInventory } from '../game/inventory.js';
import { changeGear } from '../game/gear.js';
import { healthLimit, staminaLimit, walkingRate } from '../game/vitals.js';
import { gloveRate } from '../game/mimic-loot.js';
import { pawOptions, transferPaw } from '../game/paws.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
function scene(species='raccoon') {
  const g = createGame(undefined,species);
  const slots = [];
  for (let i=0;i<7;i++) {
    const blade = nextFang(g);
    const slot = g.pack.cells.indexOf(null);
    g.pack.cells[slot] = blade;
    slots[blade.rarity] = slot;
  }
  return {g,slots};
}

function wear(g,slot,hand='mainHand') {
  const blade = g.pack.cells[slot];
  g.gear = changeGear(g.gear,hand,blade.item);
  g.equippedFangId = blade.instanceId;
  syncInventory(g);
  assert.equal(g.h.fang,blade);
}

test('all tier pairs offer exactly the missing ordinary bonuses in donor order',()=>{
  const {g,slots} = scene();
  for (const from of slots) for (const to of slots) {
    const donor = g.pack.cells[from], target = g.pack.cells[to];
    const existing = new Set(target.properties.map(p=>p.id));
    const options = existing.size ? donor.properties.map(p=>p.id).filter(id=>!existing.has(id)) : [];
    assert.deepEqual(pawOptions(g,from,to),options);
    for (const id of options) for (const replaced of existing) {
      const copy = reload(g);
      const expected = structuredClone(target);
      expected.properties.find(p=>p.id===replaced).id = id;
      assert.ok(transferPaw(copy,from,to,id,replaced));
      assert.ok(isFang(copy.pack.cells[to]));
      assert.deepEqual(copy.pack.cells[to],expected);
      assert.equal(copy.pack.cells[from],null);
      assert.equal(transferPaw(copy,from,to,id,replaced),false);
    }
  }
});

test('chosen bonus survives JSON, donor links clear and quick access to other instances stays intact',()=>{
  const {g,slots} = scene();
  const from = slots[4], to = slots[1], other = slots[5];
  for (const [i,slot] of [[5,from],[6,to],[7,other],[8,from]]) assert.ok(bindQuick(g,i,{slot}));
  wear(g,other);
  g.quickSlot = 5;
  const before = snapshot(g);
  const expected = structuredClone(g.pack);
  expected.quick[5] = expected.quick[8] = null;
  expected.cells[from] = null;
  expected.cells[to].properties = [{id:'stamina',value:5}];
  assert.deepEqual(pawOptions(g,from,to),['walk','stamina','attack']);
  assert.ok(transferPaw(g,from,to,'stamina','hp'));
  assert.equal(g.quickSlot,7);
  for (const world of [g,reload(g)]) {
    assert.deepEqual(world.pack,expected);
    assert.equal(world.h.fang.instanceId,expected.cells[other].instanceId);
    assert.equal(staminaLimit(world.h),5);
    assert.equal(world.fangCount,7);
  }
  assert.equal(before.inventory.cells[to].properties[0].id,'hp');
  assert.ok(before.inventory.cells[from]);
});

for (const [replace,hand] of [['hp','mainHand'],['stamina','offHand']]) {
  test('equipped ancient blade updates '+replace+' limit without losing its power or timers',()=>{
    const {g,slots} = scene();
    const from = slots[5], to = slots[6];
    g.pack.cells[to].favorite = true;
    wear(g,to,hand);
    Object.assign(g.h,{hp:105,stamina:10,maw:1.5});
    const blade = structuredClone(g.h.fang);
    assert.equal(gloveRate(g.h),1);
    assert.ok(transferPaw(g,from,to,'attack',replace));
    for (const world of [g,reload(g)]) {
      const h = world.h;
      assert.equal(h.fang,world.pack.cells[to]);
      assert.equal(h.fang.instanceId,blade.instanceId);
      assert.equal(h.fang.favorite,true);
      assert.equal(h.fangTier,6);
      assert.equal(h.maw,1.5);
      assert.equal(fangDescription(h.fang)[2],fangDescription(blade)[2]);
      assert.equal(h.hp,replace==='hp'?100:105);
      assert.equal(h.hp,healthLimit(h));
      assert.equal(h.stamina,replace==='stamina'?5:10);
      assert.equal(h.stamina,staminaLimit(h));
      assert.equal(gloveRate(h),1.05);
      assert.equal(walkingRate(h,true),1.05);
    }
  });
}

test('invalid choices, protected donors and incompatible pairs leave the entire save untouched',()=>{
  const {g,slots} = scene();
  const from = slots[4], to = slots[1];
  function reject(a,b,source='walk',replace='hp',compatible=false) {
    const before = structuredClone(snapshot(g));
    if (!compatible) assert.deepEqual(pawOptions(g,a,b),[]);
    assert.equal(transferPaw(g,a,b,source,replace),false);
    assert.deepEqual(snapshot(g),before);
  }
  for (const bad of [to,slots[0],0,1,29,-1,30,NaN,1.2,String(from),null]) reject(bad,to);
  for (const bad of [from,slots[0],0,1,29,-1,30,String(to),undefined]) reject(from,bad);
  reject(slots[3],slots[6]);
  reject(from,to,'hunger','hp',true);
  reject(from,to,'walk','maw',true);
  reject(from,slots[6],'walk','hp',true);
  const donor = g.pack.cells[from];
  donor.favorite = true;
  reject(from,to);
  delete donor.favorite;
  const id = donor.instanceId;
  donor.instanceId = g.pack.cells[to].instanceId;
  reject(from,to);
  donor.instanceId = id;
  donor.properties[0].value = 50;
  reject(from,to);
  donor.properties[0].value = 5;
  donor.properties[0].id = ['walk'];
  reject(from,to);
  donor.properties[0].id = 'walk';
  wear(g,from,'offHand');
  reject(from,to);
  const fox = scene('fox').g;
  assert.deepEqual(pawOptions(fox,from,to),[]);
  assert.equal(transferPaw(fox,from,to,'walk','hp'),false);
});

test('two legendary instances on separate pages can trade a bonus without refilling HP',()=>{
  const {g,slots} = scene();
  g.pack = expand(g.pack);
  const to = slots[4];
  g.pack.cells[59] = Array.from({length:7},()=>nextFang(g)).find(c=>c.rarity===4);
  wear(g,to);
  g.h.hp = 72;
  g.h.hungerCooldown = 2;
  assert.deepEqual(pawOptions(g,59,to),['hp']);
  assert.ok(transferPaw(g,59,to,'hp','walk'));
  const loaded = reload(g);
  assert.equal(loaded.pack.cells.length,60);
  assert.equal(loaded.pack.cells[59],null);
  assert.equal(loaded.h.fangTier,4);
  assert.equal(loaded.h.hungerCooldown,2);
  assert.equal(loaded.h.hp,72);
  assert.equal(healthLimit(loaded.h),105);
  assert.equal(walkingRate(loaded.h,true),1);
});
