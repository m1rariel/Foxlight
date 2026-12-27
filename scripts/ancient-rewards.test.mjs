import assert from 'node:assert/strict';
import test from 'node:test';
import { ancientItems, dawnThread, hollowStar, yesterdayLight } from '../game/ancient-items.js';
import { drawAncientRewards, handleAncientReward } from '../game/ancient-rewards.js';
import { c, surface } from '../game/art.js';
import { applyCondition } from '../game/conditions.js';
import { characters } from '../game/characters.js';
import { deposit, take } from '../game/chest-transfer.js';
import { CHEST_SIZE } from '../game/chests.js';
import { putDisplay, takeDisplay } from '../game/display.js';
import { creature } from '../game/encounters.js';
import { removeStock } from '../game/inventory.js';
import { session } from '../game/session.js';
import { BEACON, ground } from '../game/valley.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

const rewards = Object.keys(ancientItems);
const generated = {size:'small',seed:42,generatorVersion:9};
const json = value => JSON.parse(JSON.stringify(value));
const reload = g => createGame(json(snapshot(g)));
const slotOf = (g,item) => g.pack.cells.findIndex(c=>c?.item===item);
const rewardTab = () => ({beaconTab:'rewards'});
const select = (g,app,item) => handleAncientReward(g,app,'reward:select:'+item);
function claim(g,item) {
  const app=rewardTab();
  assert.equal(select(g,app,item),false);
  return handleAncientReward(g,app,'reward:take');
}
function placeAtBeacon(g) {
  const x=BEACON-23;
  Object.assign(g.h,{x,y:ground(x),face:1,grounded:true});
}
function setup(species='fox',spec) {
  const g=createGame(undefined,species,spec);
  Object.assign(g,{lit:true,knowsSpark:true,coins:23});
  placeAtBeacon(g);
  Object.assign(g.professions.combat,{xp:60});
  Object.assign(g.professions.athletics,{xp:40});
  Object.assign(g.professions.magic,{xp:40});
  return g;
}
function chestAtHero(g) {
  const chest={id:1,x:g.h.x,y:g.h.y,slots:Array(CHEST_SIZE).fill(null)};
  g.chests.push(chest);
  return chest;
}

test('точные пороги XP, отдельная выдача и маяк с изученной Искрой',()=>{
  const g=setup();
  g.professions.combat.xp=39;
  g.professions.magic.xp=39;
  for(const item of rewards)assert.equal(claim(g,item),false,item);
  g.professions.combat.xp=40;
  for(const guard of ['lit','knowsSpark']) {
    g[guard]=false;
    assert.equal(claim(g,yesterdayLight),false,guard);
    g[guard]=true;
  }
  const x=g.h.x;
  g.h.x=BEACON+39;
  assert.equal(claim(g,yesterdayLight),false);
  g.h.x=x;
  assert.equal(claim(g,yesterdayLight),true);
  assert.equal(claim(g,yesterdayLight),false);
  g.professions.combat.xp=59;
  assert.equal(claim(g,dawnThread),false);
  g.professions.combat.xp=60;
  g.professions.athletics.xp=39;
  assert.equal(claim(g,dawnThread),false);
  g.professions.athletics.xp=40;
  assert.equal(claim(g,dawnThread),true);
  g.professions.magic.xp=40;
  assert.equal(claim(g,hollowStar),true);
  assert.equal(g.coins,23);
  assert.equal(g.grimoire,false);
  assert.equal(g.knowsIce,false);
  assert.equal(g.knowsBarrier,false);
  for(const item of rewards) {
    assert.equal(g.pack.cells.filter(c=>c?.item===item).length,1);
    const {instanceId,rarity,count}=g.pack.cells[slotOf(g,item)];
    assert.deepEqual({instanceId,rarity,count},{instanceId:'ancient:'+item,rarity:6,count:1});
  }
});

test('полный рюкзак сохраняется без флага и после освобождения места отдаёт находку',()=>{
  const g=setup();
  g.coins=0;
  g.pack.cells=g.pack.cells.map(c=>c??{item:'stone',count:999});
  const before=json(snapshot(g));
  assert.equal(claim(g,dawnThread),false);
  assert.deepEqual(json(snapshot(g)),before);
  const saved=reload(g);
  assert.equal(saved.ancientRewards.has(dawnThread),false);
  const empty=saved.pack.cells.findIndex(c=>c?.item==='stone');
  assert.equal(removeStock(saved,'stone',999,empty),999);
  assert.ok(claim(saved,dawnThread));
  assert.equal(saved.pack.cells[empty].instanceId,'ancient:'+dawnThread);
  assert.deepEqual(snapshot(saved).ancientRewards,[dawnThread]);
  assert.equal(saved.coins,0);
});


