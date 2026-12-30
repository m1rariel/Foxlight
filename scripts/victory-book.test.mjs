import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { text, width } from '../game/type.js';
import { createGame, snapshot } from '../game/world.js';
import { hud } from '../game/ui.js';
import { session } from '../game/session.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { itemName, addStock, stockCount } from '../game/inventory.js';
import { expand } from '../game/backpack.js';
import { regaliaRows } from '../game/regalia-table.js';
import { regalia,pairEffects } from '../game/regalia.js';
import { collectVictoryLoot,waitingPrizes } from '../game/victory-loot.js';
import { rates } from '../game/encounter-rates.js';
import { browseHunt } from '../game/hunt-book.js';

const fresh=()=>createGame(undefined,'fox',{generatorVersion:9,seed:42,size:'small'});
function earlier() {
  const g=fresh();
  g.pack=expand(g.pack);
  const save=snapshot(g);
  for(const p of save.miniSites)p.hp=0;
  save.bossWins=Object.keys(rates);
  save.bossRematchWins=['sky'];
  save.coins=380;
  return createGame(save);
}
function controls(hits,b) {
  for(const [i,a] of hits.entries()){
    assert.ok(a.x>=0 && a.y>=0 && a.x+a.w<=b.w && a.y+a.h<=b.h,a.id);
    for (const other of hits.slice(i+1)) {
      assert.ok(a.x+a.w<=other.x || other.x+other.w<=a.x || a.y+a.h<=other.y || other.y+other.h<=a.y,a.id+' / '+other.id);
    }
  }
}

test('#570 · 16 illustrated pages at 80, 90, 100% in fresh, pending and claimed saves',()=>{
  const old=earlier(), claimed=earlier();
  assert.equal(waitingPrizes(old).length,16);
  for(const row of regaliaRows)assert.equal(collectVictoryLoot(claimed,row.source),2);
  for(const g of [fresh(),old,claimed]){
    const before=snapshot(g);
    for(const scale of [80,90,100]){
      const b=new Screen(), layer=interfaceLayer(), app={mode:'hunt',px:-1,py:-1,scale,huntBosses:true};
      const frames=new Set();
      for(const row of regaliaRows) {
        const {zone,mini,source,guaranteed,extra,material,percent,costs}=row;
        app.huntPage=Object.keys(rates).indexOf(zone);
        app.huntMajor=!mini;
        b.data.fill(0);
        layer(b,app,canvas=>hud(canvas,g,0,app));
        controls(app.hits,b);
        for(const id of ['hunt-toggle','hunt-prev','hunt-next','hunt-back','hunt-mini','hunt-boss'])
          assert.ok(app.hits.some(h=>h.id===id));
        assert.equal(app.hits.some(h=>h.id==='hunt-claim'),g===old);
        assert.equal(app.hits.some(h=>h.id==='hunt-waiting'),g===old);
        const mark=b.data.reduce((v,p)=>Math.imul(v^p,65599)>>>0,0);
        assert.ok(!frames.has(mark),source);
        frames.add(mark);
        if(scale!==100)continue;
        const expected=new Screen();
        text(expected,'100%',486,53,'ffcb62',1);
        text(expected,percent+'%',486,90,'ffcb62',1);
        text(expected,(100-percent)+'%',486,123,'a4e6cc',1);
        text(expected,'или деталь · '+material,224,123,'a4e6cc');
        text(expected,regalia[guaranteed].effect,224,66,'fff1c8');
        text(expected,regalia[extra].effect,224,103,'fff1c8');
        text(expected,'Бонус пары · '+pairEffects[source],202,185,'ffcb62');
        for(let i=0;i<expected.data.length;i++)if(expected.data[i])assert.equal(b.data[i],expected.data[i],source);
        const materials='+ '+Object.entries(costs).map(([id,n])=>itemName(id)+' ×'+n).join(' + ');
        assert.ok(width(materials)<=276);
        for(const next of [extra,row.part])assert.ok(width('Получено · '+itemName(guaranteed)+' + '+itemName(next))<=288);
      }
    }
    assert.deepEqual(snapshot(g),before);
  }
});

