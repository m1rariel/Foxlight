import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame,snapshot } from '../game/world.js';
import { acquiredPlanIds,clickBlueprint,openBlueprint,unlockBlueprint } from '../game/blueprint.js';
import { buyBlueprint,quoteBlueprint } from '../game/village-trade.js';
import { addStock,stockCount } from '../game/inventory.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { W,H } from '../game/art.js';
import { materialAt } from '../game/grid.js';

// Small synthetic offers isolate the transaction contract from building geometry.
const plan={width:1,height:1,parts:[{x:0,y:0,layer:'front',item:'stone'}]};
const setup=()=>{
  const g=createGame();
  const offer={id:'test-house',kind:'common',price:3,plan};
  const seller={role:'architect',x:g.h.x,y:g.h.y,offers:[offer]};
  return {g,seller,offer};
};

test('A clear coin quote grants a permanent preview once, keeping building materials separate',()=>{
  const {g,seller,offer}=setup();
  addStock(g,'stone',2);
  g.coins=offer.price-1;
  const quote=quoteBlueprint(g,seller,offer.id);
  assert.equal(quote.price,offer.price);
  assert.equal(quote.owned,false);
  assert.equal(buyBlueprint(g,quote).status,'insufficient');
  assert.equal(g.coins,offer.price-1);
  assert.equal(stockCount(g,'stone'),2);
  assert.deepEqual(acquiredPlanIds(g),[]);

  g.coins=offer.price;
  const approved=quoteBlueprint(g,seller,offer.id);
  const bought=buyBlueprint(g,approved);
  assert.equal(bought.status,'bought');
  assert.equal(bought.editor.stage,'preview');
  assert.deepEqual(bought.editor.plan,plan);
  assert.equal(g.coins,0);
  assert.equal(stockCount(g,'stone'),2);

  g.coins=offer.price;
  assert.equal(buyBlueprint(g,approved).status,'unavailable');
  assert.equal(buyBlueprint(g,quoteBlueprint(g,seller,offer.id)).status,'owned');
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.deepEqual(acquiredPlanIds(loaded),[offer.id]);
  assert.deepEqual(openBlueprint(loaded).plan,plan);
  assert.equal(loaded.coins,offer.price);
});

test('Wrong seller, dropped or changed quote and invalid plans are rejected before debiting coins',()=>{
  const {g,seller,offer}=setup();
  g.coins=10;
  assert.equal(quoteBlueprint(g,{...seller,role:'merchant'},offer.id),null);
  assert.equal(quoteBlueprint(g,{...seller,role:'carpenter'},offer.id),null);
  offer.kind='rare';
  assert.equal(quoteBlueprint(g,seller,offer.id),null);
  const merchant={...seller,role:'merchant'};
  const quote=quoteBlueprint(g,merchant,offer.id);
  const second=quoteBlueprint(g,merchant,offer.id);
  assert.equal(buyBlueprint(g,quote).status,'unavailable');
  g.h.x+=20;
  assert.equal(buyBlueprint(g,second).status,'unavailable');
  g.h.x-=20;
  const stale=quoteBlueprint(g,merchant,offer.id);
  offer.price++;
  assert.equal(buyBlueprint(g,stale).status,'unavailable');
  offer.plan={width:-1};
  assert.equal(buyBlueprint(g,quoteBlueprint(g,merchant,offer.id)).status,'unavailable');
  offer.kind='unique';
  assert.equal(quoteBlueprint(g,merchant,offer.id),null);
  assert.deepEqual(acquiredPlanIds(g),[]);
  assert.equal(g.coins,10);
});

test('Rewarded and purchased plans remain selectable along with the old single-project save',()=>{
  const {g,seller,offer}=setup();
  const second={...plan,parts:[{...plan.parts[0],item:'dirt'}]};
  g.purchasedBlueprint=plan;
  g.coins=10;
  assert.equal(buyBlueprint(g,quoteBlueprint(g,seller,offer.id)).status,'bought');
  assert.ok(unlockBlueprint(g,'test-reward',second));
  assert.equal(unlockBlueprint(g,'test-reward',plan),false);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const app={blueprint:openBlueprint(loaded)};
  assert.equal(app.blueprint.id,null);
  clickBlueprint(loaded,app,0,0,false,'blueprint-next');
  assert.equal(app.blueprint.id,offer.id);
  clickBlueprint(loaded,app,0,0,false,'blueprint-next');
  assert.equal(app.blueprint.id,'test-reward');
  assert.deepEqual(app.blueprint.plan,second);
  clickBlueprint(loaded,app,0,0,false,'blueprint-next');
  assert.equal(app.blueprint.id,null);
});


test('Minus opens a restored project and building spends only the construction stock',()=>{
  const {g,seller,offer}=setup();
  addStock(g,'stone',2);
  g.coins=5;
  assert.equal(buyBlueprint(g,quoteBlueprint(g,seller,offer.id)).status,'bought');
  const save=snapshot(g);
  const key='foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(save)]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>app.frame(now+=80,W,H);
  function click(x,y) {app.pointerDown(0,x,y,false,false);app.release(0);frame();}
  frame();
  app.keyDown('Minus');app.release('Minus');frame();
  assert.equal(app.status().mode,'blueprint');
  const camera=viewport(createGame(save));
  click(328-camera.x,184-camera.y);
  const button=Array.from({length:W},(_,x)=>x).find(x=>app.point(x,12)?.id==='blueprint-build');
  assert.notEqual(button,undefined);
  click(button,12);
  assert.equal(app.status().mode,'play');
  const loaded=createGame(JSON.parse(files.get(key)));
  assert.equal(materialAt(loaded.grid,328,184,'front'),'stone');
  assert.equal(stockCount(loaded,'stone'),1);
  assert.equal(loaded.coins,2);
  assert.deepEqual(openBlueprint(loaded).plan,plan);
});
