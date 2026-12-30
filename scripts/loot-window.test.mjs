import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { lootAction } from '../game/loot-window.js';
import { session } from '../game/session.js';
import { expand, MAX_STACK } from '../game/backpack.js';
import { addStock, stockCount } from '../game/inventory.js';
import { treasureLeft, treasureRoll } from '../game/treasure.js';
import { treasureRows } from '../game/treasure-table.js';
import { crossColorHall, reachDungeonRoom } from './dungeon-travel.mjs';
import { Screen } from '../game/art.js';
import { hud } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';

function world(){
  const g=createGame(undefined,'fox',{generatorVersion:9,seed:42,size:'small'});
  const p=g.treasureSites.find(p=>p.id==='valley');
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  return g;
}
function open(g){
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=0;
  const frame=()=>play.frame(now+=40,512,288);
  function press(k){play.keyDown(k);frame();play.release(k);frame();}
  frame();press('KeyE');
  assert.equal(play.status().mode,'pack');
  function point(id){
    for(let y=4;y<288;y+=8)for(let x=4;x<512;x+=8)
      if(play.point(x,y)?.id===id)return [x,y];
    assert.fail('missing '+id);
  }
  function drag(from,to,right=false,mods={}){
    play.pointerDown(0,...point(from),right,false,mods);
    frame();
    const dest=Array.isArray(to)?to:point(to);
    play.movePointer(...dest);
    frame();
    play.release(0,...dest);
    frame();
  }
  return {play,press,drag,read:()=>createGame(JSON.parse(files.get(key)))};
}

test('#611 · drag to exact slot, reject incompatible drops, cancel outside and resume saved leftovers',()=>{
  const g=world(),s=open(g),start=s.read(),coins=start.coins;
  const [rare,supply]=start.treasureLoot.valley;
  assert.equal(rare.left,1);
  assert.equal(stockCount(start,rare.item),0);
  s.drag('loot:0','bag:'+g.pack.cells.findIndex(Boolean));
  s.drag('loot:0',[-1,-1]);
  assert.deepEqual(s.read().treasureLoot,start.treasureLoot);
  s.drag('loot:0','bag:29');
  assert.equal(s.read().pack.cells[29].item,rare.item);
  assert.equal(s.read().treasureLoot.valley[0].left,0);
  s.press('Escape');
  assert.equal(s.play.status().mode,'play');
  const r=open(s.read());
  assert.equal(r.read().coins,coins);
  r.drag('loot:1','loot:1',true);
  assert.equal(r.read().treasureLoot.valley[1].left,supply.left-1);
  r.drag('loot:1',[0,0],false,{shiftKey:true});
  assert.equal(r.read().treasureLoot.valley[1].left,0);
  r.press('Enter');
  assert.ok(!treasureLeft(r.read().treasureLoot.valley));
  assert.equal(stockCount(r.read(),rare.item),1);
});

test('#611 · target nearly full and no free slots, leave exact remainder',()=>{
  const g=world();
  addStock(g,'torch',MAX_STACK-stockCount(g,'torch')-1);
  addStock(g,'sand',MAX_STACK*30);
  const s=open(g),slot=g.pack.cells.findIndex(c=>c.item==='torch');
  const n=s.read().treasureLoot.valley[1].left;
  s.drag('loot:1','bag:'+slot);
  s.press('Enter');
  assert.equal(s.read().pack.cells[slot].count,MAX_STACK);
  assert.equal(s.read().treasureLoot.valley[1].left,n-1);
  assert.equal(s.read().treasureLoot.valley[0].left,1);
});

test('#611 · second page accepts selected loot, pause survives blur',()=>{
  const g=world();
  g.pack=expand(g.pack);
  const s=open(g);
  s.drag('loot:0','loot:0');
  s.drag('page:1',[0,0]);
  s.drag('bag:59',[0,0]);
  s.press('Enter');
  s.press('Enter');
  s.drag('page:0',[0,0]);
  s.drag('page:1',[0,0]);
  s.play.blur();
  assert.equal(s.read().pack.cells[59].item,s.read().treasureLoot.valley[0].item);
  assert.equal(s.play.status().mode,'pack');
});

test('#611 · green hall pays the key on opening and pauses for mouse collection',()=>{
  const g=world(),p=g.greenPortal;
  Object.assign(g.h,{x:p.x,y:p.y});
  tick(g,STEP,{press:true,use:true});
  reachDungeonRoom(g);
  crossColorHall(g,'right');
  const s=open(g);
  assert.ok(s.read().greenPortal.claimed);
  s.drag('loot:0','bag:29');
  assert.equal(s.read().pack.cells[29].item,s.read().treasureLoot.green[0].item);
  s.drag('collect',[0,0]);
  assert.ok(!treasureLeft(s.read().treasureLoot.green));
  s.press('Escape');
  assert.ok(s.read().expedition);
});

test('#611 · all 25 loot panels at three UI scales have distinct reachable controls',()=>{
  const g=world(),layer=interfaceLayer(),b=new Screen();
  for(const scale of [80,90,100])for(const row of treasureRows){
    const items=g.treasureLoot[row.id]=treasureRoll(42,row);
    const app={mode:'pack',loot:{id:row.id,page:0},scale,px:-1,py:-1};
    layer(b,app,canvas=>hud(canvas,g,0,app));
    assert.equal(app.hits.length,items.length+32);
    for(const [i,a] of app.hits.entries()){
      assert.ok(a.x>=0 && a.y>=0 && a.x+a.w<=b.w && a.y+a.h<=b.h,a.id);
      for(const o of app.hits.slice(i+1))
        assert.ok(a.x+a.w<=o.x || o.x+o.w<=a.x || a.y+a.h<=o.y || o.y+o.h<=a.y,a.id+' / '+o.id);
    }
  }
});

test('#611 · repeated Enter on an empty chest cannot report a full backpack',()=>{
  const g=world(),app={loot:{id:'valley'}};
  tick(g,STEP,{press:true,use:true});
  assert.ok(lootAction(g,app,'collect'));
  const before=snapshot(g);
  assert.ok(!lootAction(g,app,'collect'));
  assert.equal(app.packHint,'');
  assert.deepEqual(snapshot(g),before);
});