test('#570 · Esc → L → Tab, clicks and Enter save one actual claim and leave the world paused',()=>{
  const key='foxlight.world.v2',old=snapshot(earlier());
  const files=new Map([[key,JSON.stringify(old)]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let time=0;
  const frame=()=>play.frame(time+=40,512,288).slice();
  function keypress(code){
    play.keyDown(code);
    play.release(code);
    return frame();
  }
  function click(x,y,id,right=false){
    assert.equal(play.point(x,y)?.id,id);
    play.pointerDown(0,x,y,right,false);
    play.release(0);
    return frame();
  }
  frame();
  keypress('Escape');keypress('KeyL');
  assert.equal(play.status().mode,'hunt');
  const before=files.get(key);
  keypress('Tab');
  assert.equal(play.needsTimedFrame(),false);
  click(98,180,'hunt-boss');
  keypress('ArrowUp');
  click(62,260,'hunt-claim',true);
  assert.equal(files.get(key),before);
  keypress('Enter');
  const one=files.get(key);
  assert.notEqual(one,before);
  const received=createGame(JSON.parse(one));
  assert.equal(received.coins,old.coins);
  assert.equal(received.clock,old.clock);
  assert.equal(waitingPrizes(received).length,15);
  assert.equal(stockCount(received,'mini-valley-armor'),1);
  keypress('Enter');
  assert.equal(files.get(key),one);
  click(230,260,'hunt-waiting');
  click(60,260,'hunt-claim');
  const two=createGame(JSON.parse(files.get(key)));
  assert.equal(stockCount(two,'boss-valley-weapon'),1);
  assert.equal(waitingPrizes(two).length,14);
  assert.equal(two.clock,old.clock);
  assert.equal(two.coins,old.coins);
  click(419,258,'hunt-toggle');
  assert.equal(play.point(104,67)?.id,'hunt-row-0');
  keypress('Escape');
  assert.equal(play.status().mode,'help');
  keypress('Escape');
  assert.equal(play.status().mode,'play');
});

test('#570 · «Ещё награды» cycles through all remaining victories, skipping the ones already collected',()=>{
  const g=earlier(),app={};
  browseHunt(app,'hunt-toggle',g);
  const current=()=>(app.huntMajor?'boss-':'mini-')+Object.keys(rates)[app.huntPage];
  for(const size of [16,13]) {
    const pending=waitingPrizes(g);
    assert.equal(pending.length,size);
    for(const row of pending) {
      assert.equal(current(),row.source);
      browseHunt(app,'hunt-waiting',g);
    }
    assert.equal(current(),pending[0].source);
    if(size===16){
      for(const i of [0,5,8])assert.equal(collectVictoryLoot(g,pending[i].source),2);
      browseHunt(app,'hunt-waiting',g);
    }
  }
});

test('#570 · an unavailable or full bag cannot consume a prize or accidentally invoke it from the mob tab',()=>{
  const g=earlier(),app={};
  addStock(g,'stone',999*g.pack.cells.length);
  const before=snapshot(g);
  browseHunt(app,'hunt-claim',g);
  browseHunt(app,'hunt-toggle',g);
  assert.equal(browseHunt(app,'hunt-claim',g),false);
  assert.match(app.huntMessage,/место/);
  assert.deepEqual(snapshot(g),before);
  browseHunt(app,'hunt-next',g);
  assert.equal(app.huntMessage,undefined);
  assert.equal(app.huntPage,1);
  browseHunt(app,'hunt-prev',g);
  assert.equal(app.huntPage,0);
  g.h.hp=0;
  assert.equal(collectVictoryLoot(g,'mini-valley'),0);
});