test('старые экземпляры опознаются при загрузке рюкзака, сундука или манекена',()=>{
  for(const item of rewards)for(const location of ['pack','chest','display']) {
    const g=setup(), fixture={item,count:1,rarity:6,instanceId:'old:'+item,favorite:true};
    if(location==='pack')g.pack.cells[g.pack.cells.indexOf(null)]=fixture;
    else if(location==='chest')chestAtHero(g).slots[0]=fixture;
    else g.decor.push({item:'mannequin',x:0,y:128,display:fixture});
    const restored=reload(g);
    assert.deepEqual(snapshot(restored).ancientRewards,[item]);
    const cell=location==='pack'?restored.pack.cells[slotOf(restored,item)]:
      location==='chest'?restored.chests[0].slots[0]:restored.decor[0].display;
    assert.deepEqual(cell,fixture);
    assert.equal(claim(restored,item),false);
  }
});

test('перенос через сундук и манекен, смерть и отсутствие предмета не дают повторной выдачи',()=>{
  let g=setup();
  assert.ok(claim(g,yesterdayLight));
  const instance=g.pack.cells[slotOf(g,yesterdayLight)];
  const chest=chestAtHero(g);
  assert.equal(deposit(g,chest,yesterdayLight,false,slotOf(g,yesterdayLight)),1);
  g=reload(g);
  assert.equal(claim(g,yesterdayLight),false);
  assert.equal(take(g,g.chests[0],0),1);
  const decor={item:'mannequin',x:0,y:128};
  g.decor.push(decor);
  assert.equal(putDisplay(g,decor,slotOf(g,yesterdayLight)),true);
  g=reload(g);
  assert.equal(claim(g,yesterdayLight),false);
  assert.equal(takeDisplay(g,g.decor[0]),true);
  assert.deepEqual(g.pack.cells[slotOf(g,yesterdayLight)],instance);
  g.h.hp=1;
  applyCondition(g.h,'poison');
  for(let i=0;i<240 && !g.respawn;i++)tick(g,STEP);
  assert.ok(g.respawn>0);
  assert.equal(claim(g,yesterdayLight),false);
  g=reload(g);
  placeAtBeacon(g);
  assert.deepEqual(g.pack.cells[slotOf(g,yesterdayLight)],instance);
  assert.equal(claim(g,yesterdayLight),false);
  assert.equal(removeStock(g,yesterdayLight,1,slotOf(g,yesterdayLight)),1);
  g=reload(g);
  assert.equal(slotOf(g,yesterdayLight),-1);
  assert.equal(claim(g,yesterdayLight),false);
});

test('прогресс 39/40 → 40/40 обновляет экран и действие',()=>{
  const g=setup(),app=rewardTab(),frame=surface(512,288);
  assert.equal(select(g,app,yesterdayLight),false);
  function draw() {
    const ids=[];
    drawAncientRewards(frame,app,g,(_b,_app,id)=>{
      ids.push(id);
      return 'fff1c8';
    });
    return ids;
  }
  g.professions.combat.xp=39;
  assert.ok(!draw().includes('reward:take'));
  const before=frame.data.slice();
  g.professions.combat.xp=40;
  assert.ok(draw().includes('reward:take'));
  assert.notDeepEqual(frame.data,before);
  assert.ok(frame.data.includes(c('c788ff')));
});

function driver(save) {
  const key=save.version===1?'foxlight.valley.v1':'foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(save)],['foxlight.active',key]]);
  function load() {
    const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
      sound:{enable(){},play(){}}});
    let now=0;
    function advance(n=1) {for(let i=0;i<n;i++)play.frame(now+=50,512,288);}
    function press(key,frames=2) {play.keyDown(key);play.release(key);advance(frames);}
    function hit(id) {
      for(let y=36;y<270;y+=3)for(let x=50;x<462;x+=4)
        if(play.point(x,y)?.id===id)return {x,y};
    }
    function click(id) {
      const point=hit(id);
      assert.ok(point,id+' · '+play.status().mode);
      play.pointerDown('click',point.x,point.y,false,false);
      play.release('click');
      advance();
    }
    function open(item) {
      // Beacon actions already eligible on this save take priority over the menu.
      for(let i=0;i<4 && play.status().mode==='play';i++)press('KeyE',18);
      assert.equal(play.status().mode,'beacon');
      click('beacon:rewards');
      click('reward:select:'+item);
    }
    advance(2);
    return {play,press,click,open,hit,stored:()=>JSON.parse(files.get(key))};
  }
  return load;
}

