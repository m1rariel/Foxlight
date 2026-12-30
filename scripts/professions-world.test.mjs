import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, snapshot, growth, STEP } from '../game/world.js';
import { itemCount } from '../game/catalog.js';
import { PROFESSION_IDS, MAX_LEVEL, MAX_XP, WOODCUT_XP, HARVEST_XP, levelFor } from '../game/professions.js';

function advance(g, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / STEP); i++)
    tick(g, STEP, i ? { ...input, press: false, jump: false } : input);
}
function roundtrip(g) {
  return createGame(JSON.parse(JSON.stringify(snapshot(g))));
}
test('Felling a tree grants woodcutting practice, mining ore does not', () => {
  const g = createGame();
  g.h.x = -67;
  g.h.tool = 2;
  advance(g, 2.6, { press: true, attack: true });
  assert.equal(itemCount(g.bag, 'wood'), 1);
  assert.equal(g.professions.woodcutting.xp, WOODCUT_XP);
  g.h.x = -96;
  g.h.tool = 1;
  const before = g.professions.woodcutting.xp;
  advance(g, 2.6, { press: true, attack: true });
  assert.equal(itemCount(g.bag, 'stone'), 1);
  assert.equal(g.professions.woodcutting.xp, before);
  assert.equal(g.professions.mining.xp, 5);
});
test('Athletics grows while running and jumping, not while standing still', () => {
  const g = createGame();
  advance(g, 1);
  assert.equal(g.professions.athletics.xp, 0);
  advance(g, 1, { right: true });
  const ran = g.professions.athletics.xp;
  assert.ok(ran > 0, 'running grants athletics experience');
  advance(g, 0.5, { jump: true });
  assert.ok(g.professions.athletics.xp > ran, 'jumping adds more');
});
test('Practice at level ten does not raise the profession', () => {
  const g = createGame();
  g.professions.athletics.xp = MAX_XP;
  assert.equal(levelFor(g.professions.athletics.xp), MAX_LEVEL);
  advance(g, 1.5, { right: true });
  advance(g, 0.5, { jump: true });
  assert.equal(g.professions.athletics.xp, MAX_XP);
});
test('Each new harvest grants farming practice and progress survives save/load', () => {
  let g = createGame();
  g.h.x = 201;
  for (let cycle = 1; cycle <= 2; cycle++) {
    advance(g, 0.55, { press: true, use: true });
    advance(g, growth + 0.4);
    advance(g, 0.5, { press: true, use: true });
    assert.equal(g.professions.farming.xp, HARVEST_XP * cycle, 'harvest cycle ' + cycle);
  }
  g = roundtrip(g);
  assert.equal(g.professions.farming.xp, HARVEST_XP * 2);
  advance(g, 0.55, { press: true, use: true });
  advance(g, growth + 0.4);
  advance(g, 0.5, { press: true, use: true });
  assert.equal(g.professions.farming.xp, HARVEST_XP * 3, 'replanting after load grants practice again');
});
test('Old saves without professions load with fresh progress', () => {
  const save = snapshot(createGame());
  delete save.professions;
  delete save.cropSeq;
  delete save.cropKeys;
  const g = createGame(JSON.parse(JSON.stringify(save)));
  assert.equal(g.used, true);
  assert.equal(g.professions.athletics.xp, 0);
  assert.equal(levelFor(g.professions.woodcutting.xp), 1);
});

test('Quest shows gathering, movement and combat practice and level changes after loading', async () => {
  const { surface } = await import('../game/art.js');
  const { hud } = await import('../game/ui.js');
  const g = createGame();
  function draw() {
    const screen = surface(512, 288);
    hud(screen, roundtrip(g), 0, { mode: 'quest', skillsOpen:true });
    return screen.data;
  }
  for (const id of ['woodcutting', 'farming', 'athletics', 'combat']) {
    const zero = draw();
    g.professions[id].xp = 5;
    const halfway = draw();
    assert.ok(halfway.some((pixel, i) => pixel !== zero[i]), id);
    g.professions[id].xp = 10;
    assert.ok(draw().some((pixel, i) => pixel !== zero[i]), id);
    g.professions[id].xp = MAX_XP;
    assert.ok(draw().some((pixel, i) => pixel !== halfway[i]), id);
  }
});

