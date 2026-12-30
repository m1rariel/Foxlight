import test from 'node:test';
import assert from 'node:assert/strict';
import { huntDrop, huntTable, huntMaterials, mobNames } from '../game/hunt-loot.js';
import { huntGear } from '../game/hunt-gear.js';
import { rates } from '../game/encounter-rates.js';
import { mobStats } from '../game/mob-ai.js';
import { creature } from '../game/encounters.js';
import { coinRange, combatRoll, jumpVelocity, gloveRate } from '../game/mimic-loot.js';
import { addStock, removeStock, stockCount, stockRoom, canStore, itemName } from '../game/inventory.js';
import { applyCondition, tickConditions } from '../game/conditions.js';
import { deposit, take } from '../game/chest-transfer.js';
import { RECIPES, makeFixture } from '../game/craft.js';
import { stationNames } from '../game/workshop.js';
import { recipeHint } from '../game/recipe-discovery.js';
import { editPack } from '../game/pack-controls.js';
import { locateRecipe } from '../game/recipe-book.js';
import { createGame, snapshot, readableProgress, STEP, tick } from '../game/world.js';

const ids=Object.values(rates).flatMap(zone=>Object.keys(zone.weights));
const heavy=id=>!!mobStats[id]?.heavy;
const table=id=>huntTable(id,heavy(id));
const reload=g=>{
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(loaded.used);
  return loaded;
};
const recipes=RECIPES.filter(r=>r.id>='R175' && r.id<='R185');

test('#568 · full roster, distinct drops, exclusive keys and heavier rewards',()=>{
  assert.equal(ids.length,48);
  assert.deepEqual(new Set(Object.keys(mobNames)),new Set(ids));
  assert.deepEqual(table('mimic'),[]);
  assert.equal(recipes.length,11);
  const sources=item=>ids.filter(id=>table(id).some(e=>e.item===item));
  const uses=item=>RECIPES.filter(r=>r.inputs.some(p=>p.item===item));
  for (const zone of Object.keys(rates)) {
    const [normal,tough]=[false,true].map(h=>coinRange(zone,h));
    assert.ok(tough[0]>normal[1]);
    const recipe=recipes.find(r=>r.output.item==='hunt-'+zone);
    const key=recipe.inputs[0].item;
    assert.equal(sources(key).length,1,key);
    assert.ok(Object.hasOwn(rates[zone].weights,sources(key)[0]));
    assert.deepEqual(uses(key),[recipe]);
  }
  assert.deepEqual(sources('slimeGel'),['slime']);
  for (const item of Object.keys(huntMaterials)) {
    assert.ok(sources(item).length && uses(item).length,item);
  }
  for (const id of ids.filter(id=>id!=='mimic')) {
    const entries=table(id), [rare]=entries, basic=entries.at(-1);
    assert.equal(rare.item,'trophy-'+id);
    assert.deepEqual(sources(rare.item),[id]);
    assert.ok(huntGear[rare.item]);
    assert.ok(!RECIPES.some(r=>r.output.item===rare.item));
    assert.ok(heavy(id) ? rare.percent>=5 && basic.percent>=90 && basic.max===3 :
      rare.percent<=4 && basic.percent<=80 && basic.max===1,id);
    for(const entry of entries) {
      assert.ok(canStore(entry.item) && itemName(entry.item)!==entry.item);
      assert.ok(entry.percent>0 && entry.percent<=100);
    }
    for (const n of [1,2]) {
      const [elite,...rest]=huntTable(id,heavy(id),n);
      assert.equal(elite.percent,rare.percent*(1+n/2));
      assert.deepEqual(rest,entries.slice(1));
    }
  }
});

test('#568 · fixed combat stream frequencies, joint drops, stack ranges and replay',()=>{
  for (const [index,id] of ids.entries()) {
    if (id==='mimic') continue;
    const g={combatSeed:1000+index}, trials=10000, counts=new Map();
    const entries=table(id);
    let joint=0;
    for(let i=0;i<trials;i++) {
      combatRoll(g);
      const result=huntDrop(g.combatSeed,id,heavy(id));
      if (!i) assert.deepEqual(result,huntDrop(g.combatSeed,id,heavy(id)));
      if (result.loot?.length===entries.length) joint++;
      for (const {item,count} of result.loot??[]) {
        assert.equal(result.source,id);
        const row=counts.get(item)??[0,0,0];
        row[count-1]++;
        counts.set(item,row);
      }
    }
    assert.ok(joint>0,id);
    assert.equal(counts.size,entries.length);
    for (const {item,percent,max} of entries) {
      const row=counts.get(item);
      const p=percent/100/max;
      for(let i=0;i<3;i++) {
        if(i>=max) assert.equal(row[i],0);
        else assert.ok(Math.abs(row[i]-p*trials)<6*Math.sqrt(trials*p*(1-p)),id+' '+item+' '+row);
      }
    }
  }
});

