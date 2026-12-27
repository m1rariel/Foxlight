import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../game/world.js';
import {addStock, stockCount} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {gearItems, changeGear, restoreGear} from '../game/gear.js';
import {manaLimit, vitalLimit, syncRingBonuses, recoverMana, loadAbilityReserves, restoreVitals} from '../game/vitals.js';
import {contactFluid} from '../game/water.js';
import {LEVEL_THRESHOLDS} from '../game/professions.js';
import {payForSpell} from '../game/combat-spells.js';
import {discoverMaterial, learnRecipe, recipeHint} from '../game/recipe-discovery.js';
import {makeFixture} from '../game/craft.js';
import {workshopRecipes} from '../game/workshop.js';

function own(g,item) {assert.equal(addStock(g,item,1),1);return g.pack.cells.findIndex(c=>c?.item===item);}
function equip(g,item,slot) {
  const app={};editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.ok(editPack(g,app,'wear:'+slot));return app;
}
function equipped() {
  const g=createGame();own(g,'ribbon');own(g,'beaconLens');
  equip(g,'ribbon','accessory1');equip(g,'beaconLens','accessory2');return g;
}

test('R123 is discovered from cloth, R120 requires exploration and has an explicit hint',()=>{
  const g=createGame();
  for(const item of ['lens','silver','cobalt'])own(g,item);
  assert.equal(g.knownRecipes.has('R120'),false);
  own(g,'cloth');discoverMaterial(g,'cloth');
  assert.ok(g.knownRecipes.has('R123'));
  assert.equal(g.knownRecipes.has('R120'),false);
  assert.match(recipeHint('R120'),/линзу у горящего маяка/);
  assert.ok(learnRecipe(g,'R120'));
});

test('both confirmed accessories craft at a jeweler with exact costs',()=>{
  const g=createGame();g.stations.push({item:'jeweler',x:280,y:208});
  for(const [id,item,costs] of [['R120','beaconLens',{cloth:1,lens:1}],['R123','ribbon',{cloth:1,cobalt:1}]]) {
    const recipe=workshopRecipes.find(r=>r.id===id);
    assert.deepEqual(recipe.inputs,Object.entries(costs).map(([item,count])=>({item,count})));
    assert.deepEqual(recipe.output,{item,count:1});
    for(const [input,n] of Object.entries(costs))assert.equal(addStock(g,input,n),n);
    g.knownRecipes.add(id);
    assert.ok(makeFixture(g,item));assert.equal(stockCount(g,item),1);
    for(const input of Object.keys(costs))assert.equal(stockCount(g,input),0);
  }
});

test('accessories use all three accessory slots, reject other slots and never duplicate',()=>{
  for(const item of ['ribbon','beaconLens']) {
    assert.deepEqual(gearItems[item].slots,['accessory1','accessory2','accessory3']);
    for(const slot of gearItems[item].slots)assert.deepEqual(changeGear({},slot,item),{[slot]:item});
    const gear={accessory1:item};
    for(const slot of ['ring1','amulet','mainHand','head'])assert.equal(changeGear(gear,slot,item),gear);
    assert.deepEqual(changeGear(gear,'accessory3',item),{accessory3:item});
    assert.deepEqual(restoreGear({accessory3:item,accessory1:item}),{accessory1:item});
  }
});

test('B equips two owned accessories independently, without refilling mana',()=>{
  const g=equipped();assert.ok(g.h.ribbon);assert.ok(g.h.beaconLens);
  assert.equal(manaLimit(g.h),10);assert.equal(vitalLimit(g.h,'mana'),10);assert.equal(g.h.mana,5);
  assert.ok(editPack(g,{},'wear:accessory1'));
  assert.equal(g.h.ribbon,undefined);assert.ok(g.h.beaconLens);
  g.h.mana=10;assert.ok(editPack(g,{},'wear:accessory2'));
  assert.equal(g.h.mana,5);assert.equal(manaLimit(g.h),5);
  const app={packSelection:{item:'beaconLens',slot:29}};
  assert.equal(editPack(g,app,'wear:accessory3'),false);
  assert.equal(g.h.beaconLens,undefined);
});

test('mana regeneration, reserve loading and meals/rest respect the lens cap',()=>{
  const g=equipped(),h=g.h;
  h.mana=8;h.manaRecovery=4;
  recoverMana(h,1);assert.equal(h.mana,9);assert.equal(h.manaRecovery,0);
  recoverMana(h,5);assert.equal(h.mana,10);assert.equal(h.manaRecovery,0);
  loadAbilityReserves(h,{mana:9,manaRecovery:4});
  assert.equal(h.mana,9);assert.equal(h.manaRecovery,4);
  loadAbilityReserves(h,{mana:99});assert.equal(h.mana,10);
  h.mana=1;restoreVitals(h);assert.equal(h.mana,10);
});

test('dew and magic profession refund preserve mana above five and clamp at the equipped cap',()=>{
  const g=equipped(),h=g.h;
  h.mana=1;g.water={cells:new Map([[Math.floor(h.x/16)*16+','+Math.floor((h.y-6)/16)*16,[0,0,'dew']]])};
  contactFluid(g,.1);assert.equal(h.mana,10);
  g.professions.magic.xp=LEVEL_THRESHOLDS[4];g.magicCycle=2;h.mana=10;
  assert.ok(payForSpell(g,2));assert.equal(h.mana,9);
  g.magicCycle=2;assert.ok(payForSpell(g,0));assert.equal(h.mana,10);
});

test('lost ownership clears accessory effects and excess mana without removing other equipment',()=>{
  const g=equipped();g.h.mana=10;
  g.pack.cells[g.pack.cells.findIndex(c=>c?.item==='beaconLens')]=null;
  syncRingBonuses(g);
  assert.equal(g.h.beaconLens,undefined);assert.equal(g.h.mana,5);
  assert.equal(g.gear.accessory2,undefined);assert.ok(g.h.ribbon);
  assert.deepEqual(g.gear,{accessory1:'ribbon'});
});
