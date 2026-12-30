import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { makeFixture, RECIPES } from '../game/craft.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { locateRecipe } from '../game/recipe-book.js';
import { gearItems } from '../game/gear.js';
import { editPack } from '../game/pack-controls.js';
import { addStock, itemName, removeStock, stockCount } from '../game/inventory.js';
import { deposit } from '../game/chest-transfer.js';
import { armorPoints } from '../game/armor.js';
import { healthLimit, manaLimit, staminaLimit, walkingRate } from '../game/vitals.js';
import { gloveRate } from '../game/mimic-loot.js';
import { applyCondition, tickConditions } from '../game/conditions.js';
import { tickBreath } from '../game/breath.js';
import { treasureById, treasureRows, treasurePairs, activeTreasurePairs } from '../game/treasure-table.js';
import { treasureRoll, takeTreasure } from '../game/treasure.js';

const fresh=()=>createGame(undefined,'fox',{seed:42,generatorVersion:9,size:'small'});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const pools=h=>[h.hp,h.mana,h.stamina];
function equip(g,...items){
  for(const item of items){
    if(!stockCount(g,item))assert.equal(addStock(g,item,1),1);
    const app={mode:'pack'},slot=gearItems[item].slots.find(s=>!g.gear[s]);
    assert.ok(slot,item);
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.equal(editPack(g,app,'wear:'+slot),true,app.packHint);
    assert.equal(g.gear[slot],item);
  }
  return g;
}

test('#573 · every component is exclusive, discovered, spent at the correct station and equippable after crafting',()=>{
  const recipes=RECIPES;
  for(const row of treasureRows){
    const {item,part,recipe,costs,gear}=row;
    const g=fresh(),site={x:248,y:208};
    assert.equal(itemName(part),row.material);
    assert.equal(itemName(item),gear.name);
    assert.ok(!gear.effect.includes('undefined'));
    assert.equal(recipes.some(r=>r.output.item===part),false);
    assert.deepEqual(recipes.filter(r=>r.inputs.some(c=>c.item===part)).map(r=>r.id),[recipe]);
    assert.deepEqual(recipes.filter(r=>r.output.item===item).map(r=>r.id),[recipe]);
    assert.ok(recipeHint(recipe).includes(row.material));
    assert.ok(!g.knownRecipes.has(recipe));
    Object.assign(g.h,{x:264,y:208,grounded:true});
    g.chests=[{id:1,x:280,y:208,slots:Array(40).fill(null)}];
    assert.equal(addStock(g,part,1),1);
    assert.ok(g.newRecipes.has(recipe));
    assert.equal(deposit(g,g.chests[0],part),1);
    for(const [id,n] of Object.entries(costs))assert.equal(addStock(g,id,n),n);
    assert.equal(makeFixture(g,item,1,recipe),false);
    assert.equal(g.chests[0].slots[0].item,part);
    if(row.station==='workbench')g.workbenches=[site];
    else g.stations=[{...site,item:row.station}];
    const book={};
    editPack(g,book,'craft');
    locateRecipe(g,book,recipe);
    editPack(g,book,'recipe:'+recipe);
    assert.ok(editPack(g,book,'make:'+recipe),recipe);
    assert.equal(g.chests[0].slots[0],null);
    assert.equal(stockCount(g,part),0);
    for(const id of Object.keys(costs))assert.equal(stockCount(g,id),0,recipe+' '+id);
    assert.equal(stockCount(g,item),1);
    assert.equal(makeFixture(g,item,1,recipe),false);
    const before=pools(g.h);
    equip(g,item);
    const copy=reload(g);
    assert.ok(copy.knownRecipes.has(recipe));
    assert.ok(Object.values(copy.gear).includes(item),item);
    assert.deepEqual(pools(copy.h),before);
    for(const [key,n] of Object.entries(gear.bonuses))assert.equal(copy.h.jewels[key],n,item);
    assert.equal(armorPoints(copy),gear.bonuses.ward??0);
    assert.equal(healthLimit(copy.h),100+(gear.bonuses.hp??0));
    assert.equal(manaLimit(copy.h),5+(gear.bonuses.mana??0));
    assert.equal(staminaLimit(copy.h),5+(gear.bonuses.stamina??0));
  }
});

test('#573 · 25 direct finds and 25 repairs both teach the recipe only when actually received',()=>{
  for(const row of treasureRows)for(const item of [row.item,row.part]){
    const g=fresh();
    let seed=0;
    while(seed<200 && treasureRoll(seed,row)[0].item!==item)seed++;
    assert.ok(seed<200);
    g.treasureLoot[row.id]=treasureRoll(seed,row);
    assert.equal(g.knownRecipes.has(row.recipe),false);
    assert.ok(takeTreasure(g,row.id));
    assert.equal(stockCount(g,item),1);
    assert.equal(g.knownRecipes.has(row.recipe),true);
    assert.equal(stockCount(g,item===row.item?row.part:row.item),0);
  }
});

