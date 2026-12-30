import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame,snapshot,tick,STEP } from '../game/world.js';
import { addStock,bindQuick,removeStock,stockCount,stockRoom } from '../game/inventory.js';
import { castFishing,cycleFishingMode,fishingChoice,tickFishing } from '../game/fishing.js';
import { fishingRod } from '../game/fishing-items.js';
import { FISHING_XP,MAX_LEVEL,MAX_XP,levelFor } from '../game/professions.js';
import { selectSlot } from '../game/pack-controls.js';
import { deposit,take } from '../game/chest-transfer.js';
import { CHEST_SIZE } from '../game/chests.js';
import { daySeconds } from '../game/calendar.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { W,H } from '../game/art.js';

const aim={x:2024,y:162}, quick=5;
const create=(rod=true)=>{
  // Isolate individual attempts on the real lake used by the full crafting route.
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  Object.assign(g.h,{x:2000,y:160,grounded:true});
  if (rod) {
    assert.equal(addStock(g,fishingRod,1),1);
    assert.ok(bindQuick(g,quick,{slot:g.pack.cells.findIndex(c=>c?.item===fishingRod)}));
    assert.ok(selectSlot(g,{},quick));
  }
  return g;
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const press={attack:true,press:true};
function waitForBite(g) {
  for (let i=0;i<360 && g.fishing?.phase==='wait';i++) tick(g,STEP,{attack:true});
  assert.equal(g.fishing?.phase,'bite');
}
function cast(g) {
  tick(g,STEP,{...press,bowAim:aim});
  assert.equal(g.fishing?.phase,'wait');
}

test('The regular game command needs a rod and a separate timely press, then awards one stocked catch',()=>{
  const g=create();
  cast(g);
  tick(g,STEP,press);
  assert.equal(g.fishing,null);
  assert.equal(g.professions.fishing.xp,0);
  cast(g);
  for (let i=0;i<400;i++) tick(g,STEP,{attack:true});
  assert.equal(g.fishing,null);
  assert.equal(stockCount(g,'fish'),0);
  assert.equal(g.professions.fishing.xp,0);
  cast(g);
  waitForBite(g);
  tick(g,STEP,press);
  assert.equal(g.fishing,null);
  assert.equal(stockCount(g,'fish'),1);
  assert.equal(g.professions.fishing.xp,FISHING_XP);
  cast(g);
  waitForBite(g);
  const loaded=reload(g);
  assert.equal(loaded.professions.fishing.xp,FISHING_XP);
  assert.equal(stockCount(loaded,'fish'),1);
  assert.equal(loaded.fishing,undefined);
});

test('Absent rod, unsafe bank or water target, ice and interrupted actions reject the cast or catch',()=>{
  assert.equal(castFishing(create(false),aim),false);
  const g=create();
  for (const point of [{x:2000,y:160},{x:2144,y:176},{x:2024,y:140}]) {
    assert.equal(castFishing(g,point),false);
  }
  g.clock=80+8*daySeconds;
  assert.equal(castFishing(g,aim),false);
  g.clock=90;
  cast(g);
  tick(g,STEP,{left:true});
  assert.equal(g.fishing,null);
  assert.equal(g.professions.fishing.xp,0);
  g.h.x=2000;
  g.h.vx=0;
  cast(g);
  removeStock(g,fishingRod,1);
  tick(g,STEP);
  assert.equal(g.fishing,null);
  assert.equal(g.professions.fishing.xp,0);
});

test('A full backpack grants no experience, and moving a caught fish through a chest grants none',()=>{
  const g=create();
  addStock(g,'stone',stockRoom(g,'stone'));
  cast(g);
  waitForBite(g);
  tick(g,STEP,press);
  assert.equal(g.toast,'Нет места для улова');
  assert.equal(g.professions.fishing.xp,0);
  removeStock(g,'stone',999);
  cast(g);
  waitForBite(g);
  tick(g,STEP,press);
  const chest={slots:Array(CHEST_SIZE).fill(null)};
  assert.equal(deposit(g,chest,'fish'),1);
  assert.equal(stockCount(g,'fish'),0);
  assert.equal(take(g,chest,0),1);
  assert.equal(g.professions.fishing.xp,FISHING_XP);
});

test('Rare fish require active tracking, legendary fish require steady line and reeling after fatigue',()=>{
  const g=create();
  const landCommon=()=>{
    cast(g);
    assert.equal(g.fishing.kind,'common');
    waitForBite(g);
    tick(g,STEP,press);
  };
  const hook=kind=>{
    cast(g);
    assert.equal(g.fishing.kind,kind);
    assert.equal(cycleFishingMode(g,1),false);
    waitForBite(g);
    tick(g,STEP,press);
    assert.equal(g.fishing.phase,kind);
  };
  assert.equal(cycleFishingMode(g,1),false);
  landCommon();
  assert.equal(cycleFishingMode(g,1),false);
  landCommon();
  assert.equal(g.professions.fishing.xp,10);
  assert.equal(cycleFishingMode(g,1),true);
  hook('rare');
  for (let i=0;i<2000 && g.fishing;i++) tick(g,STEP);
  assert.equal(stockCount(g,'rareFish'),0);
  hook('rare');
  for (let i=0;i<650 && g.fishing;i++) {
    const {fish,position}=g.fishing;
    tick(g,STEP,{left:position>fish+.015,right:position<fish-.015});
  }
  assert.equal(stockCount(g,'rareFish'),1);
  assert.equal(g.professions.fishing.xp,15);
  assert.deepEqual(fishingChoice(g).modes.map(mode=>mode.id),['common','rare']);
  assert.equal(cycleFishingMode(g,-1),true);
  for (let i=0;i<5;i++) landCommon();
  assert.equal(g.professions.fishing.xp,40);
  assert.equal(cycleFishingMode(g,-1),true);
  hook('legendary');
  for (let i=0;i<800 && g.fishing;i++) tick(g,STEP,{attack:true});
  assert.equal(stockCount(g,'legendaryFish'),0);
  hook('legendary');
  for (let i=0;i<740 && g.fishing?.progress<1;i++) tick(g,STEP,{attack:g.fishing.tension<.58});
  assert.equal(g.fishing?.progress,1);
  assert.equal(stockCount(g,'legendaryFish'),0);
  for (let i=0;i<1200 && g.fishing;i++) tick(g,STEP,{attack:g.fishing.tension<.65});
  assert.equal(stockCount(g,'legendaryFish'),1);
  assert.equal(g.professions.fishing.xp,45);
});

test('Only delivered catches accumulate fishing XP and level ten still grants fish after reload',()=>{
  let g=create();
  const landed=()=>{
    assert.ok(castFishing(g,aim));
    assert.equal(tickFishing(g,2.5,{press:true}),'caught');
  };
  for (let i=0;i<18;i++) landed();
  assert.equal(levelFor(g.professions.fishing.xp),MAX_LEVEL);
  assert.equal(stockCount(g,'fish'),18);
  assert.ok(castFishing(g,aim));
  g=reload(g);
  assert.equal(g.fishing,undefined);
  assert.equal(g.professions.fishing.xp,MAX_XP);
  assert.equal(stockCount(g,'fish'),18);
  assert.ok(selectSlot(g,{},quick));
  for (let i=0;i<3;i++) landed();
  assert.equal(g.professions.fishing.xp,MAX_XP);
  assert.equal(stockCount(g,'fish'),21);
});

test('Selecting the prepared rod and clicking to cast and hook saves fish and XP',()=>{
  const g=create(), key='foxlight.world.v2';
  const saved=snapshot(g);
  const files=new Map([[key,JSON.stringify(saved)]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>app.frame(now+=80,W,H);
  const {x,y}=viewport(createGame(saved));
  frame();
  app.keyDown('Digit6');app.release('Digit6');
  app.pointerDown(0,aim.x-x,aim.y-y,false,false);
  app.release(0);
  for (let i=0;i<27;i++) frame();
  app.pointerDown(0,aim.x-x,aim.y-y,false,false);
  app.release(0);
  frame();
  app.save();
  const result=createGame(JSON.parse(files.get(key)));
  assert.equal(stockCount(result,'fish'),1);
  assert.equal(result.professions.fishing.xp,FISHING_XP);
});

test('#443 · after a death the same session can fish again at the real lake',()=>{
  const g=create();
  g.h.hp=0;
  tick(g,STEP);
  assert.ok(g.respawn>0);
  assert.equal(castFishing(g,aim),false);
  for(let i=0;i<180;i++)tick(g,STEP);
  assert.ok(g.h.hp>0);
  Object.assign(g.h,{x:2000,y:160,grounded:true});
  assert.ok(selectSlot(g,{},quick));
  cast(g);
});
