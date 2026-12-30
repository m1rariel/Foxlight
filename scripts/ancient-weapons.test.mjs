import assert from 'node:assert/strict';
import test from 'node:test';
import { drawAncient } from '../game/ancient-art.js';
import { ancientItems, dawnThread, hollowStar, yesterdayLight } from '../game/ancient-items.js';
import { bridgeFloor, threadSlows } from '../game/ancient-combat.js';
import { c, surface } from '../game/art.js';
import { deposit, take } from '../game/chest-transfer.js';
import { CHEST_SIZE } from '../game/chests.js';
import { RECIPES } from '../game/craft.js';
import { creature } from '../game/encounters.js';
import { addStock, readableInventory, stockCount } from '../game/inventory.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { session } from '../game/session.js';
import { editBlock } from '../game/terrain.js';
import { hud } from '../game/ui.js';
import { createGame, snapshot, STEP, tick } from '../game/world.js';

function equip(g,item) {
  const slot=g.pack.cells.indexOf(null), app={mode:'pack'};
  g.pack.cells[slot]={item,count:1,rarity:6,instanceId:'fixture:'+item};
  editPack(g,app,'cell:'+slot);
  assert.equal(editPack(g,app,'wear:offHand'),false);
  assert.equal(editPack(g,app,'wear:mainHand'),true,app.packHint);
  return slot;
}

function scene(item) {
  const g=createGame();
  equip(g,item);
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.slimes=[];
  g.combatSeed=1;
  return g;
}
function run(g,frames,input) {
  for(let i=0;i<frames;i++)tick(g,STEP,input);
}
function swing(g) {
  tick(g,STEP,{press:true,slash:true});
  assert.ok(g.h.action);
  let frames=0;
  while(g.h.action) {
    tick(g,STEP);
    assert.ok(++frames<160);
  }
}
function enemy(g,x,y=208) {
  const m=creature('boar',x,y,'valley');
  Object.assign(m,{hp:500,maxHp:500,freeze:20});
  g.slimes.push(m);
  return m;
}
function charge(g) {
  run(g,84,{charge:true});
  assert.equal(g.h.stamina,5);
  tick(g,STEP);
  assert.equal(g.h.stamina,3);
}
function pixels(g,cam=360) {
  const b=surface(420,300);
  drawAncient(b,g,cam);
  return b.data;
}

for(const item of Object.keys(ancientItems)) {
  test(item+' · предмет в руке и сохранении, без рецепта и обычной выдачи',()=>{
    const g=createGame();
    assert.equal(stockCount(g,item),0);
    assert.equal(addStock(g,item,1),0);
    assert.ok(!RECIPES.some(r=>r.output.item===item));
    const slot=equip(g,item);
    const app={mode:'pack'}, screen=surface(512,288);
    hud(screen,g,0,app);
    const cell=app.hits.find(h=>h.id==='cell:'+slot);
    assert.deepEqual(Array.from(screen.data.subarray((cell.y+18)*screen.w+cell.x+3,(cell.y+18)*screen.w+cell.x+9)),
      ['ff6575','ffad59','ffdb8d','78df89','70b8ff','c788ff'].map(c));
    const save=JSON.parse(JSON.stringify(snapshot(g)));
    assert.ok(readableInventory(save));
    assert.equal(createGame(save).h.seriesWeapon.item,item);
    assert.equal(save.inventory.cells[slot].rarity,6);
    save.inventory.cells[slot].rarity=0;
    assert.equal(readableInventory(save),false);
    assert.ok(selectSlot(g,app,0));
    assert.notEqual(g.h.seriesWeapon?.item,item);
    const chest={id:1,x:g.h.x,y:g.h.y,slots:Array(CHEST_SIZE).fill(null)};
    g.chests.push(chest);
    assert.equal(deposit(g,chest,item,false,slot),1);
    const reloaded=createGame(snapshot(g));
    assert.equal(take(reloaded,reloaded.chests[0],0),1);
    assert.equal(reloaded.pack.cells.find(s=>s?.item===item).rarity,6);
  });
}

