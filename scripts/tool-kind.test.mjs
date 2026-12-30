import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, promptFor } from '../game/world.js';
import { presets } from '../game/difficulty.js';
import { addStock, stockCount } from '../game/inventory.js';
import { take } from '../game/chest-transfer.js';
import { editPack } from '../game/pack-controls.js';
import { editBlock } from '../game/terrain.js';

function recover(item) {
  const g=createGame(undefined,'wolf',{seed:42,size:'small',generatorVersion:9},{...presets[3],permanent:false});
  g.chests.push({id:1,x:144,y:208,slots:[{item,count:1}]});
  Object.assign(g.h,{hp:1,conditions:{poison:{remaining:2,next:STEP}}});
  tick(g,STEP);
  assert.ok(g.respawn>0);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.ok(loaded.used && loaded.pack.cells.every(c=>!c));
  assert.equal(take(loaded,loaded.chests[0],0),1);
  assert.equal(stockCount(loaded,item),1);
  assert.ok(!loaded.gear.mainHand);
  return loaded;
}

function equip(g,item) {
  const app={mode:'pack'};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.ok(editPack(g,app,'wear:mainHand'));
  assert.equal(g.h.seriesTool.item,item);
}

function holdUse(g) {
  for(let i=0;i<165;i++) tick(g,STEP,{use:true});
}

for(const item of ['gearR059','gearR060','gearR061','gearR062']) {
  for(const worn of [false,true]) test('#593 · E at stone with only '+item+(worn?' equipped':' in the bag'),()=>{
    const g=recover(item);
    const ore=g.nodes.find(n=>n.kind==='ore');
    Object.assign(g.h,{x:ore.x-15,y:ore.y,grounded:true});
    assert.equal(promptFor(g)?.entity,ore);
    if(worn) equip(g,item);
    const hp=ore.hp;
    holdUse(g);
    const pick=item==='gearR059';
    assert.equal(stockCount(g,'stone'),pick?1:0);
    assert.equal(ore.hp,pick?0:hp);
  });
}

test('#593 · recovered hammer removes furniture without a pickaxe',()=>{
  const g=recover('gearR061');
  equip(g,'gearR061');
  Object.assign(g.h,{x:264,y:208,grounded:true});
  assert.equal(addStock(g,'table',1),1);
  const block={x:272,y:192};
  assert.ok(editBlock(g,{...block,material:'table',place:true}));
  tick(g,STEP,{block});
  for(let i=0;i<90;i++) tick(g,STEP);
  assert.equal(g.decor.length,0);
  assert.equal(stockCount(g,'table'),1);
});

test('#593 · recovered shovel digs sand without a pickaxe',()=>{
  const g=recover('gearR062');
  equip(g,'gearR062');
  const sand=g.workshopSites.find(t=>t.item==='sand');
  Object.assign(g.h,{x:sand.x,y:sand.y,grounded:true});
  assert.equal(promptFor(g)?.entity,sand);
  holdUse(g);
  assert.equal(stockCount(g,'sand'),1);
  assert.ok(sand.cooldown>0);
});
