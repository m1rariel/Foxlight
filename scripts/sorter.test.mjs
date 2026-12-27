import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_STACK } from '../game/backpack.js';
import { CHEST_SIZE, chestDelta, restoreChests } from '../game/chests.js';
import { actions, configure, hint, init, update } from '../game/sorter.js';

const stack = (item,count = 1,extra = {}) => ({item,count,...extra});
function setup(...cells) {
  const chests = [4,9,12].map(id => ({id,x:id*16,y:16,slots:Array(CHEST_SIZE).fill(null)}));
  const g = {chests}, n = {kind:'sorter',x:64,y:32,on:false};
  const [source,a,b] = chests.map(c => c.slots);
  Object.assign(source,cells);
  init(g,n,{});
  return {g,n,source,a,b};
}

function signal(g,n,on,dt = 0) {
  update(g,n,on,dt);
  n.on = on;
}

function route(g,n,...buttons) {
  for (const id of buttons) {
    assert.ok(actions(g,n).some(action => action.id === id));
    assert.equal(configure(g,n,id),hint(g,n));
    assert.ok(hint(g,n).length <= 65);
  }
}

test('one lever edge routes two types, held signal and reload do not replay',()=>{
  const {g,n,source,a,b} = setup(stack('wood',5),stack('stone',8),stack('apple'));
  route(g,n,'source','target','item','target','target');
  assert.match(hint(g,n),/Сундук 4 · Камень > Сундук 12/);
  signal(g,n,false,1);
  assert.equal(source[0].count,5);
  assert.ok(!a.some(Boolean) && !b.some(Boolean));
  signal(g,n,true);
  assert.deepEqual(source.slice(0,3),[null,null,stack('apple')]);
  assert.deepEqual(a[0],stack('wood',5));
  assert.deepEqual(b[0],stack('stone',8));
  source[0] = stack('wood',2);
  signal(g,n,true,1);
  assert.equal(source[0].count,2);
  const raw = JSON.parse(JSON.stringify({n,...chestDelta(g)}));
  const world = {chests:restoreChests({west:0,east:500,top:0,bottom:100},raw.chests).reverse()};
  const loaded = {kind:'sorter',on:raw.n.on};
  init(world,loaded,raw.n);
  signal(world,loaded,true);
  assert.deepEqual(world.chests[2].slots,source);
  signal(world,loaded,false);
  signal(world,loaded,true,0.1);
  assert.equal(world.chests[2].slots[0],null);
  assert.deepEqual(world.chests[1].slots[0],stack('wood',7));
  assert.deepEqual(world.chests[0].slots[0],stack('stone',8));
  const after = chestDelta(world);
  signal(world,loaded,false);
  signal(world,loaded,true);
  assert.deepEqual(chestDelta(world),after);
});

test('full target leaves remainder accessible, other routes continue, favorites stay put',()=>{
  const {g,n,source,a,b} = setup(stack('wood',8),stack('stone'),stack('stone',2,{favorite:true}));
  route(g,n,'source','target','item','target','target');
  for (let i=0;i<a.length;i++) a[i]=stack('apple',MAX_STACK);
  a[0]=stack('wood',1,{favorite:true});
  a[1]=stack('wood',MAX_STACK-3);
  signal(g,n,true);
  assert.deepEqual(source.slice(0,3),[stack('wood',5),null,stack('stone',2,{favorite:true})]);
  assert.deepEqual(a[0],stack('wood',1,{favorite:true}));
  assert.equal(a[1].count,MAX_STACK);
  assert.deepEqual(b[0],stack('stone'));
  const full = chestDelta(g);
  signal(g,n,false);
  signal(g,n,true);
  assert.deepEqual(chestDelta(g),full);
  a[2]=null;
  signal(g,n,false);
  signal(g,n,true);
  assert.deepEqual(a[2],stack('wood',5));
  assert.equal(source[0],null);
});

