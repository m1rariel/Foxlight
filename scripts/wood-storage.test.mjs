import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, snapshot} from '../game/world.js';
import {createBackpack, MAX_STACK} from '../game/backpack.js';
import {CHEST_SIZE, chestDelta, restoreChests} from '../game/chests.js';
import {deposit, take, stash} from '../game/chest-transfer.js';
import {chestBulk} from '../game/chest-bulk.js';
import {cursorClick} from '../game/stack-cursor.js';

const setup=()=>({g:{pack:createBackpack()},chest:{id:1,x:0,y:0,slots:Array(CHEST_SIZE).fill(null)}});
const stack=(item,count,species)=>({item,count,...(species&&{species})});
function totals(g,chests) {
  const result={};
  for(const c of [...g.pack.cells,...chests.flatMap(c=>c.slots)])if(c) {
    const key=c.item+'/'+(c.species??'legacy');result[key]=(result[key]??0)+c.count;
  }
  return result;
}

for(const item of ['wood','plank']) {
  test(item+' deposit and take preserve each species and legacy stacks without merging',()=>{
    const {g,chest}=setup();
    for(const [i,species]of [undefined,'maple','jungle'].entries()) {
      g.pack.cells[i]=stack(item,8,species);
      chest.slots[i]=stack(item,MAX_STACK-1,species);
    }
    const before=totals(g,[chest]);
    for(let slot=0;slot<3;slot++)assert.equal(deposit(g,chest,item,false,slot),8);
    assert.equal(g.pack.cells.filter(Boolean).length,0);
    for(let i=0;i<3;i++)assert.equal(chest.slots[i].count,MAX_STACK);
    assert.deepEqual(chest.slots.slice(3,6).map(c=>[c.species,c.count]),[[undefined,7],['maple',7],['jungle',7]]);
    for(let i=0;i<6;i++)assert.ok(take(g,chest,i));
    assert.deepEqual(totals(g,[chest]),before);
    assert.deepEqual(g.pack.cells.slice(0,6).map(c=>[c.species,c.count]),[[undefined,999],['maple',999],['jungle',999],[undefined,7],['maple',7],['jungle',7]]);
  });

  test(item+' deposits refuse incompatible capacity without changing either side',()=>{
    const {g,chest}=setup();g.pack.cells[0]=stack(item,4,'maple');
    chest.slots.fill(null);for(let i=0;i<CHEST_SIZE;i++)chest.slots[i]=stack(item,998,i%2?'jungle':undefined);
    const before=structuredClone({g,chest});
    assert.equal(deposit(g,chest,item,false,0),0);assert.deepEqual({g,chest},before);
  });

  for(const action of ['lootAll','depositAll','restock'])test(item+' '+action+' merges only the same species',()=>{
    const {g,chest}=setup();const from=action==='depositAll'?g.pack.cells:chest.slots,to=action==='depositAll'?chest.slots:g.pack.cells;
    for(const [i,species]of [undefined,'maple','jungle'].entries()) {
      from[i]=stack(item,8,species);to[i]=stack(item,MAX_STACK-1,species);
    }
    const before=totals(g,[chest]);
    assert.equal(chestBulk(g,chest,action),action==='restock'?3:24);
    for(let i=0;i<3;i++)assert.equal(to[i].count,MAX_STACK);
    if(action==='restock')for(let i=0;i<3;i++)assert.equal(from[i].count,7);
    else assert.deepEqual(to.slice(3,6).map(c=>[c.species,c.count]),[[undefined,7],['maple',7],['jungle',7]]);
    assert.deepEqual(totals(g,[chest]),before);
  });

  test(item+' stash keeps species while honoring favorites and quick references',()=>{
    const {g,chest}=setup();
    for(const [i,species]of [undefined,'maple','jungle'].entries())g.pack.cells[i]=stack(item,4,species);
    g.pack.cells[3]={...stack(item,5,'woodland'),favorite:true};g.pack.cells[4]=stack(item,6,'shade');g.pack.quick[1]={slot:4};
    chest.slots[0]=stack(item,998,'maple');const before=totals(g,[chest]);
    assert.equal(stash(g,[chest]),12);
    assert.deepEqual(g.pack.cells.slice(3,5),[{item,count:5,species:'woodland',favorite:true},{item,count:6,species:'shade'}]);
    assert.deepEqual(totals(g,[chest]),before);
    assert.equal(chest.slots[0].count,999);
    assert.deepEqual(chest.slots.slice(1,4).map(c=>[c.species,c.count]),[[undefined,4],['maple',3],['jungle',4]]);
  });

  test(item+' manual and shift cursor transfers keep different species separate',()=>{
    const {g,chest}=setup(),app={};g.pack.cells[0]=stack(item,4,'maple');chest.slots[0]=stack(item,4,'jungle');
    cursorClick(g,app,chest,false,0,false,{});
    assert.equal(cursorClick(g,app,chest,true,0,false,{}),false);
    assert.equal(cursorClick(g,app,chest,true,1,true,{}),true);
    assert.deepEqual(chest.slots[1],stack(item,1,'maple'));
    assert.deepEqual(g.pack.cells[0],stack(item,3,'maple'));
    assert.equal(cursorClick(g,app,chest,true,1,false,{}),true);
    assert.deepEqual(chest.slots[1],stack(item,4,'maple'));
    g.pack.cells[0]=stack(item,4);app.packSelection=null;
    assert.ok(cursorClick(g,app,chest,false,0,false,{shiftKey:true}));
    assert.deepEqual(chest.slots.slice(0,3),[stack(item,4,'jungle'),stack(item,4,'maple'),stack(item,4)]);
    assert.ok(cursorClick(g,app,chest,true,1,false,{shiftKey:true}));
    assert.deepEqual(g.pack.cells[0],stack(item,4,'maple'));
  });
}