test('#573 · all 17 hall/biome combinations fit simultaneously, once per zone, with no free refills',()=>{
  for(const row of treasureRows.filter(r=>!r.field)){
    const g=fresh(),field=treasureById[row.zone],pair=treasurePairs[row.zone];
    const before=pools(g.h);
    equip(g,row.item);
    assert.equal(activeTreasurePairs(g.gear).size,0);
    equip(g,field.item);
    const copy=reload(g);
    assert.deepEqual(activeTreasurePairs(copy.gear),new Set([row.zone]));
    assert.deepEqual(pools(copy.h),before);
    for(const [stat,n] of Object.entries(pair))
      assert.equal(copy.h.jewels[stat],n+(row.gear.bonuses[stat]??0)+(field.gear.bonuses[stat]??0),row.id);
    assert.equal(removeStock(copy,field.item,1),1);
    assert.equal(activeTreasurePairs(copy.gear).size,0);
    assert.deepEqual(pools(copy.h),before);
  }
  const both=equip(fresh(),'find-crystal','find-126','find-127');
  assert.equal(both.h.jewels.mining,25+15);
  assert.equal(activeTreasurePairs(both.gear).size,1);
  const mismatch=equip(fresh(),'find-valley','find-green');
  assert.equal(activeTreasurePairs(mismatch.gear).size,0);
});

test('#573 · air use, poison pulses, status recovery and two independent half-duration pieces',()=>{
  const g=equip(fresh(),'find-130','find-jungle');
  g.water.cells.set('0,0',[0,0]);
  Object.assign(g.h,{x:5,y:32,face:1,airSeconds:12});
  tickBreath(g,5);
  assert.equal(g.h.airSeconds,9);
  applyCondition(g.h,'slow');
  tickConditions(g.h,1);
  assert.equal(g.h.conditions,null);
  equip(g,'find-131','hunt-desert');
  applyCondition(g.h,'poison');
  assert.equal(tickConditions(g.h,4),0);
  for(const [condition,duration,items] of [
    ['blind',.75,['find-129']],['blind',.375,['find-desert','find-129']],
    ['fatigue',1,['find-mushroom']],['frost',1.5,['find-frost']],
    ['slow',.5,['find-jungle','find-130','hunt-jungle']],
  ]){
    const {h}=equip(fresh(),...items);
    applyCondition(h,condition);
    tickConditions(h,duration-STEP);
    assert.ok(h.conditions[condition]);
    tickConditions(h,STEP);
    assert.equal(h.conditions,null);
  }
});

test('#573 · attack and movement conditions, absorption and line-of-sight pickup',()=>{
  const g=equip(fresh(),'find-depths','find-137');
  assert.equal(armorPoints(g),6);
  assert.equal(gloveRate(g.h),1);
  g.h.stamina=0;
  assert.equal(gloveRate(g.h),1.26);
  const other=equip(fresh(),'find-sky','find-black');
  assert.equal(gloveRate(other.h),1.06);
  other.h.mana=0;
  assert.equal(gloveRate(other.h),1.21);
  assert.equal(walkingRate(other.h,true),1.09);
  other.h.hp--;
  assert.equal(walkingRate(other.h,true),1);
  const blue=equip(fresh(),'find-blue','find-valley');
  assert.equal(walkingRate(blue.h,true),1.04);
  blue.h.mana=0;
  assert.equal(walkingRate(blue.h,true),1.13);
  assert.equal(walkingRate(blue.h,false),1);
  const magnet=createGame();
  magnet.coinDrops=[{x:magnet.h.x+54,y:magnet.h.y-16,vy:0,amount:2}];
  tick(magnet,STEP);
  assert.equal(magnet.coinDrops.length,1);
  equip(magnet,'find-crystal');
  tick(magnet,STEP);
  assert.equal(magnet.coinDrops.length,0);
});

test('#573 · same tree and ore deposit finish sooner with tools, no extra output',()=>{
  function time(tool,x,material,...items){
    const g=equip(createGame(),...items);
    Object.assign(g.h,{x,tool});
    let frames=0;
    while(!stockCount(g,material) && frames<250)tick(g,STEP,{press:frames++===0,attack:true});
    assert.equal(stockCount(g,material),1);
    return frames;
  }
  const tree=time(2,-67,'wood'),ore=time(1,-96,'stone');
  const saw=time(2,-67,'wood','find-127'),pick=time(1,-96,'stone','find-126');
  assert.ok(Math.abs(saw/tree-.8)<.03,[tree,saw]);
  assert.ok(Math.abs(pick/ore-.8)<.03,[ore,pick]);
  assert.equal(time(2,-67,'wood','find-126'),tree);
  assert.equal(time(1,-96,'stone','find-127'),ore);
});
