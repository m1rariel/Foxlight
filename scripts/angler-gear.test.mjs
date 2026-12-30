import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP } from '../game/world.js';
import { addStock, bindQuick, itemName, removeStock, stockCount } from '../game/inventory.js';
import { RECIPES, makeFixture } from '../game/craft.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { anglerRows, anglerByZone } from '../game/angler-table.js';
import { castFishing, tickFishing } from '../game/fishing.js';
import { fishingHint } from '../game/fishing-art.js';
import { fishingRod } from '../game/fishing-items.js';
import { healthLimit, manaLimit, staminaLimit, tickSoup, walkingRate } from '../game/vitals.js';
import { armorPoints } from '../game/armor.js';
import { consumable, effectLabels } from '../game/consumables.js';
import { COOKING_XP } from '../game/professions.js';
import { Screen, c } from '../game/art.js';
import { width } from '../game/type.js';

const fresh=()=>createGame(undefined,'fox',{generatorVersion:9,seed:42,size:'small'});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function select(g,item){
  const app={mode:'pack'};
  const slot=g.pack.cells.findIndex(c=>c?.item===item);
  assert.notEqual(slot,-1,item);
  editPack(g,app,'cell:'+slot);
  return app;
}
function equip(g,row){
  const slot=row.gear.slots.find(s=>!g.gear[s]);
  const app=select(g,row.item);
  assert.ok(editPack(g,app,'wear:'+slot),app.packHint);
  assert.equal(g.gear[slot],row.item);
}
function supply(g,costs){
  for(const [k,n] of Object.entries(costs))assert.equal(addStock(g,k,n),n,k);
}
function exclusive(raw,target,id){
  assert.deepEqual(RECIPES.filter(r=>r.output.item===target).map(r=>r.id),[id]);
  assert.ok(!RECIPES.some(r=>r.output.item===raw));
  assert.deepEqual(RECIPES.filter(r=>r.inputs.some(c=>c.item===raw)).map(r=>r.id),[id]);
  assert.ok(recipeHint(id).includes(itemName(raw)));
}

test('#576 · eight local materials, eight recipes and eight equippable finds with two real properties each',()=>{
  for(const r of anglerRows){
    const g=fresh(),{part,item,gear,costs,recipe,station}=r;
    exclusive(part,item,recipe);
    assert.ok(width(gear.effect)<=265,gear.effect);
    assert.equal(itemName(part),r.material);
    assert.equal(itemName(item),gear.name);
    assert.ok(!g.knownRecipes.has(recipe));
    supply(g,costs);
    assert.ok(g.newRecipes.has(recipe));
    assert.equal(makeFixture(g,item,1,recipe),false);
    const site={x:248,y:208};
    if(station==='workbench')g.workbenches=[site];
    else g.stations=[{...site,item:station}];
    assert.equal(removeStock(g,part,1),1);
    assert.equal(makeFixture(g,item,1,recipe),false);
    assert.equal(addStock(g,part,1),1);
    assert.ok(makeFixture(g,item,1,recipe),recipe);
    for(const key of Object.keys(costs))assert.equal(stockCount(g,key),0);
    equip(g,r);
    const copy=reload(g);
    assert.ok(copy.used);
    assert.equal(copy.gear[gear.slots[0]],item);
    const {h}=copy,b=gear.bonuses;
    for(const [key,n] of Object.entries(b))assert.equal(h.jewels[key],n,item);
    assert.equal(armorPoints(copy),b.ward??0);
    assert.equal(healthLimit(h),100+(b.hp??0));
    assert.equal(manaLimit(h),5+(b.mana??0));
    assert.equal(staminaLimit(h),5+(b.stamina??0));
    assert.equal(walkingRate(h,true),1+(b.walk??0)/100);
    assert.equal(removeStock(copy,item,1),1);
    assert.equal(copy.gear[gear.slots[0]],undefined);
    for(const key of Object.keys(b))assert.ok(!h.jewels[key]);
    const lucky=fresh();
    assert.equal(addStock(lucky,item,1),1);
    assert.ok(lucky.knownRecipes.has(recipe));
    assert.ok(!lucky.knownRecipes.has(r.food.recipe));
  }
});

