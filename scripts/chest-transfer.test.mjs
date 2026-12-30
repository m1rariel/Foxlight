import test from 'node:test';
import assert from 'node:assert/strict';
import { deposit, take, stash } from '../game/chest-transfer.js';
import { addStock, inventoryView, stockCount, syncInventory } from '../game/inventory.js';
import { expand } from '../game/backpack.js';
import { CHEST_SIZE } from '../game/chests.js';
const game = () => ({ bag: [0,0,0,0], dirt:0, ore:0, rareOre:0, fruit:0, coins:12 });
const chest = id => ({id, slots:Array(CHEST_SIZE).fill(null)});
const total = (g, chests) => inventoryView(g).cells.filter(c=>!c?.instanceId).reduce((sum,c)=>sum+(c?.count??0),0)+chests.flatMap(c=>c.slots).reduce((sum,c)=>sum+(c?.count??0),0);

test('all materials and fixture kits round trip and preserve unrelated state', () => {
  for (const item of ['dirt','stone','wood','crop','spark','ore','rareOre','apple','workbench','chest']) {
    const g=game(), c=chest('a');
    syncInventory(g);
    assert.equal(addStock(g,item,998),998);
    const gear=JSON.stringify(g.pack.cells.filter(c=>c?.instanceId));
    assert.equal(deposit(g,c,item,true),1);
    assert.equal(total(g,[c]),998);
    assert.equal(deposit(g,c,item),997);
    assert.equal(take(g,c,0,true),1);
    assert.equal(take(g,c,0),997);
    assert.equal(c.slots[0],null);
    assert.equal(total(g,[c]),998);
    assert.equal(g.coins,12);
    assert.equal(JSON.stringify(g.pack.cells.filter(c=>c?.instanceId)),gear);
  }
});
test('capacity leaves remainder and fills matching stacks before earlier holes',()=>{
  const g=game(), a=chest('a'),b=chest('b'); g.dirt=999;
  b.slots[7]={item:'dirt',count:998};
  assert.equal(stash(g,[a,b]),999);
  assert.equal(b.slots[7].count,999);
  assert.equal(a.slots[0].count,998);
  assert.equal(total(g,[a,b]),1997);
  const full=chest('full'); full.slots=Array.from({length:CHEST_SIZE},()=>({item:'stone',count:999}));
  assert.equal(addStock(g,'dirt',5),5);
  assert.equal(deposit(g,full,'dirt'),0);
  full.slots[0]={item:'dirt',count:998};
  assert.equal(stash(g,[full,full]),1);
  assert.equal(full.slots[0].count,999);
  assert.equal(stockCount(g,'dirt'),4);
});
test('stash skips only the marked stack and a manual deposit can move its partial remainder',()=>{
  const g=game(), c=chest('a');
  syncInventory(g);
  assert.equal(addStock(g,'dirt',1100),1100);
  g.pack.cells[4].favorite=true;
  c.slots[0]={item:'dirt',count:998};
  for(let i=2;i<CHEST_SIZE;i++) c.slots[i]={item:'wood',count:999};
  assert.equal(stash(g,[c,c]),101);
  assert.deepEqual(c.slots.slice(0,2),[{item:'dirt',count:999},{item:'dirt',count:100}]);
  assert.deepEqual(g.pack.cells.slice(4,6),[{item:'dirt',count:999,favorite:true},null]);
  assert.equal(deposit(g,c,'dirt'),899);
  assert.deepEqual(g.pack.cells[4],{item:'dirt',count:100,favorite:true});
  assert.equal(c.slots[1].count,999);
});

for (const item of ['apple','dirt']) test(`Take ${item} into a final stack, then a newly expanded slot`,()=>{
  const g=game(), c=chest('a');
  syncInventory(g);
  assert.equal(addStock(g,'stone',25*999),25*999);
  assert.equal(addStock(g,item,998),998);
  c.slots[0]={item,count:999};
  const before=total(g,[c]);
  assert.equal(take(g,c,0),1);
  assert.equal(take(g,c,0),0);
  assert.equal(c.slots[0].count,998);
  assert.equal(stockCount(g,item),999);
  g.pack=expand(g.pack);
  assert.equal(take(g,c,0),998);
  assert.equal(c.slots[0],null);
  assert.deepEqual(g.pack.cells.slice(29,31),[{item,count:999},{item,count:998}]);
  assert.equal(total(g,[c]),before);
});

test('invalid requests are inert',()=>{
  const g=game(), c=chest('a');
  syncInventory(g);
  assert.equal(addStock(g,'stone',7),7);
  const before=JSON.stringify(g);
  assert.equal(deposit(g,c,'sword'),0);
  assert.equal(deposit(g,c,'stone',false,2),0);
  assert.equal(take(g,c,-1),0);
  assert.equal(stash(g,[null]),0);
  assert.equal(JSON.stringify(g),before);
});

test('stash discovers remaining materials after the first successful transfer, separately per batch',()=>{
  const g=game(), c=chest(1);
  syncInventory(g);
  g.knownRecipes=new Set();
  g.newRecipes=new Set();
  c.slots[0]={item:'wood',count:1};
  c.slots[1]={item:'iron',count:1};
  g.pack.cells[12]={item:'stone',count:2};
  g.pack.cells[13]={item:'wood',count:2};
  g.pack.cells[14]={item:'iron',count:2};
  assert.equal(stash(g,[c],'item'),4);
  assert.ok(g.newRecipes.has('R003'));
  assert.ok(g.newRecipes.has('R004'));
  assert.ok(g.newRecipes.has('R048'));
  assert.ok(g.newRecipes.has('R035'));
  assert.equal(g.recipeNotice,2.5);
  g.newRecipes.clear();
  g.pack.cells[13]={item:'wood',count:2};
  g.pack.cells[14]={item:'plank',count:2};
  assert.equal(stash(g,[c],'item'),2);
  assert.ok(g.newRecipes.has('R168'));
  assert.ok(g.newRecipes.has('R174'));
  assert.equal(g.newRecipes.has('R003'),false);
});
