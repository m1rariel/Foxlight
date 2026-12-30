import test from 'node:test';
import assert from 'node:assert/strict';
import { nearbyChests, CHEST_SIZE } from '../game/chests.js';
import { stash, take } from '../game/chest-transfer.js';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { CELL } from '../game/grid.js';
import { editPack } from '../game/pack-controls.js';
import { addStock, stockCount } from '../game/inventory.js';
import { placeChest, placeStation, placeWorkbench } from '../game/chest-placement.js';

test('Nearby storage uses both coordinates, includes the edge and preserves original order',()=>{
  const g=createGame();
  const {x,y}=g.h;
  g.chests=[{id:1,x,y:y+6*CELL},{id:2,x:x+2*CELL,y},{id:3,x:x+1,y:y+6*CELL}];
  assert.deepEqual(nearbyChests(g).map(c=>c.id),[2,1]);
  assert.deepEqual(g.chests.map(c=>c.id),[1,2,3]);
});

test('Stale chest ids cannot withdraw from distant storage',()=>{
  const g=createGame();
  const far={id:3,x:g.h.x+9*CELL,y:g.h.y,slots:Array(CHEST_SIZE).fill(null)};
  far.slots[0]={item:'wood',count:55};
  g.chests=[far];
  const app={chestOpen:true,chestId:3};
  for (const id of ['take:0','deposit:apple','stash']) assert.equal(editPack(g,app,id,false),false);
  assert.equal(far.slots[0].count,55);
  assert.equal(stockCount(g,'wood'),0);
  assert.equal(stockCount(g,'apple'),2);
});

for(const version of [1,2]) test('Storage conserves each resource and remainder across reload v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const initial=snapshot(createGame(undefined,'fox',spec));
  const chests=[240,288,800].map((x,i)=>({id:i+1,x,y:208,slots:Array(CHEST_SIZE).fill(null)}));
  for(const c of chests.slice(0,2)) for(let i=1;i<CHEST_SIZE;i++) c.slots[i]={item:'ore',count:999};
  chests[1].slots[0]={item:'wood',count:504};
  chests[2].slots[2]={item:'wood',count:27};
  const g=createGame({...initial,bag:[0,999,999,0],fruit:2,chests});
  editPack(g,{},'cell:2',false,{altKey:true});
  assert.equal(nearbyChests(g).length,2);
  assert.equal(stash(g,nearbyChests(g)),999+495);
  const saved=snapshot(g);
  const loaded=createGame(saved);
  assert.deepEqual(loaded.chests[2],chests[2]);
  assert.equal(stockCount(loaded,'apple'),2);
  assert.equal(loaded.pack.cells.find(c=>c?.item==='apple').favorite,true);
  for(const [item,expected] of [['stone',999],['wood',1503]]) {
    const stored=nearbyChests(loaded).flatMap(c=>c.slots).reduce((sum,s)=>sum+(s?.item===item?s.count:0),0);
    assert.equal(stored+stockCount(loaded,item),expected);
  }
  assert.equal(stockCount(loaded,'wood'),504);
  assert.equal(take(loaded,loaded.chests[0],0,true),1);
  assert.equal(saved.chests[0].slots[0].count,999);
  assert.equal(stockCount(loaded,'stone'),1);
});