test('#576 · each local fish becomes one 180 s meal at the kitchen, with XP, two bonuses, reload and expiry',()=>{
  for(const {fish,species,dish,food} of anglerRows){
    const g=fresh();
    assert.equal(itemName(fish),species);
    assert.equal(itemName(dish),food.name);
    exclusive(fish,dish,food.recipe);
    assert.ok(!g.knownRecipes.has(food.recipe));
    supply(g,food.costs);
    assert.ok(g.newRecipes.has(food.recipe));
    assert.equal(makeFixture(g,dish),false);
    g.stations=[{item:'kitchen',x:232,y:208}];
    assert.ok(makeFixture(g,dish,1,food.recipe),dish);
    assert.equal(stockCount(g,fish),0);
    assert.equal(g.professions.cooking.xp,COOKING_XP);
    assert.equal(g.professions.fishing.xp,0);
    assert.ok(editPack(g,select(g,dish),'consume'));
    assert.equal(stockCount(g,dish),0);
    assert.equal(consumable(dish).group,'meal');
    assert.equal(g.h.meal.time,180);
    assert.deepEqual([g.h.hp,g.h.mana,g.h.stamina],[100,5,5]);
    const b=food.bonuses;
    g.h.hp=healthLimit(g.h);
    g.h.mana=manaLimit(g.h);
    g.h.stamina=staminaLimit(g.h);
    tickSoup(g.h,29.25);
    const copy=reload(g),{h}=copy;
    assert.ok(copy.used,dish);
    assert.equal(h.meal.item,dish);
    assert.equal(h.meal.time,150.75);
    assert.ok(effectLabels(h)[0].includes(food.label));
    assert.equal(h.hp,100+(b.hp??0));
    assert.equal(h.mana,5+(b.mana??0));
    assert.equal(h.stamina,5+(b.stamina??0));
    assert.equal(walkingRate(h,true),1+(b.walk??0)/100);
    assert.equal(armorPoints(copy),b.defense??0);
    tickSoup(h,150.75);
    assert.equal(h.meal,undefined);
    assert.deepEqual([h.hp,h.mana,h.stamina],[100,5,5]);
    assert.equal(walkingRate(h,true),1);
    assert.equal(armorPoints(copy),0);
  }
});

function shore(...zones){
  const g=fresh();
  for(const zone of zones){
    const row=anglerByZone[zone];
    assert.equal(addStock(g,row.item,1),1);
    equip(g,row);
  }
  g.professions.fishing.xp=40;
  Object.assign(g.h,{x:2000,y:160,grounded:true});
  assert.equal(addStock(g,fishingRod,1),1);
  assert.ok(bindQuick(g,5,{slot:g.pack.cells.findIndex(c=>c?.item===fishingRod)}));
  assert.ok(selectSlot(g,{},5));
  return g;
}
const point={x:2024,y:162};
function hook(g,kind){
  g.fishingMode=kind;
  assert.ok(castFishing(g,point));
  assert.equal(tickFishing(g,2.1,{press:true}),null);
  assert.equal(g.fishing.phase,kind);
  return g.fishing;
}
function green(line){
  const b=new Screen();
  fishingHint(b,line);
  return Array.from(b.data.slice(62*b.w,63*b.w)).filter(k=>k===c('7d9a64')).length;
}
test('#576 · sky and valley change real bite boundaries, desert extends a cast from four to six cells',()=>{
  const base=shore(),fast=shore('valley','sky','desert');
  const far={x:2088,y:162};
  assert.equal(castFishing(base,far),false);
  assert.equal(castFishing(fast,{x:2104,y:162}),false);
  assert.ok(castFishing(fast,far));
  assert.equal(tickFishing(fast,1.49),null);
  assert.equal(fast.fishing.phase,'wait');
  assert.equal(tickFishing(fast,.01),null);
  assert.equal(fast.fishing.phase,'bite');
  assert.equal(tickFishing(fast,1.79,{press:true}),'caught');
  assert.ok(castFishing(fast,point));
  assert.equal(tickFishing(fast,3.3,{press:true}),'missed');
  assert.ok(castFishing(base,point));
  assert.equal(tickFishing(base,1.5,{press:true}),'missed');
  assert.ok(castFishing(base,point));
  assert.equal(tickFishing(base,3.25,{press:true}),'missed');
});

test('#576 · jungle, mushroom and crystal change the real rare-fish window, speed and progress',()=>{
  const a=shore(),b=shore('jungle','mushroom','crystal');
  const u=hook(a,'rare'),v=hook(b,'rare');
  assert.equal(green(v)-green(u),8);
  u.position=v.position=.35;
  tickFishing(a,STEP);
  tickFishing(b,STEP);
  assert.equal(u.progress,0);
  assert.ok(v.progress>0);
  assert.ok(v.fish<u.fish);
  u.position=v.position=.5;
  u.progress=v.progress=0;
  tickFishing(a,STEP);
  tickFishing(b,STEP);
  assert.ok(Math.abs(v.progress/u.progress-1.25)<1e-8);
});

test('#576 · depths widen both ends of the tension gauge and frost speeds up the actual pull by 35%',()=>{
  const a=shore(),b=shore('depths','frost');
  const u=hook(a,'legendary'),v=hook(b,'legendary');
  assert.equal(green(v)-green(u),16);
  for(const tension of [.24,.82]){
    u.tension=v.tension=tension;
    const before=v.progress;
    tickFishing(a,STEP);
    tickFishing(b,STEP);
    assert.equal(u.progress,0);
    assert.ok(v.progress>before);
  }
  u.progress=v.progress=1;
  u.tension=v.tension=.5;
  tickFishing(a,.25,{reel:true});
  tickFishing(b,.25,{reel:true});
  assert.ok(Math.abs((1-v.distance)/(1-u.distance)-1.35)<1e-8);
});