test('#106 · третья атака записывает силуэт, повтор бьёт только на месте последней записи',()=>{
  const g=scene(yesterdayLight);
  swing(g); swing(g);
  assert.equal(g.ancient.echo,undefined);
  swing(g);
  assert.equal(g.ancient.echo.x,500);
  const before=pixels(g);
  g.h.x=625;
  run(g,20);
  assert.equal(g.ancient.echo.x,500);
  assert.ok(pixels(g).some((v,i)=>v!==before[i]));
  swing(g); swing(g); swing(g);
  assert.equal(g.ancient.echo.x,625);
  const returned=enemy(g,661), departed=enemy(g,720), former=enemy(g,536);
  g.h.x=770;
  charge(g);
  run(g,180);
  assert.ok(returned.hp<=470);
  assert.equal(departed.hp,500);
  assert.equal(former.hp,500);
  assert.equal(g.ancient.echo,undefined);
  assert.equal(g.ancient.replay,undefined);
});

test('#107 · две последовательные атаки, замедление, тики, переход и замена дорожки',()=>{
  const g=scene(dawnThread);
  const a=enemy(g,516);
  swing(g);
  tick(g,STEP,{special:true});
  assert.equal(g.ancient.bridge,undefined);
  assert.ok(g.ancient.mark);
  swing(g);
  assert.ok(g.ancient.thread);
  // A fresh pair marks opposite sides of a gap. Confirm a miss breaks a partial pair.
  g.slimes.length=0;
  swing(g);
  const left=enemy(g,524);
  swing(g);
  g.slimes.length=0;
  swing(g);
  assert.equal(g.ancient.mark,undefined);
  g.slimes.push(left);
  swing(g);
  g.slimes.length=0;
  g.h.x=612;
  enemy(g,628);
  swing(g);
  assert.equal(g.ancient.thread.a.x,524);
  assert.equal(g.ancient.thread.b.x,628);
  const middle=enemy(g,568);
  assert.ok(threadSlows(g,middle));
  const hp=middle.hp;
  run(g,80);
  assert.ok(middle.hp<hp);
  tick(g,STEP,{special:true});
  assert.equal(g.ancient.thread,undefined);
  assert.equal(threadSlows(g,middle),false);
  assert.equal(bridgeFloor(g,570),208);
  assert.ok(pixels(g).some(Boolean));
  const start=pixels(g);
  g.slimes.length=0;
  g.map.baseAt=(x,y)=>y>=208 && (x<528 || x>=624 || y>=304)?'stone':null;
  Object.assign(g.h,{x:518,y:208,grounded:true,vx:0,vy:0});
  run(g,130,{right:true});
  assert.ok(g.h.x>628 && g.h.y<=208+1e-7,JSON.stringify({x:g.h.x,y:g.h.y}));
  assert.ok(pixels(g).some((v,i)=>v!==start[i]));
  g.h.x=567;
  const materialCount=stockCount(g,'stone')+stockCount(g,'dirt')+stockCount(g,'platform');
  assert.equal(editBlock(g,{x:579,y:208,place:false}),null);
  assert.equal(stockCount(g,'stone')+stockCount(g,'dirt')+stockCount(g,'platform'),materialCount);
  g.map.baseAt=(_,y)=>y>=208?'stone':null;
  g.h.x=680;
  enemy(g,706);
  swing(g);
  g.slimes.length=0;
  g.h.x=741;
  enemy(g,765);
  swing(g);
  tick(g,STEP,{special:true});
  assert.equal(bridgeFloor(g,570),Infinity);
  assert.equal(bridgeFloor(g,740),208);
  assert.ok(a.hp<500);
});

test('#107 · обычное попадание и заряд по кабану создают нить',()=>{
  const g=scene(dawnThread);
  const boar=enemy(g,520);
  swing(g);
  assert.equal(boar.hp,460);
  assert.equal(g.ancient.thread,undefined);
  const first=g.ancient.mark;
  assert.ok(first);
  charge(g);
  run(g,24);
  assert.equal(boar.hp,372);
  assert.equal(g.ancient.thread?.a,first);
  assert.ok(g.ancient.thread.b);
  assert.equal(g.ancient.mark,undefined);
  assert.equal(g.ancient.burst,undefined);
});

