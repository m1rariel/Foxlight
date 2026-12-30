import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackpack, copyStack, move, put, sortBackpack, serialize, restore, useQuick } from '../game/backpack.js';
import { insert, withdraw, stockRoom, stockPlan } from '../game/stock.js';
import { CHEST_SIZE, chestDelta, restoreChests, validChestStack } from '../game/chests.js';
import { deposit, take, stash } from '../game/chest-transfer.js';
import { chestBulk } from '../game/chest-bulk.js';
import { cursorClick } from '../game/stack-cursor.js';
import { identifyBow, restoreBowIds } from '../game/bow.js';

const worn=(count=1)=>({item:'bow',count,durability:0,bowId:17});
const game=()=>({pack:createBackpack(),quickSlot:-1});
const chest=()=>({id:1,x:0,y:0,slots:Array(CHEST_SIZE).fill(null)});
const all=(g,c)=>[...g.pack.cells,...(c?.slots??[])].filter(Boolean);

test('#418 · first equip skips distant chest IDs and reuses gaps after duplicate recovery',()=>{
  const g=game(),far=chest();
  far.x=8000;
  g.chests=[far];
  const numbered=bowId=>({...worn(),bowId});
  g.pack.cells[0]=numbered(1);
  far.slots[0]=numbered(1);
  far.slots[1]=numbered(4);
  far.slots[39]=numbered(2);
  restoreBowIds(g);
  assert.equal(g.pack.cells[0].bowId,1);
  assert.equal(far.slots[0].bowId,undefined);
  const bow=g.pack.cells[1]=far.slots[0];
  far.slots[0]=null;
  assert.equal(identifyBow(g,bow),3);
  assert.equal(identifyBow(g,{item:'bow',count:1}),5);
  far.slots[39]=null;
  assert.equal(identifyBow(g,bow),3);
  assert.equal(identifyBow(g,{item:'bow',count:1}),2);
  assert.equal(bow.durability,0);
});

function preserved(g,c,count=3) {
  const stacks=all(g,c).filter(s=>s.item==='bow');
  assert.equal(stacks.reduce((sum,s)=>sum+s.count,0),count);
  assert.equal(stacks.filter(s=>s.bowId===17).length,1);
  assert.equal(stacks.filter(s=>s.durability===0).length,1);
  assert.ok(stacks.filter(s=>s.bowId!==17).every(s=>s.durability===undefined));
}

test('new bows occupy separate cells and report one unit of room per empty cell',()=>{
  const g=game();
  assert.equal(insert(g.pack,'bow',3),3);
  assert.deepEqual(g.pack.cells.slice(0,3),Array.from({length:3},()=>({item:'bow',count:1})));
  assert.equal(stockRoom(g,'bow'),27);
  assert.equal(insert(g.pack,'bow',30),27);
  assert.equal(stockRoom(g,'bow'),0);
  assert.equal(stockPlan(g,[],[{item:'bow',count:1}]),null);
  assert.equal(put(g.pack,0,{item:'bow',count:1}),g.pack);
  assert.equal(move(g.pack,{slot:0},{slot:1}),g.pack);
});

test('copy, legacy restore, sorting and quick references preserve the same bow',()=>{
  const g=game();g.pack.cells[9]=worn(3);g.pack.quick[0]={slot:9};
  assert.deepEqual(copyStack(g.pack.cells[9]),worn(3));
  g.pack=restore(serialize(sortBackpack(g.pack)));
  assert.deepEqual(g.pack.cells[0],worn(3));
  assert.deepEqual(g.pack.quick[0],{slot:0});
  g.pack=move(g.pack,{slot:0},{slot:8});
  assert.deepEqual(g.pack.cells[8],worn(3));preserved(g);
  const next=useQuick(g.pack,0);
  assert.deepEqual(next.cells[8],{item:'bow',count:2});
});

test('stock withdrawal removes metadata only with the first bow from a legacy stack',()=>{
  const g=game();g.pack.cells[0]=worn(3);
  assert.equal(withdraw(g.pack,'bow',1,0),1);
  assert.deepEqual(g.pack.cells[0],{item:'bow',count:2});
});

test('deposit and take split legacy bows without duplicating wear or identity',()=>{
  const g=game(),c=chest();g.pack.cells[0]=worn(3);
  assert.equal(deposit(g,c,'bow',true,0),1);preserved(g,c);
  assert.deepEqual(g.pack.cells[0],{item:'bow',count:2});
  assert.equal(deposit(g,c,'bow',false,0),2);preserved(g,c);
  assert.deepEqual(c.slots.slice(0,2),[worn(),{item:'bow',count:2}]);
  assert.equal(take(g,c,0),1);preserved(g,c);
  assert.equal(take(g,c,1),2);preserved(g,c);
  assert.ok(g.pack.cells.some(s=>s?.count===2));
});