test('все герои с прежним прогрессом забирают доступные награды через E, сохраняют и экипируют через B',()=>{
  for(const [i,{id}] of characters.entries()) {
    const load=driver(snapshot(setup(id,i%2?generated:undefined)));
    let input=load();
    input.open(rewards[0]);
    for(const item of rewards) {
      input.click('reward:select:'+item);
      input.click('reward:take');
      assert.ok(!input.hit('reward:take'));
    }
    const save=input.stored();
    assert.deepEqual(save.ancientRewards,rewards);
    assert.equal(save.coins,23);
    assert.equal(save.grimoire,undefined);
    for(const item of rewards)assert.equal(save.inventory.cells.filter(c=>c?.item===item).length,1);
    input=load();
    input.open(rewards.at(-1));
    assert.ok(!input.hit('reward:take'));
    input.click('beacon:exit');
    input.press('KeyB');
    for (const item of rewards) {
      const slot=save.inventory.cells.findIndex(c=>c?.item===item);
      input.click('cell:'+slot);
      input.click('wear:mainHand');
      assert.equal(input.stored().gear.mainHand,item);
      assert.equal(input.stored().inventory.cells[slot].instanceId,'ancient:'+item);
    }
    assert.equal(input.stored().knowsIce,undefined);
  }
});

test('E в центре маяка открывает выдачу после загрузки v9/147 с двумя кострами',()=>{
  const g=setup('fox',{...generated,seed:147});
  Object.assign(g.h,{x:BEACON,y:ground(BEACON)});
  g.knownRecipes.add('R157');
  const campfires=[{item:'campfire',x:800,y:144},{item:'campfire',x:832,y:144}];
  g.decor.push(...campfires);
  const save=json(snapshot(g));
  const restored=createGame(save);
  assert.equal(restored.h.x,BEACON);
  assert.ok(restored.lit && restored.knowsSpark && restored.knownRecipes.has('R157'));
  assert.deepEqual(restored.decor.filter(d=>d.item==='campfire'),campfires);

  const input=driver(save)();
  input.press('KeyE',18);
  assert.equal(input.play.status().mode,'beacon','Первое E в центре маяка открывает меню');
  input.click('beacon:rewards');
  for(const item of rewards) {
    input.click('reward:select:'+item);
    input.click('reward:take');
  }
  const claimed=input.stored();
  assert.deepEqual(claimed.ancientRewards,rewards);
  for(const item of rewards)assert.equal(claimed.inventory.cells.filter(c=>c?.item===item).length,1);
  assert.deepEqual(claimed.decor.filter(d=>d.item==='campfire'),campfires);
});

test('старый зажжённый маяк обучает Искре, новый опыт магии открывает посох без гримуара',()=>{
  const g=setup();
  g.knowsSpark=false;
  g.professions.magic.xp=39;
  const save=snapshot(g);
  delete save.knowsSpark;
  const input=driver(save)();
  input.press('KeyE',16);
  assert.equal(input.stored().knowsSpark,true);
  input.open(hollowStar);
  assert.ok(!input.hit('reward:take'));
  input.click('beacon:exit');
  input.play.point(448,115);
  input.press('KeyK',3);
  input.open(hollowStar);
  input.click('reward:take');
  assert.equal(input.stored().professions.professions.magic.xp,40);
  assert.deepEqual(input.stored().ancientRewards,[hollowStar]);
  assert.equal(input.stored().grimoire,undefined);
});

test('опыт обычного удара и атлетики открывает находки ровно через установленные пороги',()=>{
  const g=setup();
  g.professions.combat.xp=39;
  g.professions.athletics.xp=39;
  function hitBoar() {
    const x=500,y=ground(x);
    Object.assign(g.h,{x,y,grounded:true,face:1,vx:0,vy:0});
    const boar=creature('boar',x+20,ground(x+20),'valley');
    boar.freeze=5;
    g.slimes=[boar];
    g.combatSeed=1;
    tick(g,STEP,{slash:true});
    for(let i=0;i<90;i++)tick(g,STEP);
    placeAtBeacon(g);
  }
  hitBoar();
  assert.equal(g.professions.combat.xp,40);
  assert.equal(claim(g,yesterdayLight),true);
  g.professions.combat.xp=59;
  assert.equal(claim(g,dawnThread),false);
  for(let i=0;i<34;i++)tick(g,STEP,{right:true});
  assert.ok(g.professions.athletics.xp>=40);
  assert.equal(g.professions.combat.xp,59);
  assert.equal(claim(g,dawnThread),false);
  hitBoar();
  assert.equal(g.professions.combat.xp,60);
  assert.equal(claim(g,dawnThread),true);
});