test('#107 · заряд с готовой нитью взрывает её и не ставит метку прямым попаданием',()=>{
  const g=scene(dawnThread);
  enemy(g,520);
  swing(g);
  swing(g);
  assert.ok(g.ancient.thread);
  g.slimes.length=0;
  g.h.x=670;
  const boar=enemy(g,694);
  swing(g);
  assert.ok(g.ancient.mark);
  const before=boar.hp;
  charge(g);
  run(g,24);
  assert.equal(boar.hp,before-88);
  assert.ok(g.ancient.burst?.fired);
  assert.equal(g.ancient.thread,undefined);
  assert.equal(g.ancient.mark,undefined);
});

test('#107 · полная длина взрыва по G, без урона за пределами нити',()=>{
  const g=scene(dawnThread);
  enemy(g,520);
  swing(g);
  g.slimes.length=0;
  g.h.x=592;
  enemy(g,626);
  swing(g);
  g.slimes.length=0;
  const middle=enemy(g,572), end=enemy(g,626), outside=enemy(g,658);
  g.h.x=770;
  charge(g);
  run(g,24);
  assert.equal(g.ancient.thread,undefined);
  assert.ok(g.ancient.burst?.fired);
  assert.equal(middle.hp,end.hp);
  assert.ok(middle.hp<=470);
  assert.equal(outside.hp,500);
  assert.ok(pixels(g).some(Boolean));
});

test('#108 · два заклинания, поворот сохраняется, занятая точка и нехватка маны отменяют обмен',()=>{
  const g=scene(hollowStar),h=g.h;
  Object.assign(g,{knowsSpark:true,knowsIce:true});
  tick(g,STEP,{cast:{kind:'spark',x:650,y:192}});
  assert.equal(g.ancient.imprint.kind,'spark');
  h.x=530;
  tick(g,STEP,{cast:{kind:'ice',x:680,y:192}});
  assert.equal(g.ancient.imprint.kind,'ice');
  assert.equal(h.mana,2);
  const occupant=enemy(g,530);
  h.x=710;
  tick(g,STEP,{special:true});
  assert.equal(h.x,710);
  assert.equal(h.mana,2);
  occupant.x=910;
  g.map.baseAt=(x,y)=>y>=208 || x===528 && y===192?'stone':null;
  tick(g,STEP,{special:true});
  assert.equal(h.x,710);
  assert.equal(h.mana,2);
  g.map.baseAt=(_,y)=>y>=208?'stone':null;
  h.mana=1;
  tick(g,STEP,{special:true});
  assert.equal(h.x,710);
  assert.equal(h.mana,1);
  h.mana=2;
  tick(g,STEP,{special:true});
  assert.equal(h.x,530);
  assert.equal(h.mana,0);
  assert.equal(g.sparks.at(-1).kind,'ice');
  assert.ok(g.sparks.at(-1).x>710 && g.sparks.at(-1).x<714);
  assert.equal(g.sparks.at(-1).y,192);
  assert.equal(g.ancient.imprint,undefined);
  assert.ok(pixels(g).some(Boolean));
  tick(g,STEP,{special:true});
  assert.equal(h.x,530);
});

test('#108 · Искра от парирования заменяет копьё, F повторяет Искру за одну ману',()=>{
  const g=scene(hollowStar),h=g.h;
  Object.assign(g,{knowsSpark:true,knowsIce:true});
  h.x=1000;
  tick(g,STEP,{cast:{kind:'ice',x:1220,y:192}});
  assert.equal(g.ancient.imprint.kind,'ice');
  assert.equal(h.mana,3);
  h.x=1080;
  tick(g,STEP,{guard:true,parrySpark:true});
  const slime=creature('slime',1088,208,'valley');
  slime.phase=.9;
  g.slimes=[slime];
  tick(g,STEP,{guard:true});
  assert.ok(h.parryFlash>0);
  assert.equal(h.mana,2);
  assert.equal(g.ancient.imprint.kind,'spark');
  assert.equal(g.ancient.imprint.x,1080);

  g.slimes.length=0;
  h.x=1250;
  tick(g,STEP,{special:true});
  assert.equal(h.x,1080);
  assert.equal(h.mana,1);
  const replay=g.sparks.at(-1);
  assert.equal(replay.kind,undefined);
  assert.ok(replay.x>1250 && replay.x<1253);
  assert.equal(g.ancient.imprint,undefined);
});