test('taking one from a legacy chest gives the worn bow and leaves fresh remainder',()=>{
  const g=game(),c=chest();c.slots[0]=worn(3);
  assert.equal(take(g,c,0,true),1);preserved(g,c);
  assert.deepEqual(c.slots[0],{item:'bow',count:2});
  assert.deepEqual(g.pack.cells[0],worn());
});

test('bulk deposit, loot, restock and sorting never merge individual bows',()=>{
  const g=game(),c=chest();g.pack.cells[0]=worn();g.pack.cells[1]={item:'bow',count:2};
  assert.equal(chestBulk(g,c,'depositAll'),3);preserved(g,c);
  chestBulk(g,c,'sortChest');preserved(g,c);
  g.pack.cells[0]={item:'bow',count:1};
  assert.equal(chestBulk(g,c,'restock'),0);preserved(g,c,4);
  assert.equal(chestBulk(g,c,'lootAll'),3);preserved(g,c,4);
  assert.equal(g.pack.cells.filter(s=>s?.item==='bow').length,3);
});

test('stash preserves favorites, quick links and each bow identity',()=>{
  const g=game(),c=chest();g.pack.cells[0]=worn(3);
  g.pack.quick[0]={slot:0};
  assert.equal(stash(g,[c]),0);
  g.pack.quick[0]=null;g.pack.cells[0].favorite=true;
  assert.equal(stash(g,[c]),0);
  delete g.pack.cells[0].favorite;
  assert.equal(stash(g,[c]),3);preserved(g,c);
  assert.deepEqual(c.slots[0],worn(3));
});

test('cursor splitting, same-item swapping and shift transfers preserve worn bow',()=>{
  const g=game(),c=chest(),app={};g.pack.cells[0]=worn(3);
  const click=(inChest,slot,secondary=false,modifiers={})=>cursorClick(g,app,c,inChest,slot,secondary,modifiers);
  click(false,0,true);assert.equal(click(true,0),true);preserved(g,c);
  assert.deepEqual(g.pack.cells[0],{item:'bow',count:2});
  click(true,0);assert.equal(click(false,0),true);preserved(g,c);
  assert.deepEqual(g.pack.cells[0],worn());
  assert.equal(click(false,0,false,{shiftKey:true}),true);preserved(g,c);
  assert.equal(c.slots.filter(s=>s?.item==='bow').length,2);
});

test('chest save and restore retain exhausted bow, bowId and old stack count',()=>{
  const c=chest();c.slots[0]=worn(3);
  const data=JSON.parse(JSON.stringify(chestDelta({chests:[c]})));
  const loaded=restoreChests({west:-100,east:100,top:-100,bottom:100},data.chests);
  assert.deepEqual(loaded[0].slots[0],worn(3));
});

test('full destinations refuse bows without consuming or changing their durability',()=>{
  const g=game(),c=chest();g.pack.cells[0]=worn();
  c.slots=c.slots.map(()=>({item:'bow',count:1}));
  const before=JSON.stringify([g.pack,c]);
  assert.equal(deposit(g,c,'bow',true,0),0);
  assert.equal(chestBulk(g,c,'depositAll'),0);
  assert.equal(stash(g,[c]),0);
  assert.equal(JSON.stringify([g.pack,c]),before);
});

test('bow metadata validates boundaries without changing non-bow stacks',()=>{
  for(const durability of [0,1,99,100,undefined]) {
    assert.equal(validChestStack({item:'bow',count:1,durability}),true);
  }
  for(const durability of [-1,101,1.5,'0',null,Infinity]) {
    const stack={item:'bow',count:1,durability};
    assert.equal(validChestStack(stack),false);
    assert.equal(put(createBackpack(),0,stack).cells[0],null);
  }
  for(const bowId of [0,-1,1.5,Number.MAX_SAFE_INTEGER+1,'1',null]) {
    assert.equal(validChestStack({item:'bow',count:1,bowId}),false);
  }
});

test('mixed repeated transfers conserve legacy bows and exactly one exhausted identity',()=>{
  const g=game(),c=chest();g.pack.cells[0]=worn(3);
  insert(g.pack,'bow',10);
  let seed=192;
  const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  for(let i=0;i<300;i++) {
    const slot=g.pack.cells.findIndex(s=>s?.item==='bow');
    const stored=c.slots.findIndex(s=>s?.item==='bow');
    switch(random(6)) {
      case 0: if(slot>=0)deposit(g,c,'bow',!!random(2),slot);break;
      case 1: if(stored>=0)take(g,c,stored,!!random(2));break;
      case 2: chestBulk(g,c,'depositAll');break;
      case 3: chestBulk(g,c,'lootAll');break;
      case 4: stash(g,[c]);break;
      case 5: g.pack=sortBackpack(g.pack);chestBulk(g,c,'sortChest');break;
    }
    preserved(g,c,13);
  }
});
