import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {makeFixture} from '../game/craft.js';
import {addStock,stockCount} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {healthLimit,savedHealth,walkingRate,manaLimit,staminaLimit,tickSoup} from '../game/vitals.js';
import { armorPoints } from '../game/armor.js';
import { effectLabels } from '../game/consumables.js';
import { backpackWindow } from '../game/pack-ui.js';
import { Screen } from '../game/art.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function cook(g,item) {
  const potion=item==='healingPotion';
  g.knownRecipes.add(potion?'R124':'R129');
  g.stations.push({x:potion?280:232,y:208,item:potion?'alchemy':'kitchen'});
  for(const [id,count] of Object.entries(potion?{berry:4,vial:2}:{crop:4}))addStock(g,id,count);
  for(let i=0;i<2;i++)assert.ok(makeFixture(g,item));
  assert.equal(stockCount(g,item),2);
}
function use(g,item) {
  const app={};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  const ok=editPack(g,app,'consume');
  if(ok)assert.equal(editPack(g,app,'consume'),false);
  return ok;
}
for(const spec of [undefined,{seed:42,size:'small',generatorVersion:7}]) {
  test('R124 heals once, rejects full health and persists v'+(spec?.generatorVersion??1),()=>{
    let g=createGame(undefined,'fox',spec);
    cook(g,'healingPotion');
    assert.equal(use(g,'healingPotion'),false);
    g.h.hp=74;
    assert.ok(use(g,'healingPotion'));
    g=reload(g);
    assert.equal(g.h.hp,94);assert.equal(stockCount(g,'healingPotion'),1);
    assert.ok(use(g,'healingPotion'));
    assert.equal(g.h.hp,100);assert.equal(stockCount(reload(g),'healingPotion'),0);
  });
  test('R129 only raises cap, persists remaining time, expires at 180s v'+(spec?.generatorVersion??1),()=>{
    let g=createGame(undefined,'fox',spec);
    cook(g,'soup');cook(g,'healingPotion');
    assert.ok(use(g,'soup'));assert.equal(use(g,'soup'),false);
    assert.equal(healthLimit(g.h),110);assert.equal(g.h.hp,100);
    assert.ok(use(g,'healingPotion'));
    for(let i=0;i<60/STEP;i++)tick(g,STEP,{});
    g=reload(g);assert.equal(g.h.hp,110);
    assert.equal(stockCount(g,'soup'),1);assert.ok(Math.abs(g.h.soupTime-120)<1e-6);
    for(let i=1;i<120/STEP;i++)tick(g,STEP,{});
    assert.equal(healthLimit(g.h),110);
    tick(g,STEP,{});
    assert.equal(healthLimit(g.h),100);assert.equal(g.h.hp,100);
    assert.equal(reload(g).h.soupTime,undefined);
  });
}
test('invalid bonus cannot authorize excess health',()=>{
  for(const soupTime of [-1,0,181,Infinity,'180'])assert.equal(savedHealth({hp:110,hpUnit:'hp',soupTime}),null);
});

test('rest restores the active cap without clearing or restarting the meal timer',()=>{
  const g=createGame();
  cook(g,'soup');assert.ok(use(g,'soup'));
  Object.assign(g.h,{x:109,y:g.map.ground(109),grounded:true,hp:50});
  for(let i=0;i<90;i++)tick(g,STEP,{press:i===0,use:true});
  assert.equal(g.h.hp,110);
  assert.ok(Math.abs(g.h.soupTime-(180-90*STEP))<1e-7);
});