test('preserves species, unique items and worn bows, filling compatible stacks first',()=>{
  const bow = stack('bow',1,{bowId:42,durability:37,wearQuarter:2});
  const unique = stack('stone',1,{instanceId:'rare',rarity:2});
  const maple = count => stack('wood',count,{species:'maple'});
  const {g,n,source,a} = setup(maple(6),bow,unique,maple(2));
  a[8]=stack('wood',2,{species:'shade'});
  a[9]=maple(MAX_STACK-3);
  a[10]=stack('bow');
  a[11]=stack('stone');
  route(g,n,'source','target','item','target','item','target');
  signal(g,n,true);
  assert.ok(!source.some(Boolean));
  assert.deepEqual(a.slice(0,3),[maple(5),bow,unique]);
  assert.deepEqual(a.slice(8,12),[stack('wood',2,{species:'shade'}),maple(MAX_STACK),stack('bow'),stack('stone')]);
});

test('rules can be removed after sorting and do not leak between sources',()=>{
  const {g,n,source,a,b} = setup(stack('apple'));
  route(g,n,'source','target');
  signal(g,n,true);
  signal(g,n,false);
  route(g,n,'source');
  assert.match(hint(g,n),/Яблоко > без правила/);
  route(g,n,'source','source');
  assert.match(hint(g,n),/Яблоко > Сундук 9/);
  route(g,n,'target','target');
  assert.match(hint(g,n),/Положи предмет/);
  assert.deepEqual(n.rules,[]);
  source[0]=stack('apple');
  assert.match(hint(g,n),/Яблоко > без правила/);
  signal(g,n,true);
  assert.deepEqual(source[0],stack('apple'));
  assert.deepEqual(a[0],stack('apple'));
  assert.ok(!b.some(Boolean));
});

test('invalid, missing and self destinations cannot consume items or change base fields',()=>{
  const {g,n,source} = setup(stack('wood'));
  init(g,n,{on:true,x:0,sourceId:4,rules:[null,...[4,99,'9'].map(targetId=>({sourceId:4,item:'wood',targetId}))]});
  assert.equal(n.on,false);
  assert.equal(n.x,64);
  assert.deepEqual(n.rules,[]);
  route(g,n,'target');
  g.chests.splice(1,1);
  signal(g,n,true);
  assert.deepEqual(source[0],stack('wood'));
  g.chests=[];
  route(g,n,'source','item','target');
  assert.ok(actions(g,n).length <= 3 && actions(g,n).every(a=>a.label.length<=14));
});

test('named chests, long IDs and in-place restore keep the route readable',()=>{
  const {g,n} = setup(stack('ironOre'));
  g.chests[0].name='Приём материалов';
  g.chests[1].id=Number.MAX_SAFE_INTEGER;
  route(g,n,'source','target');
  init(g,n,n);
  assert.match(hint(g,n),/Приём.*Железная руда > 9007199254740991/);
  assert.ok(hint(g,n).length<=65);
});

test('mounting on a live input consumes one edge and leaves n.on to the caller',()=>{
  const {g,n,source,a} = setup(stack('ore',3));
  route(g,n,'source','target');
  update(g,n,true,0);
  assert.equal(n.on,false);
  assert.equal(source[0],null);
  assert.deepEqual(a[0],stack('ore',3));
  n.on = true;
  source[0] = stack('ore',2);
  signal(g,n,true,0);
  assert.deepEqual(source[0],stack('ore',2));
  update(g,n,false,0);
  assert.equal(n.on,true);
  n.on = false;
  signal(g,n,true,0);
  assert.equal(source[0],null);
  assert.deepEqual(a[0],stack('ore',5));
});

test('adding, retargeting and removing a rule preserve earlier shallow snapshots',()=>{
  const {g,n} = setup(stack('wood'));
  route(g,n,'source');
  const empty = {...n};
  route(g,n,'target');
  const second = {...n};
  route(g,n,'target');
  const third = {...n};
  route(g,n,'target');
  assert.deepEqual(second.rules,[{sourceId:4,item:'wood',targetId:9}]);
  assert.deepEqual(third.rules,[{sourceId:4,item:'wood',targetId:12}]);
  assert.deepEqual(empty.rules,[]);
  assert.deepEqual(n.rules,[]);
});

test('a malformed item type cannot prevent restoration of the next sorting rule',()=>{
  const {g,n} = setup(stack('wood'));
  const valid = {sourceId:4,item:'wood',targetId:9};
  const rules = [{...valid,item:{toString:null}},{...valid,item:['wood']},valid];
  init(g,n,JSON.parse(JSON.stringify({sourceId:4,rules})));
  assert.deepEqual(n.rules,[valid]);
});