test('#568 · sword kill → three drops → partial pickup → chest → craft → equip → reload',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  g.combatSeed=196; // Sword critical roll, then coins and all three species drops.
  const m=creature('boar',576,208,'valley');
  m.hp=1;g.slimes=[m];
  Object.assign(g.h,{x:540,y:208,face:1});
  for(let i=0;i<45;i++) tick(g,STEP,{press:i===0,attack:true});
  assert.equal(m.hp,0);
  const loot=[{item:'trophy-boar',count:1},{item:'boarTusk',count:1},{item:'wildFur',count:3}];
  assert.deepEqual(g.coinDrops[0].loot,loot);
  const paid=g.coinDrops[0].amount;
  addStock(g,'wildFur',998);
  addStock(g,'stone',stockRoom(g,'stone')-999);
  const before=snapshot(g);
  Object.assign(g.h,{x:g.coinDrops[0].x,y:g.coinDrops[0].y});
  tick(g,STEP);
  assert.deepEqual(before.coinDrops[0].loot,loot);
  assert.equal(g.coins,paid);
  assert.equal(stockCount(g,'trophy-boar'),1);
  assert.equal(stockCount(g,'wildFur'),999);
  assert.deepEqual(g.coinDrops[0].loot,[loot[1],{item:'wildFur',count:2}]);
  assert.ok(!g.knownRecipes.has('R175'));
  const next=reload(g);
  removeStock(next,'stone',999*4);
  tick(next,STEP);
  assert.deepEqual(next.coinDrops,[]);
  assert.equal(stockCount(next,'wildFur'),1001);
  assert.equal(next.coins,paid);
  assert.ok(next.newRecipes.has('R175'));
  Object.assign(next.h,{x:264,y:208});
  next.chests=[{id:1,x:280,y:208,slots:Array(40).fill(null)}];
  assert.equal(deposit(next,next.chests[0],'boarTusk'),1);
  assert.equal(deposit(next,next.chests[0],'trophy-boar'),1);
  const ready=reload(next);
  assert.equal(take(ready,ready.chests[0],1),1);
  ready.workbenches=[{x:248,y:208}];
  addStock(ready,'slimeGel',3);
  assert.ok(makeFixture(ready,'hunt-valley'));
  assert.equal(ready.chests[0].slots[0],null);
  const app={};
  editPack(ready,app,'cell:'+ready.pack.cells.findIndex(c=>c?.item==='hunt-valley'));
  assert.ok(editPack(ready,app,'wear:accessory1'));
  const saved=reload(ready);
  assert.equal(saved.gear.accessory1,'hunt-valley');
  assert.equal(stockCount(saved,'trophy-boar'),1);
  assert.equal(stockCount(saved,'wildFur'),999);
  assert.equal(saved.coins,paid);
});

test('#568 · corrupted rewards and unearned crafted gear cannot enter through a save',()=>{
  const save=snapshot(createGame());
  const drop={x:256,y:208,coin:false,source:'slime',loot:[{item:'slimeGel',count:1}]};
  for (const patch of [{source:null},{source:{toString:0}},{source:'mimic'},{source:'__proto__'},
      {loot:null},{loot:[]},{loot:[null]},{loot:[...drop.loot,...drop.loot]},
      {coin:true},{amount:3},{treasure:'greedRing'},{source:'boar',spark:true},
      ...[0,-1,1.1,'1',2,999].map(count=>({loot:[{item:'slimeGel',count}]})),
      ...['trophy-crab','hunt-valley','mimicHeart','__proto__','bad'].map(item=>({loot:[{item,count:1}]}))]) {
    const broken={...save,coinDrops:[{...drop,...patch}]};
    assert.equal(readableProgress(broken),false,JSON.stringify(patch));
    assert.equal(createGame(broken).used,false);
  }
});

test('#568 · each discovery opens the intended recipe and the book spends its exact costs',()=>{
  for (const recipe of recipes) {
    const {id,inputs,output,station}=recipe;
    const g=createGame();
    const place=Object.keys(stationNames).find(s=>stationNames[s]===station);
    if (place==='workbench') g.workbenches=[{x:248,y:208}];
    else if(place) g.stations=[{x:248,y:208,item:place}];
    assert.ok(!g.knownRecipes.has(id));
    assert.ok(recipeHint(id).includes(itemName(inputs[0].item)));
    assert.equal(makeFixture(g,output.item,1,id),false);
    for (const p of inputs) addStock(g,p.item,p.count);
    assert.ok(g.newRecipes.has(id),id);
    const app={};
    editPack(g,app,'craft');
    locateRecipe(g,app,id);
    editPack(g,app,'recipe:'+id);
    assert.ok(editPack(g,app,'make:'+id),id);
    for (const p of inputs) assert.equal(stockCount(g,p.item),0,id);
    const loaded=reload(g);
    assert.equal(stockCount(loaded,output.item),output.count,id);
    assert.ok(loaded.knownRecipes.has(id));
  }
});

test('#568 · situational bonuses apply only while worn',()=>{
  const g=createGame(), h=g.h;
  function equip(item,slot) {
    const app={};
    addStock(g,item,1);
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot));
  }
  g.coinDrops=[{x:h.x+40,y:h.y,vy:0,amount:2}];
  tick(g,STEP);
  assert.equal(g.coins,0);
  equip('trophy-magpie','accessory1');
  tick(g,STEP);
  assert.equal(g.coins,2);
  equip('trophy-frog','ring1');
  equip('hunt-sky','ring2');
  assert.ok(Math.abs(jumpVelocity(h,-100)**2-12000)<1e-8);
  equip('trophy-mantis','accessory2');
  equip('hunt-crystal','amulet');
  assert.equal(gloveRate(h),1.06);
  h.mana=0;
  assert.equal(gloveRate(h),1.18);
  equip('hunt-desert','accessory3');
  equip('hunt-jungle','amulet');
  assert.equal(gloveRate(h),1.06);
  applyCondition(h,'slow');
  applyCondition(h,'poison');
  assert.equal(tickConditions(h,1),2);
  assert.ok(!h.conditions.slow);
  editPack(g,{},'wear:accessory3');
  assert.equal(tickConditions(h,1),3);
});