test('chest serialization and sorting retain all wood variants and favorite positions',()=>{
  const {g,chest}=setup();g.chests=[chest];
  chest.slots[0]=stack('wood',2,'maple');chest.slots[1]=stack('plank',3,'jungle');chest.slots[2]=stack('wood',4);
  chest.slots[3]={...stack('wood',5,'green'),favorite:true};chest.slots[4]=stack('wood',6,'jungle');
  const before=totals(g,[chest]);const favorite=structuredClone(chest.slots[3]);
  assert.ok(chestBulk(g,chest,'sortChest'));
  assert.deepEqual(chest.slots[3],favorite);assert.deepEqual(totals(g,[chest]),before);
  const json=JSON.parse(JSON.stringify(chestDelta(g)));
  const restored=restoreChests({west:-16,east:16,top:-16,bottom:16},json.chests);
  assert.deepEqual(restored,[chest]);
  assert.deepEqual(totals(g,restored),before);
  restored[0].slots.find(c=>c?.species==='maple').count++;
  assert.deepEqual(totals(g,[chest]),before,'Restoration clones the saved cells');
});

test('#446 · wood and planks from all seven species and legacy stock survive storage and reload',()=>{
  const species=[undefined,'valley','woodland','shade','green','maple','jungle','mushroom'];
  const slots=['wood','plank'].flatMap(item=>species.map(id=>stack(item,3,id)));
  const base={...snapshot(createGame()),chests:[{id:1,x:264,y:208,slots}]};
  const g=createGame(base);
  assert.ok(g.used);
  for(let i=0;i<slots.length;i++)assert.equal(take(g,g.chests[0],i),3);
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(next.used);
  for(const cell of slots){
    const index=next.pack.cells.findIndex(c=>c?.item===cell.item && c.species===cell.species);
    assert.deepEqual(next.pack.cells[index],cell);
    assert.equal(deposit(next,next.chests[0],cell.item,false,index),3);
  }
  const last=createGame(JSON.parse(JSON.stringify(snapshot(next))));
  assert.ok(last.used);
  assert.deepEqual(last.chests[0].slots.slice(0,slots.length),slots);
});