test('Three crafted chests: fill two, keep marked apples and leave the remote deposit intact',()=>{
  const g=createGame({...snapshot(createGame()),x:264,bag:[0,1503,22,0],dirt:999});
  const app={};
  const use=id=>editPack(g,app,id,false);
  const walk=(direction,steps)=>{
    use('chestCraft');
    use('chests');
    for(let i=0;i<steps+30;i++) tick(g,STEP,{[direction]:i<steps});
    use('chests');
    use('chestCraft');
    use('recipe:R002');
  };
  const apple=g.pack.cells.findIndex(cell=>cell?.item==='apple');
  editPack(g,app,'cell:'+apple,false,{altKey:true});
  use('chests');
  use('chestCraft');
  for(const id of ['makeWorkbench','placeWorkbench','recipe:R002','makeChest','makeChest','makeChest','placeChest'])
    assert.equal(use(id),!id.startsWith('recipe:'),id);
  assert.equal(stockCount(g,'wood'),0);
  walk('left',2);
  assert.ok(use('placeChest'));
  walk('left',111);
  assert.ok(use('placeChest'));
  assert.equal(stockCount(g,'chest'),0);
  use('chestCraft');
  editPack(g,app,'deposit:stone:'+g.pack.cells.findIndex(c=>c?.item==='stone'),true);
  assert.ok(editPack(g,app,'take:0'));
  const remote=structuredClone(g.chests[2]);
  assert.equal(remote.slots[0].count,1);
  use('chestCraft');
  walk('right',113);
  use('chestCraft');
  assert.equal(nearbyChests(g).length,2);
  // Reserve the added capacity separately from the resources used to craft the chests.
  for(const c of nearbyChests(g)) for(let i=1;i<CHEST_SIZE;i++) c.slots[i]={item:'ore',count:999};
  assert.ok(use('stash'));
  const loaded=createGame(snapshot(g));
  assert.deepEqual(loaded.chests[2],remote);
  assert.equal(stockCount(loaded,'apple'),2);
  assert.ok(loaded.pack.cells.some(c=>c?.item==='apple'&&c.favorite));
  assert.equal(stockCount(loaded,'stone'),503);
  assert.equal(stockCount(loaded,'dirt'),0);
  const all=loaded.chests.flatMap(c=>c.slots);
  for(const [item,expected] of [['stone',1503],['dirt',999]])
    assert.equal(stockCount(loaded,item)+all.reduce((n,s)=>n+(s?.item===item?s.count:0),0),expected);
});

for(const version of [1,2]) test('Legacy eight slots migrate to forty and the last slot transfers across restart v'+version,()=>{
  const spec=version===2?{seed:147,size:'small',generatorVersion:6}:undefined;
  const legacy=Array.from({length:8},(_,i)=>({item:'stone',count:i+1}));
  const g=createGame({...snapshot(createGame(undefined,'fox',spec)),bag:[0,0,2,0],
    chests:[{id:1,x:280,y:208,slots:legacy}]});
  assert.equal(CHEST_SIZE,40);
  assert.equal(g.chests[0].slots.length,40);
  assert.deepEqual(g.chests[0].slots.slice(0,8),legacy);
  assert.deepEqual(g.chests[0].slots.slice(8),Array(32).fill(null));
  for(let i=8;i<39;i++) g.chests[0].slots[i]={item:'ore',count:999};
  const app={chestOpen:true,chestId:1};
  assert.ok(editPack(g,app,'deposit:wood:0',false,{shiftKey:true}));
  assert.deepEqual(g.chests[0].slots[39],{item:'wood',count:2});
  const saved=snapshot(g),loaded=createGame(saved);
  assert.deepEqual(loaded.chests,g.chests);
  editPack(loaded,app,'take:39',true);
  assert.ok(editPack(loaded,app,'deposit::0'));
  assert.equal(stockCount(loaded,'wood'),1);
  assert.equal(loaded.chests[0].slots[39].count,1);
  assert.ok(editPack(loaded,app,'take:39',false,{shiftKey:true}));
  assert.equal(stockCount(loaded,'wood'),2);
  assert.equal(loaded.chests[0].slots[39],null);
  assert.equal(saved.chests[0].slots[39].count,2);
});

test('only chest placement needs a free chest ID after loading',()=>{
  for(const id of [1,Number.MAX_SAFE_INTEGER]) for(const item of ['chest','workbench','furnace']) {
    const start=createGame();
    Object.assign(start.h,{x:264,y:208,grounded:true,face:1});
    start.chests.push({id,x:200,y:208,slots:Array(CHEST_SIZE).fill(null)});
    assert.equal(addStock(start,item,1),1);
    const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
    const g=reload(start);
    const allowed=item!=='chest' || id===1;
    const place={chest:placeChest,workbench:placeWorkbench,furnace:placeStation}[item];
    assert.equal(place(g,item),allowed,item+' · '+id);
    const result=reload(g);
    assert.equal(stockCount(result,item),allowed?0:1);
    assert.deepEqual(result.chests.map(c=>c.id),item==='chest'&&allowed?[1,2]:[id]);
    assert.equal(result.workbenches.length,item==='workbench'?1:0);
    assert.equal(result.stations.filter(s=>s.item==='furnace').length,item==='furnace'?1:0);
  }
});