const portions = [
  ['healingPotion',{vial:1,berry:2},'hp',20],
  ['clarityPotion',{vial:1,mint:2},'mana',3],
  ['staminaPotion',{vial:1,apple:1,mint:1},'stamina',3],
  ['defensePotion',{vial:1,mushroom:1,crystal:1},armorPoints,2],
  ['windPotion',{vial:1,berry:1,mint:1},g=>walkingRate(g.h,true),1.1],
  ['soup',{crop:2},g=>healthLimit(g.h),110,'hp'],
  ['bakedApple',{apple:1,berry:1},g=>manaLimit(g.h),7,'mana'],
  ['stew',{mushroom:2,crop:1},armorPoints,1],
  ['berryPie',{berry:2,crop:1},g=>staminaLimit(g.h),7,'stamina'],
  ['mintSalad',{mint:1,apple:1,crop:1},g=>walkingRate(g.h,true),1.05],
];
function select(g,item) {
  const app={px:-1,py:-1};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.equal(app.packSelection?.item,item);
  return app;
}
function buttons(g,app) {
  const ids=[];
  backpackWindow(new Screen(),g,app,(_b,_app,id)=>{ids.push(id);return 'ffffff';});
  return ids;
}
for(const [index,[item,cost,stat,amount,pool]] of portions.entries()) {
  const id='R'+(124+index), alchemy=index<5;
  test(id+' '+item+' pays twice, uses one portion per action and preserves profession XP',()=>{
    let g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
    g.knownRecipes.add(id);
    g.stations.push({x:alchemy?280:232,y:208,item:alchemy?'alchemy':'kitchen'});
    const before={};
    for(const [key,n] of Object.entries(cost)) {
      before[key]=stockCount(g,key);
      if(key==='vial') {
        g.stations.push({x:232,y:208,item:'furnace'});
        addStock(g,'sand',2);
        addStock(g,'wood',2);
        assert.ok(makeFixture(g,'glass'));
        assert.ok(makeFixture(g,'vial'));
        assert.equal(stockCount(g,'glass'),1);
        assert.equal(g.professions.alchemy.xp,0);
      } else assert.equal(addStock(g,key,n*2),n*2);
    }
    for(let remaining=1;remaining>=0;remaining--) {
      assert.ok(makeFixture(g,item,1,id));
      for(const [key,n] of Object.entries(cost)) assert.equal(stockCount(g,key),before[key]+remaining*n);
    }
    const skill=alchemy?'alchemy':'cooking', xp=g.professions[skill].xp;
    assert.ok(xp>0);
    assert.equal(stockCount(g,item),2);
    assert.ok(buttons(g,select(g,item)).includes('consume'));
    if(typeof stat==='string') {
      const cap=g.h[stat];
      assert.equal(use(g,item),false);
      assert.equal(stockCount(g,item),2);
      g.h[stat]=1;
      assert.ok(use(g,item));
      g=reload(g);
      assert.equal(g.h[stat],1+amount);
      assert.equal(stockCount(g,item),1);
      g.h[stat]=cap-1;
      assert.ok(use(g,item));
      assert.equal(reload(g).h[stat],cap);
      assert.equal(stockCount(g,item),0);
    } else {
      const baseline=stat(g), duration=alchemy?60:180;
      assert.ok(use(g,item));
      assert.equal(stat(g),amount);
      if(pool) {
        assert.equal(g.h[pool],baseline);
        g.h[pool]=amount;
      }
      tickSoup(g.h,12.5);
      assert.equal(use(g,item),false);
      g=reload(g);
      assert.equal(stockCount(g,item),1);
      assert.equal(stat(g),amount);
      if(pool)assert.equal(g.h[pool],amount);
      tickSoup(g.h,duration-12.5-STEP);
      assert.equal(stat(g),amount);
      tickSoup(g.h,STEP);
      assert.equal(stat(g),baseline);
      if(pool)assert.equal(g.h[pool],baseline);
      assert.deepEqual(effectLabels(reload(g).h),[]);
      assert.ok(use(g,item));
    }
    assert.equal(g.professions[skill].xp,xp);
  });
}

test('both groups survive rest, instant use, cancellation and reload, then expire independently',()=>{
  let g=createGame();
  for(const item of ['stew','defensePotion','mintSalad','windPotion','clarityPotion'])addStock(g,item,1);
  assert.ok(use(g,'stew'));
  assert.ok(use(g,'defensePotion'));
  assert.equal(armorPoints(g),3);
  g.h.mana=1;
  assert.ok(use(g,'clarityPotion'));
  Object.assign(g.h,{x:109,y:g.map.ground(109),grounded:true,hp:50});
  for(let i=0;i<90;i++)tick(g,STEP,{press:i===0,use:true});
  g=reload(g);
  assert.equal(g.h.hp,100);
  assert.equal(armorPoints(g),3);
  assert.equal(effectLabels(g.h).length,2);
  for(const [item,group,duration] of [['mintSalad','meal',180],['windPotion','potion',60]]) {
    const app=select(g,item), prior={...g.h[group]};
    assert.ok(Math.abs(prior.time-(duration-90*STEP))<1e-7);
    assert.equal(editPack(g,app,'confirmConsume'),false);
    assert.equal(editPack(g,app,'consume'),false);
    const ids=buttons(g,app);
    assert.ok(ids.includes('cancelConsume') && ids.includes('confirmConsume') && !ids.includes('consume'));
    assert.equal(editPack(g,app,'cancelConsume'),false);
    assert.equal(editPack(g,app,'confirmConsume'),false);
    assert.equal(stockCount(g,item),1);
    assert.deepEqual(g.h[group],prior);
    assert.equal(editPack(g,app,'consume'),false);
    assert.ok(editPack(g,app,'confirmConsume'));
    assert.equal(stockCount(g,item),0);
    assert.equal(g.h[group].time,duration);
  }
  g=reload(g);
  assert.equal(armorPoints(g),0);
  assert.equal(walkingRate(g.h,true),1.15);
  assert.equal(walkingRate(g.h,false),1);
  tickSoup(g.h,60);
  assert.equal(walkingRate(g.h,true),1.05);
  tickSoup(g.h,120);
  assert.equal(walkingRate(g.h,true),1);
});

