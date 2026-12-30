import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { addStock, bindQuick, stockCount } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { blockTarget, editBlock } from '../game/terrain.js';
import { miningTargets } from '../game/mining-hold.js';
import { burrow } from '../game/abilities.js';
import { renderer } from '../game/render.js';
import { session } from '../game/session.js';
import { c } from '../game/art.js';

const picks=['pickaxe','gearR059','gearR063','gearR067','gearR071','gearR075'];
const minimum={copperOre:0,tinOre:1,ironOre:2,silverOre:3,goldOre:3,cobaltOre:3,titaniumOre:4};
const cell={x:272,y:192};
function vein(g,ore) {
  const base=g.map.baseAt;
  g.map={...g.map,baseAt:(x,y,layer)=>layer==='front' && x===cell.x && y===cell.y?ore:base(x,y,layer)};
}
function choose(g,tier) {
  const item=picks[tier];
  if (!stockCount(g,item)) assert.equal(addStock(g,item,1),1);
  assert.ok(bindQuick(g,8,{slot:g.pack.cells.findIndex(c=>c?.item===item)}));
  assert.ok(selectSlot(g,{},8));
}

for(const [ore,min] of Object.entries(minimum))test('#574 · '+ore+' checks all six picks, hold and burrow',()=>{
  for(let tier=0;tier<picks.length;tier++){
    const g=createGame(undefined,'rabbit');
    Object.assign(g.h,{x:264,y:208,face:1,grounded:true});
    vein(g,ore);
    choose(g,tier);
    const allowed=tier>=min;
    const target=blockTarget(g,cell);
    assert.equal(target.ok,allowed);
    assert.equal(!!target.hint,!allowed);
    assert.equal(miningTargets(g,{x:320,y:192}).some(p=>p.x===cell.x && p.y===cell.y),allowed);
    assert.equal(burrow(g,false),allowed);
    assert.equal(stockCount(g,ore),Number(allowed));
    assert.equal(editBlock(g,cell),null);
  }
});

test('#574 · putting away the iron pick before contact cancels cobalt mining',()=>{
  const g=createGame();
  vein(g,'cobaltOre');
  choose(g,3);
  tick(g,STEP,{block:cell});
  assert.ok(g.h.action?.block);
  assert.ok(selectSlot(g,{},1));
  for(let i=0;i<100;i++)tick(g,STEP);
  assert.equal(stockCount(g,'cobaltOre'),0);
  assert.equal(blockTarget(g,cell).hint,'Нужна железная кирка');
});

test('#574 · locked vein shows a red cursor and the required pick on a held click',()=>{
  const raw=JSON.stringify(snapshot(createGame()));
  const paint=renderer();
  let world,app,frame;
  const play=session({
    storage:{probe(){},getItem:k=>k==='foxlight.valley.v1'?raw:null,setItem(){}},
    sound:{enable(){},play(){}},
    draw(g,ui){
      if(!world)vein(g,'ironOre');
      world=g;app=ui;
      return frame=paint(g,ui);
    },
  });
  play.frame(1);
  play.keyDown('Digit2');play.release('Digit2');play.frame(45);
  const x=cell.x-app.cam,y=cell.y+app.viewTop;
  play.point(x+8,y+8);play.frame(85);
  assert.equal(frame.data[y*512+x],c('ff8a72'));
  play.pointerDown(0,x+8,y+8,false,false);
  for(let i=1;i<=15;i++)play.frame(85+i*60);
  play.release(0);
  assert.equal(world.toast,'Нужна бронзовая кирка');
  assert.equal(stockCount(world,'ironOre'),0);
  assert.equal(world.dirt,0);
});

test('#579 · each pick breaks the same block sooner, only on the second strike',()=>{
  for (const material of ['dirt','stone','copperOre']) {
    let previous=Infinity;
    for (let tier=0;tier<picks.length;tier++) {
      const g=createGame();
      Object.assign(g.h,{x:264,y:208,grounded:true});
      vein(g,material);
      choose(g,tier);
      const before=stockCount(g,material);
      tick(g,STEP,{block:cell});
      let frames=1, progress=0, second=false;
      while(g.h.action && frames<125) {
        const mine=g.h.action.mining;
        assert.ok(mine.progress>progress && mine.progress<1);
        progress=mine.progress;
        second ||= mine.second;
        assert.equal(stockCount(g,material),before);
        tick(g,STEP);
        frames++;
      }
      assert.ok(second && frames<previous);
      assert.ok(Math.abs(frames*STEP-.81*(1-tier/10))<=STEP);
      if (tier) assert.equal(g.h.seriesTool.effect,'Блок · '+(100-10*tier)+'% времени');
      assert.equal(stockCount(g,material),before+1);
      previous=frames;
    }
  }
});
