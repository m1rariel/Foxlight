import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, promptFor, snapshot, STEP, tick } from '../game/world.js';
import { addStock, removeStock, stockCount } from '../game/inventory.js';
import { learnRecipe, recipeHint } from '../game/recipe-discovery.js';
import { workshopRecipes } from '../game/workshop.js';
import { useWorkshopSite } from '../game/workshop-sites.js';
import { visitVillage } from '../game/village.js';

const world = () => createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:7});
const id = n => 'R'+String(n).padStart(3,'0');
const materials = {
  copper:[39,41,59,60,62,79,80,81,82,83],
  bronze:[43,45,63,64,66,85,86,87,88,89],
  iron:[47,49,67,68,70,91,92,93,94,95],
  steel:[51,53,71,72,74,97,98,99,100,101],
  deepAlloy:[76,78,104,105,106,107],
  cobalt:[113,118], gold:[114,116],
};
const plans = {
  R136:[40,42,44,46,61,65,84,90,96,102],
  R004:[48,50,52,54,69,73],
  R011:[55,56,57,58,77], R021:[75,103,108],
  R010:[112,117,122], R038:[119,121],
};
const ids = Array.from({length:85},(_,i)=>39+i).filter(n=>![109,111,120,123].includes(n)).map(id);
const unlocked = g => ids.filter(key=>g.knownRecipes.has(key));
const sorted = list => list.map(id).sort();

test('all 81 series recipes have one source, a registered output and a readable hint',()=>{
  assert.deepEqual(sorted([...Object.values(materials).flat(),...Object.values(plans).flat(),110,115]),ids);
  for (const key of ids) {
    assert.deepEqual(workshopRecipes.filter(r=>r.id===key).map(r=>r.output.item),['gear'+key]);
    assert.ok(recipeHint(key) && !recipeHint(key).includes('undefined'),key);
  }
});

test('material discoveries exclude gated equipment, including jewellery with the same first input',()=>{
  for (const item of [...Object.keys(materials),'silver','cloth','lens','titanium']) {
    const g=world();
    assert.ok(addStock(g,item,1));
    const expected=sorted([...(materials[item]??[]),...(item==='iron'?plans.R004:[])]);
    assert.deepEqual(unlocked(g),expected,item);
    assert.ok(expected.every(key=>g.newRecipes.has(key)));
    if (item==='silver') assert.ok(g.knownRecipes.has('R109') && g.knownRecipes.has('R111'));
    if (item==='cloth') assert.ok(g.knownRecipes.has('R123'));
  }
});

test('existing workshop, dyer, anvil, altar, forge and sample grant the same plans live and on migration',()=>{
  for (const [source,numbers] of Object.entries(plans)) {
    const g=world();
    if (source==='R136') {
      visitVillage(g,'modelLadder');
      visitVillage(g,'abandoned');
    } else if (source==='R038') visitVillage(g,'dyeBush');
    else if (source==='R004') learnRecipe(g,source);
    else useWorkshopSite(g,g.workshopSites.find(s=>s.item===({R010:'altar',R011:'forgeRuin',R021:'sample'})[source]));
    assert.deepEqual(unlocked(g),sorted(numbers),source);
    assert.ok(numbers.every(n=>g.newRecipes.has(id(n))));
    const old={...snapshot(g),knownRecipes:[source],newRecipes:[source]};
    const loaded=createGame(old);
    assert.deepEqual(unlocked(loaded),sorted(numbers),source);
    assert.deepEqual([...loaded.newRecipes],[source]);
    assert.deepEqual(unlocked(createGame(snapshot(loaded))),sorted(numbers));
  }
});

test('older saves recover materials from pack and distant chests without new badges',()=>{
  const g=world();
  addStock(g,'bronze',1);
  const save=snapshot(g);
  delete save.knownRecipes;
  delete save.newRecipes;
  save.chests=[{id:1,x:800,y:208,slots:[{item:'cobalt',count:1},...Array(39).fill(null)]}];
  const loaded=createGame(save);
  assert.deepEqual(unlocked(loaded),sorted([...materials.bronze,...materials.cobalt]));
  assert.equal(loaded.newRecipes.size,0);
});

function lake() {
  const g=world();
  Object.assign(g.h,{x:2152,y:208,grounded:true});
  return g;
}
function finish(g) {
  for (let i=0;i<80;i++) tick(g,STEP);
}

test('study a reusable lens at the lake, including after learning just one recipe',()=>{
  for (const known of [null,'R110','R115']) {
    const g=lake();
    assert.notEqual(promptFor(g)?.type,'studyWaterLens');
    addStock(g,'lens',1);
    if (known) learnRecipe(g,known,false);
    assert.equal(promptFor(g)?.type,'studyWaterLens');
    assert.notEqual(promptFor(g,1)?.type,'studyWaterLens');
    tick(g,STEP,{press:true,use:true});
    finish(g);
    assert.deepEqual(unlocked(g),['R110','R115']);
    assert.equal(stockCount(g,'lens'),1);
    assert.ok(!g.knownRecipes.has('R120'));
    assert.notEqual(promptFor(g)?.type,'studyWaterLens');
    assert.deepEqual(unlocked(createGame(snapshot(g))),['R110','R115']);
  }
});

test('the dry bank works without displacing another interaction or consuming the lens',()=>{
  const g=lake();
  addStock(g,'lens',1);
  Object.assign(g.h,{x:2008,y:160});
  assert.equal(promptFor(g)?.type,'workshop');
  g.h.x=2328;
  assert.equal(promptFor(g)?.type,'studyWaterLens');
  tick(g,STEP,{press:true,use:true});
  finish(g);
  assert.deepEqual(unlocked(g),['R110','R115']);
  assert.equal(stockCount(g,'lens'),1);
});

test('only water qualifies and the lens and water must still be present at use',()=>{
  for (const change of ['dry','honey','lava','poison','dew','removeLens','drain']) {
    const g=lake();
    addStock(g,'lens',1);
    if (change==='removeLens' || change==='drain') {
      tick(g,STEP,{press:true,use:true});
      if (change==='removeLens') removeStock(g,'lens',1);
      else g.water.cells.clear();
      finish(g);
    } else {
      if (change==='dry') g.water.cells.clear();
      else for (const p of g.water.cells.values()) p[2]=change;
      assert.notEqual(promptFor(g)?.type,'studyWaterLens');
    }
    assert.deepEqual(unlocked(g),[],change);
  }
});