test('Quest renders the saved fishing level and progress beside the existing practice labels', async () => {
  const { c, surface } = await import('../game/art.js');
  const { text } = await import('../game/type.js');
  const { hud } = await import('../game/ui.js');
  const g = createGame();
  for (const id of ['athletics', 'mining', 'magic']) g.professions[id].xp = MAX_XP;

  for (const [w,h] of [[512,288],[700,320]]) {
    const center = w/2;
    const row = 108 + (h-288)/2;
    const fishX = center+114;
    function expectLabel(screen, label, x, y, color='fff1c8') {
      const expected = surface(w,h,b=>text(b,label,x,y,color,.5));
      for (const [i,pixel] of expected.data.entries()) {
        if (pixel===c(color)) assert.equal(screen.data[i],pixel,label);
      }
    }

    for (const [xp,level,filled] of [[0,1,0],[15,2,34],[MAX_XP,MAX_LEVEL,68]]) {
      g.professions.fishing.xp = xp;
      const screen = surface(w,h);
      hud(screen, roundtrip(g), 0, {mode:'quest',skillsOpen:true});
      expectLabel(screen,'Рыбалка '+level,fishX,row);
      const start = (row+9)*w + fishX-34;
      assert.deepEqual([...screen.data.slice(start,start+68)],
        [...Array(filled).fill(c('ffcb62')),...Array(68-filled).fill(c('694450'))]);

      expectLabel(screen,'Атлетика 10',center-114,row);
      expectLabel(screen,'Горное дело 10',center-38,row);
      expectLabel(screen,'Магия 10',center+38,row);
      expectLabel(screen,'Руда +25% · Бег +10%',center,row+73,'ffcb62');
    }
  }
});

test('Saved practice bars show exact progress at every level including the cap', async () => {
  const { c, surface } = await import('../game/art.js');
  const { text } = await import('../game/type.js');
  const { hud } = await import('../game/ui.js');
  const g = createGame();
  const tracks = [
    ['woodcutting','Лесорубство',160,76,78],
    ['farming','Земледелие',256,76,78],
    ['athletics','Атлетика',142,108,68],
  ];
  for (let level=1;level<=10;level++) {
    for (const [id] of tracks) g.professions[id].xp = Math.min(MAX_XP,(level-1)*10+5);
    const screen = surface(512,288);
    hud(screen,roundtrip(g),0,{mode:'quest',skillsOpen:true});
    for (const [id,label,x,y,w] of tracks) {
      const expected = surface(512,288,b=>text(b,label+' '+level,x,y,'fff1c8',.5));
      for (let i=y*512;i<(y+9)*512;i++)
        if (expected.data[i]===c('fff1c8')) assert.equal(screen.data[i],expected.data[i],id);
      const start=(y+9)*512+x-w/2;
      const fill=level===10?w:w/2;
      assert.deepEqual([...screen.data.slice(start,start+w)],
        [...Array(fill).fill(c('ffcb62')),...Array(w-fill).fill(c('694450'))],id);
    }
  }
});

test('Swinging away from trees and moving stored wood grant no practice', async () => {
  const {addStock,removeStock}=await import('../game/inventory.js');
  const g=createGame();
  g.h.tool=2;
  advance(g,.6,{press:true,attack:true});
  assert.equal(itemCount(g.bag,'wood'),0);
  assert.ok(addStock(g,'wood',1));
  assert.ok(removeStock(g,'wood',1));
  assert.ok(addStock(g,'wood',1));
  assert.equal(roundtrip(g).professions.woodcutting.xp,0);
});