test('#108 · парирование без маны оставляет запись копья',()=>{
  const g=scene(hollowStar),h=g.h;
  Object.assign(g,{knowsSpark:true,knowsIce:true});
  h.x=1000;
  h.mana=2;
  tick(g,STEP,{cast:{kind:'ice',x:1220,y:192}});
  const imprint=g.ancient.imprint;
  h.x=1080;
  tick(g,STEP,{guard:true,parrySpark:true});
  const slime=creature('slime',1088,208,'valley');
  slime.phase=.9;
  g.slimes=[slime];
  tick(g,STEP,{guard:true});
  assert.ok(h.parryFlash>0);
  assert.equal(h.mana,0);
  assert.equal(g.ancient.imprint,imprint);
  assert.equal(g.sparks.length,1);
});

test('#108 · повтор вызова духа расходует ману и начинается в точке обмена',()=>{
  const g=scene(hollowStar);
  g.knowsSummon=true;
  tick(g,STEP,{cast:{kind:'summon'}});
  assert.equal(g.h.mana,3);
  const first=g.spirit;
  g.h.x=630;
  tick(g,STEP,{cast:{kind:'summon'}});
  assert.equal(g.spirit,first);
  assert.equal(g.ancient.imprint.x,500);
  tick(g,STEP,{special:true});
  assert.equal(g.h.x,500);
  assert.equal(g.h.mana,1);
  assert.notEqual(g.spirit,first);
  assert.ok(g.spirit.x>625);
  assert.equal(g.ancient.imprint,undefined);
});

test('#108 · лечение повторяется с расходом маны и при полном здоровье',()=>{
  const g=scene(hollowStar);
  g.knowsHeal=true;
  g.h.hp-=12;
  tick(g,STEP,{cast:{kind:'heal'}});
  const full=g.h.hp;
  assert.equal(g.h.mana,3);
  g.h.x=630;
  tick(g,STEP,{special:true});
  assert.equal(g.h.x,500);
  assert.equal(g.h.hp,full);
  assert.equal(g.h.mana,1);
  assert.equal(g.effects.filter(e=>e.id==='heal').at(-1).x,630);
  assert.equal(g.ancient.imprint,undefined);
});

for(const item of [yesterdayLight,dawnThread,hollowStar]) {
  test(item+' · клавиатура и кадры через session с сохранённым предметом',()=>{
    const g=createGame(), key='foxlight.valley.v1';
    equip(g,item);
    if(item===hollowStar)Object.assign(g,{lit:true,knowsSpark:true,knowsIce:true,grimoire:true});
    const save=snapshot(g);
    if(item===dawnThread) {
      save.rules={mode:3}; // Survive the first 40 HP strike to anchor both ends.
      save.x=322;
      delete save.y;
    }
    const data=new Map([[key,JSON.stringify(save)]]);
    const play=session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
      sound:{enable(){},play(){}}});
    let now=0, frame;
    function advance(n) {for(let i=0;i<n;i++)frame=play.frame(now+=50,512,288);}
    function tap(key,n=2) {play.keyDown(key);play.release(key);advance(n);}
    function saved() { play.save();return JSON.parse(data.get(key)); }
    const painted=color=>new Uint32Array(frame.buffer,frame.byteOffset,frame.byteLength/4).includes(c(color));
    advance(2);
    play.point(440,125);
    if(item===hollowStar) {
      tap('KeyK');
      tap('KeyI');
      const anchor=saved();
      assert.equal(anchor.mana,2);
      play.keyDown('KeyD');advance(8);play.release('KeyD');advance(1);
      assert.ok(saved().x>anchor.x+8);
      tap('KeyF');
      const after=saved();
      assert.ok(Math.abs(after.x-anchor.x)<=1);
      assert.equal(after.mana,0);
      assert.ok(painted('d6a8f7'));
    } else if(item===dawnThread) {
      tap('KeyX',11);
      tap('KeyF',1);
      assert.ok(!painted('92576f'));
      tap('KeyX',11);
      tap('KeyF');
      assert.ok(painted('92576f'));
    } else {
      for(const n of [11,11,15])tap('KeyX',n);
      play.keyDown('KeyD');advance(8);play.release('KeyD');advance(1);
      assert.ok(painted('84d9cd'));
      play.keyDown('KeyG');advance(16);
      assert.equal(saved().stamina,5);
      play.release('KeyG');advance(5);
      assert.equal(saved().stamina,3);
    }
  });
}
