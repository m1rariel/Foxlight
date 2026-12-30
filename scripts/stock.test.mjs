import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot } from '../game/world.js';
import { addStock, removeStock, stockCount, stockRoom, canAddStock, bindQuick, moveItem, quickItem, saveInventory } from '../game/inventory.js';
import { put, sortBackpack, expand, restore, serialize } from '../game/backpack.js';
import { makeFixture } from '../game/craft.js';
import { editPack } from '../game/pack-controls.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const material=slot=>({section:'materials',slot});
const equipment=slot=>({section:'equipment',slot});
for (const version of [1,2]) {
  const fresh=()=>createGame(undefined,'fox',version===1?undefined:{seed:147,size:'small',generatorVersion:6});
  test('Full legacy stock and marked slots migrate without duplicating counters v'+version,()=>{
    const source={...snapshot(fresh()),bag:[999,999,999,999],ore:999,rareOre:999,dirt:999,
      workbenchKits:999,chestKits:999,fruit:99,inventory:{version:1,capacity:30,
        materials:Array(14).fill(null).concat({item:'stone',favorite:true,count:1}),
        equipment:['axe'],quick:[equipment(0),material(14)]},
      chests:[{id:1,x:280,y:208,slots:[{item:'wood',count:10},null,{item:'wood',count:12}]}]};
    const g=reload(createGame(source));
    assert.deepEqual(g.bag.slice(),source.bag);
    assert.deepEqual(g.pack.cells[14],{item:'stone',count:999,favorite:true});
    assert.equal(g.pack.cells.filter(c=>c && !c.instanceId).length,10);
    assert.equal(g.fruit,99);
    for(const id of ['workbench','chest','ore','rareOre','dirt']) assert.equal(stockCount(g,id),999);
    assert.equal(quickItem(g,0),'axe');
    assert.equal(quickItem(g,1),'stone');
    assert.deepEqual(g.chests[0].slots.slice(0,3),source.chests[0].slots);
    const saved=snapshot(g);
    saved.bag[1]=7;
    assert.equal(createGame(saved).bag[1],999);
    assert.equal(saved.inventory.version,3);
  });
  test('Repeated stacks and active shortcut spend from the selected cell v'+version,()=>{
    const g=fresh();
    g.fruit=0;
    g.pack=sortBackpack(g.pack);
    assert.equal(addStock(g,'stone',2001),2001);
    assert.deepEqual(g.pack.cells.slice(4,7).map(c=>c.count),[999,999,3]);
    bindQuick(g,9,{slot:6});
    g.quickSlot=9;
    assert.equal(removeStock(g,'stone',1),1);
    assert.equal(g.pack.cells[6].count,2);
    assert.equal(removeStock(g,'stone',3,4),3);
    const loaded=reload(g);
    assert.deepEqual(loaded.pack.cells,g.pack.cells);
    assert.equal(loaded.bag[1],1997);
    assert.equal(loaded.pack.quick[9].slot,6);
    const app={};
    editPack(loaded,app,'cell:6');
    editPack(loaded,app,'cell:4');
    assert.equal(loaded.pack.quick[9].slot,4);
    assert.equal(loaded.pack.cells[4].count,998);
    assert.equal(loaded.pack.cells[6],null);
    assert.equal(reload(loaded).bag[1],1997);
  });
  test('Unique tools retain identity and attributes through sort, move and save v'+version,()=>{
    const g=fresh();
    const sword={item:'sword',instanceId:'test:second',count:1,rarity:2,properties:[{id:'power',value:3}],flags:{rare:true}};
    g.pack=put(g.pack,5,sword);
    assert.equal(put(g.pack,6,sword),g.pack);
    assert.equal(moveItem(g,{slot:5},{slot:1}),false);
    bindQuick(g,9,{slot:5});
    assert.ok(moveItem(g,{slot:5},{slot:12}));
    g.pack=sortBackpack(g.pack);
    const saved=saveInventory(g);
    const slot=saved.quick[9].slot;
    saved.cells[slot].properties[0].value=55;
    const loaded=reload(g);
    assert.deepEqual(loaded.pack.cells[slot],sword);
    assert.equal(loaded.pack.quick[9].slot,slot);
    assert.equal(loaded.pack.cells.filter(c=>c?.item==='sword').length,2);
    assert.deepEqual(restore(serialize(loaded.pack)),loaded.pack);
  });
}
test('Capacity and simultaneous costs use real cells, including space freed during crafting',()=>{
  const g=createGame();
  g.fruit=0;
  addStock(g,'ore',25*999);
  assert.equal(canAddStock(g,{wood:1,stone:1}),false);
  assert.equal(addStock(g,'wood',1005),999);
  assert.equal(stockRoom(g,'stone'),0);
  const before=snapshot(g);
  assert.equal(makeFixture(g,'workbench'),false);
  assert.deepEqual(snapshot(g),before);
  removeStock(g,'wood',995);
  assert.equal(makeFixture(g,'workbench'),true);
  assert.equal(g.workbenchKits,1);
  assert.equal(g.bag[2],0);
  g.pack=expand(g.pack);
  assert.equal(addStock(g,'wood',30*999+1),30*999);
  assert.equal(reload(g).bag[2],30*999);
  assert.equal(stockRoom(g,'wood'),0);
});