test('Opening the journal suspends movement practice even with direction held', async () => {
  const {session}=await import('../game/session.js');
  const key='foxlight.valley.v1';
  const files=new Map([[key,JSON.stringify(snapshot(createGame()))]]);
  const storage={probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)};
  const app=session({storage,sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>app.frame(now+=80,512,288);
  frame();
  app.keyDown('KeyD');
  for(let i=0;i<15;i++)frame();
  app.keyDown('KeyQ');app.release('KeyQ');frame();
  assert.equal(app.status().mode,'quest');
  const read=()=>createGame(JSON.parse(files.get(key))).professions.athletics;
  const before=read();
  assert.ok(before.xp>0);
  for(let i=0;i<18;i++)frame();
  app.save();
  assert.deepEqual(read(),before);
});

test('Level five speeds up the next tree after reload, with no extra wood or stacking',()=>{
  function fell(g,x) {
    g.h.x=x;
    g.h.tool=2;
    const before=itemCount(g.bag,'wood');
    let frames=0;
    while(itemCount(g.bag,'wood')===before && frames<250){
      tick(g,STEP,{press:frames===0,attack:true});
      frames++;
    }
    assert.equal(itemCount(g.bag,'wood'),before+1);
    return frames;
  }
  const g=createGame();
  g.professions.woodcutting.xp=35;
  const normal=fell(g,-67);
  assert.equal(g.professions.woodcutting.xp,40);
  const fast=fell(roundtrip(g),-167);
  assert.ok(fast<normal*.85 && fast>normal*.75,[fast,normal]);
  g.professions.woodcutting.xp=MAX_XP;
  const capped=roundtrip(g);
  assert.equal(fell(capped,-167),fast);
  assert.equal(capped.professions.woodcutting.xp,MAX_XP);
});

test('Farming speeds future growth only, persists mid-cycle and permits one earlier harvest',()=>{
  let g=createGame();
  g.h.x=201;
  g.professions.farming.xp=35;
  const use=()=>advance(g,.55,{press:true,use:true});
  use();
  advance(g,growth);
  use();
  assert.equal(g.professions.farming.xp,40);
  use();
  advance(g,3);
  const bed=g.crops.findIndex(age=>age>=0);
  const age=g.crops[bed];
  assert.ok(age>3 && age<growth);
  g=roundtrip(g);
  assert.equal(g.crops[bed],age);
  advance(g,(growth-age)/1.2-.05);
  assert.ok(g.crops[bed]<growth);
  advance(g,.06);
  assert.equal(g.crops[bed],growth);
  use();
  use();
  assert.equal(g.professions.farming.xp,45);
});

test('Athletics opens a faster ground run at level five without changing jumps, stealth or dashes',()=>{
  function move(xp,input) {
    const g=createGame();
    g.professions.athletics.xp=xp;
    const loaded=roundtrip(g);
    advance(loaded,.17,{right:true,...input});
    const {vx,vy,stamina}=loaded.h;
    return {vx,vy,stamina};
  }
  assert.equal(move(39).vx,140);
  assert.equal(move(40).vx,154);
  assert.equal(move(MAX_XP).vx,154);
  for(const input of [{jump:true},{sneak:true},{dash:true,press:true},{guard:true}])
    assert.deepEqual(move(40,input),move(0,input));
});

test('Athletics applies to dry platforms, not submerged floors or lava', async()=>{
  const {tickPlatformRoom}=await import('../game/platform-rooms.js');
  const g=createGame();
  g.professions.athletics.xp=40;
  for(const [room,x,y,speed] of [[137,-176,0,143],[137,32,48,130],[130,0,64,85]]){
    const s={portal:{room},x,y,vy:0,grounded:true};
    tickPlatformRoom(s,{right:true},STEP,g);
    assert.ok(Math.abs(s.vx-speed)<1e-8,[room,s.vx]);
  }
});

test('#472 · all ten professions retain XP, partial practice and harvest history in both formats',()=>{
  for(const spec of [undefined,{seed:42,size:'small',generatorVersion:9}]){
    const g=createGame(undefined,'fox',spec);
    g.professions.harvested=Array.from({length:512},(_,i)=>String(i).padStart(64,'0'));
    for(const xp of [0,1,39,40,MAX_XP-1,MAX_XP]){
      for(const id of PROFESSION_IDS)g.professions[id]={xp,carry:xp===MAX_XP?0:0.875};
      const data=snapshot(g);
      const loaded=roundtrip(createGame(data));
      assert.ok(loaded.used);
      assert.deepEqual(snapshot(loaded).professions,data.professions);
    }
    const data=snapshot(g);
    data.professions={professions:{magic:{xp:40}}};
    const partial=createGame(data);
    assert.ok(partial.used);
    assert.equal(partial.professions.magic.xp,40);
    assert.equal(partial.professions.fishing.xp,0);
    data.professions.professions.magic.xp='40';
    assert.equal(createGame(data).used,false);
  }
});

test('#475 · a missing planting counter does not reuse an earlier harvest after reload', () => {
  let g=createGame();
  g.h.x=201;
  for(let i=1;i<=2;i++){
    advance(g,0.55,{press:true,use:true});
    assert.equal(g.cropKeys[1],'crop-1-'+i);
    g=roundtrip(g);
    advance(g,growth+0.4);
    advance(g,0.5,{press:true,use:true});
    assert.equal(g.professions.farming.xp,HARVEST_XP*i);
    const save=snapshot(g);
    delete save.cropSeq;
    g=createGame(save);
    assert.ok(g.used);
  }
  assert.deepEqual(g.professions.harvested,['crop-1-1','crop-1-2']);
});
