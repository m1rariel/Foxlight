import assert from 'node:assert/strict';
import test from 'node:test';
import { drawAncient } from '../game/ancient-art.js';
import { ancientItems, yesterdayLight } from '../game/ancient-items.js';
import { c, surface } from '../game/art.js';
import { deposit, take } from '../game/chest-transfer.js';
import { CHEST_SIZE } from '../game/chests.js';
import { RECIPES } from '../game/craft.js';
import { creature } from '../game/encounters.js';
import { addStock, readableInventory, stockCount } from '../game/inventory.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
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
  Object.assign(m,{hp:50,maxHp:50,freeze:20});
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
  assert.ok(returned.hp<=47);
  assert.equal(departed.hp,50);
  assert.equal(former.hp,50);
  assert.equal(g.ancient.echo,undefined);
  assert.equal(g.ancient.replay,undefined);
});