test('Oversized legacy totals expand once without truncation, corrupt layouts cannot autosave',()=>{
  const legacy={...snapshot(createGame()),bag:[0,999*27+7,0,0],inventory:{
    version:1,materials:[{item:'stone',favorite:true}],equipment:[],quick:[material(0)]}};
  const g=reload(createGame(legacy));
  assert.equal(g.pack.cells.length,60);
  assert.equal(g.bag[1],999*27+7);
  assert.equal(g.pack.cells[0].favorite,true);
  assert.equal(quickItem(g,0),'stone');
  const corrupt=snapshot(g);
  const tools=corrupt.inventory.cells.filter(c=>c?.instanceId);
  tools[1].instanceId=tools[0].instanceId;
  assert.equal(createGame(corrupt).used,false);
  assert.equal(createGame({...legacy,bag:[0,999*56,0,0]}).used,false);
});

for (const capacity of [30,60]) test('Split inventory v2 migrates both halves and quick references into '+capacity+' shared slots',()=>{
  const half=capacity/2;
  const old={version:2,capacity,appleDefault:false,materials:Array(half).fill(null),equipment:Array(half).fill(null),
    quick:[equipment(half-1),material(half-1),equipment(0),material(half)]};
  old.materials[0]={item:'wood',count:37};
  old.materials[half-1]={item:'stone',count:17,favorite:true};
  old.equipment[half-1]={item:'sword',count:1,instanceId:'found:sword',rarity:3,properties:[{id:'power',value:8}]};
  old.equipment[0]={item:'axe',count:1,instanceId:'starter:axe'};
  for(const spec of [undefined,{seed:147,size:'small',generatorVersion:6}]) {
    const g=createGame({...snapshot(createGame(undefined,'fox',spec)),inventory:old,coins:77});
    assert.deepEqual(g.pack.cells,old.materials.concat(old.equipment));
    assert.deepEqual(g.pack.quick.slice(0,4),[{slot:capacity-1},{slot:half-1},{slot:half},null]);
    assert.equal(g.coins,77);
    assert.ok(moveItem(g,{slot:capacity-1},{slot:2}));
    assert.ok(moveItem(g,{slot:half-1},{slot:capacity-1}));
    const saved=snapshot(g);
    assert.equal(saved.inventory.version,3);
    const loaded=createGame(saved);
    assert.deepEqual(loaded.pack,g.pack);
    assert.equal(loaded.pack.quick[0].slot,2);
    assert.equal(loaded.pack.quick[1].slot,capacity-1);
    assert.equal(loaded.pack.cells[2].rarity,3);
    assert.equal(loaded.coins,77);
  }
});

test('#345 · compact counters restore in catalog order and retain all quick links',()=>{
  const base=snapshot(createGame());
  const source={...base,bag:[4,2,3,5],dirt:1,ore:6,rareOre:7,fruit:8,workbenchKits:9,chestKits:10};
  const items=['dirt','stone','wood','crop','spark','ore','rareOre','apple','workbench','chest'];
  for(const count of [1,999]){
    const g=createGame({...source,dirt:count});
    assert.deepEqual(g.pack.cells.slice(0,10),items.map((item,i)=>({item,count:i?i+1:count})));
    assert.equal(snapshot(g).inventory,undefined);
    assert.deepEqual(saveInventory(reload(g)),saveInventory(g));
    addStock(g,'plank',1);
    assert(snapshot(g).inventory);
    assert.deepEqual(saveInventory(reload(g)),saveInventory(g));
  }
});

test('#445 · legacy counts must be whole, newer packs use their own cells',()=>{
  const base=snapshot(createGame());
  for(const inventory of [undefined,{version:1,materials:[],equipment:[]}]){
    for(let i=0;i<4;i++){
      const bag=[0,0,0,0];
      bag[i]=.25;
      assert.equal(createGame({...base,inventory,bag}).used,false);
    }
    const source={...base,inventory,bag:[0,0,0,0],fruit:0,ore:56*999};
    const g=createGame(source);
    assert.equal(g.used,true);
    assert.equal(stockCount(g,'ore'),56*999);
    assert.equal(createGame({...source,dirt:1}).used,false);
  }
  const materials=Array(15).fill(null),equipment=Array(15).fill(null);
  materials[0]={item:'ore',count:12};
  for(const inventory of [{version:2,capacity:30,materials,equipment},
    {version:3,capacity:30,cells:materials.concat(equipment)}]){
    const g=createGame({...base,inventory,ore:'9'});
    assert.equal(g.used,true);
    assert.equal(stockCount(g,'ore'),12);
    assert.equal(stockCount(reload(g),'ore'),12);
  }
});