test('legacy soup and heart ring clamp on replacement and expiry without healing',()=>{
  let g=createGame();
  for(const item of ['heartRing','soup','bakedApple'])addStock(g,item,1);
  assert.ok(editPack(g,select(g,'heartRing'),'wear:ring1'));
  g=createGame({...snapshot(g),hp:115,soupTime:12});
  assert.equal(healthLimit(g.h),115);
  for(const item of ['bakedApple','soup']) {
    const app=select(g,item);
    assert.equal(editPack(g,app,'consume'),false);
    assert.ok(editPack(g,app,'confirmConsume'));
    assert.equal(g.h.hp,105);
    assert.equal(g.h.mana,5);
  }
  g.h.hp=115;
  g=reload(g);
  tickSoup(g.h,180);
  assert.equal(healthLimit(g.h),105);
  assert.equal(g.h.hp,105);
});

test('bad timers and wrong groups cannot grant bonuses',()=>{
  const save=snapshot(createGame());
  for(const time of [0,-1,181,Infinity,'12',NaN]) {
    const g=createGame({...save,meal:{item:'bakedApple',time},potion:{item:'windPotion',time},mana:7});
    assert.deepEqual(effectLabels(g.h),[]);
    assert.equal(g.h.mana,5);
  }
  const g=createGame({...save,meal:{item:'windPotion',time:20},potion:{item:'stew',time:20}});
  assert.deepEqual(effectLabels(g.h),[]);
});

for(const [meal,potion,gear,slot,pool] of [
  ['bakedApple','clarityPotion','beaconLens','accessory1','mana'],
  ['berryPie','staminaPotion','trailRing','ring1','stamina'],
]) test(meal+' and equipment boost the actual potion cap until expiry',()=>{
  let g=createGame();
  for(const item of [meal,potion,gear])addStock(g,item,1);
  assert.ok(editPack(g,select(g,gear),'wear:'+slot));
  g.h[pool]=10;
  assert.ok(use(g,meal));
  assert.equal(g.h[pool],10);
  assert.ok(use(g,potion));
  g=reload(g);
  assert.equal(g.h[pool],12);
  tickSoup(g.h,180);
  assert.equal(g.h[pool],10);
  assert.equal(g.gear[slot],gear);
});

test('respawn and a snapshot during respawn both clear timed consumables',()=>{
  const g=createGame();
  for(const item of ['bakedApple','windPotion']) {
    addStock(g,item,1);
    assert.ok(use(g,item));
  }
  g.h.hp=0;
  g.respawn=STEP;
  assert.deepEqual(effectLabels(reload(g).h),[]);
  tick(g,STEP,{});
  assert.deepEqual(effectLabels(g.h),[]);
  assert.equal(g.h.mana,5);
});

test('the fortress restores a slide at full walking speed with both effects and gear',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  for(const [item,slot] of [['gearR113','ring1'],['gearR118','amulet'],['ribbon','accessory1']]) {
    assert.ok(addStock(g,item,1));
    assert.ok(editPack(g,select(g,item),'wear:'+slot));
  }
  for(const item of ['mintSalad','windPotion']) {
    assert.ok(addStock(g,item,1));
    assert.ok(use(g,item));
  }
  const gate=g.gates.find(p=>p.room===132);
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
  tick(g,STEP,{press:true,use:true});
  for(let i=0;i<600 && g.expedition.x<160;i++) tick(g,STEP,{right:true});
  for(let i=0;i<180 && g.expedition.x>=120;i++) tick(g,STEP,{left:true});
  assert.equal(g.expedition.slide,-182);
  const restored=reload(g);
  for(let i=0;i<160;i++) {
    assert.equal(restored.expedition.slide,g.expedition.slide);
    tick(g,STEP);
    tick(restored,STEP);
    assert.equal(restored.expedition.x,g.expedition.x);
  }
  assert.equal(restored.expedition.slide,0);
});
