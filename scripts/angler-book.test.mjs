import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { text, width } from '../game/type.js';
import { session } from '../game/session.js';
import { createGame, snapshot } from '../game/world.js';
import { hud } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { viewport } from '../game/viewport.js';
import { combatOptions } from '../game/combat-options.js';
import { castingRows, fishingSpot } from '../game/fishing.js';
import { CELL } from '../game/grid.js';
import { addStock, bindQuick, stockCount } from '../game/inventory.js';
import { anglerRows } from '../game/angler-table.js';
import { catchModes, fishingRod } from '../game/fishing-items.js';
import { browseHunt } from '../game/hunt-book.js';
import { waitingCatches } from '../game/angler-loot.js';

const fresh=()=>createGame(undefined,'fox',{generatorVersion:9,seed:42,size:'small'},{mode:0});
function pending(g,row){
  g.fishingLog[row.zone]={common:1,rare:0,legendary:1,pending:{[row.item]:1,[row.fish]:1}};
}
function run(g,scale){
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const library=scale && {options:{scale,combatOptions:combatOptions()}};
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}},
    library,initialGame:scale?g:undefined});
  let t=0;
  const frame=()=>play.frame(t+=40,512,288).slice();
  const press=id=>{play.keyDown(id);play.release(id);return frame();};
  function click(x,y,id,right=false){
    assert.equal(play.point(x,y)?.id,id);
    play.pointerDown(0,x,y,right,false);
    play.release(0);
    return frame();
  }
  frame();
  return {play,press,click,frame,save:()=>JSON.parse(files.get(key))};
}
function controls({hits},b){
  for(const [i,a] of hits.entries()){
    assert.ok(a.x>=0 && a.y>=0 && a.x+a.w<=b.w && a.y+a.h<=b.h,a.id);
    for(const o of hits.slice(i+1))
      assert.ok(a.x+a.w<=o.x || o.x+o.w<=a.x || a.y+a.h<=o.y || o.y+o.h<=a.y,a.id+' / '+o.id);
  }
  return id=>hits.some(h=>h.id==='hunt-'+id);
}

test('#576 · eight pages at three Mac scales before and after catches, all 96 published odds read from the real table',()=>{
  const g=fresh();
  for(const state of ['empty','waiting']){
    if(state==='waiting')for(const r of anglerRows)pending(g,r);
    const before=snapshot(g);
    for(const scale of [80,90,100]){
      const app={mode:'hunt',px:-1,py:-1,scale},b=new Screen(),layer=interfaceLayer(),seen=new Set();
      browseHunt(app,'hunt-fishing',g);
      for(const row of anglerRows){
        b.data.fill(0);
        layer(b,app,canvas=>hud(canvas,g,0,app));
        const has=controls(app,b);
        for(const id of ['treasures','toggle','fishing','prev','next','back'])assert.ok(has(id),id);
        assert.equal(has('claim'),state==='waiting');
        assert.equal(has('waiting'),state==='waiting');
        assert.equal(has('hint'),state==='empty');
        const mark=b.data.reduce((v,p)=>Math.imul(v^p,65599)>>>0,0);
        assert.ok(!seen.has(mark),row.zone);
        seen.add(mark);
        if(scale===100){
          const expected=new Screen();
          for(const [i,{id}] of catchModes.entries()){
            const odds=row.odds[id];
            for(const [j,key] of ['ready','pieces','local','extra'].entries()){
              const label=odds[key]+'%'+(key==='pieces'?' ×'+odds.quantity:'');
              text(expected,label,[247,342,440][i],81+19*j,odds[key]===100?'a4e6cc':'ffcb62',.5);
            }
          }
          text(expected,row.gear.effect,23,171,'95cdff');
          for(const [i,pixel] of expected.data.entries())if(pixel)assert.equal(b.data[i],pixel,row.zone+' '+i);
        }
        browseHunt(app,'hunt-hint',g);
        assert.match(app.huntMessage,/^Вода · /);
        assert.ok(width(app.huntMessage)<462);
        assert.doesNotMatch(app.huntMessage,/подготовь/);
        browseHunt(app,'hunt-next',g);
      }
      assert.equal(app.huntPage,0);
    }
    assert.deepEqual(snapshot(g),before);
  }
});
test('#576 · empty water hint never recreates drained pools and navigating from chests or bosses never generates a catch',()=>{
  const g=fresh(),app={};
  g.water.cells.clear();
  const before=snapshot(g);
  for(const entry of ['hunt-toggle','hunt-treasures']){
    browseHunt(app,entry,g);
    browseHunt(app,'hunt-fishing',g);
    assert.ok(app.huntFishing);
    assert.ok(!app.treasureId);
    browseHunt(app,'hunt-hint',g);
    assert.match(app.huntMessage,/ведре/);
    browseHunt(app,'hunt-claim',g);
    browseHunt(app,'hunt-fishing',g);
    assert.ok(!app.huntFishing);
  }
  assert.deepEqual(snapshot(g),before);
});
test('#576 · Esc, L, F, H, Tab, T, wheel and Enter preserve time, claims save once and reject secondary clicks',()=>{
  const g=fresh();
  pending(g,anglerRows[1]);pending(g,anglerRows[7]);
  const {play,press,frame,click,save}=run(g);
  press('Escape');press('KeyL');
  const before=save();
  click(62,32,'hunt-fishing');
  assert.equal(play.status().mode,'hunt');
  assert.equal(play.needsTimedFrame(),false);
  click(65,261,'hunt-claim',true);
  assert.deepEqual(save(),before);
  press('Enter');
  const first=save();
  assert.equal(first.clock,before.clock);
  assert.equal(first.coins,before.coins);
  assert.equal(stockCount(createGame(first),'tackle-jungle'),1);
  assert.equal(waitingCatches(createGame(first)).length,1);
  press('Enter');
  assert.deepEqual(save(),first);
  play.point(-1,-1);
  const old=frame();
  assert.notDeepEqual(press('KeyH'),old);
  click(179,260,'hunt-waiting');
  click(65,260,'hunt-claim');
  const done=save();
  assert.equal(stockCount(createGame(done),'tackle-sky'),1);
  assert.equal(waitingCatches(createGame(done)).length,0);
  assert.equal(done.clock,before.clock);
  assert.deepEqual(done.professions,before.professions);
  const next=press('ArrowRight');
  play.wheel(-1);
  assert.notDeepEqual(frame(),next);
  press('KeyT');
  assert.ok(play.point(69,60)?.id.startsWith('hunt-box-'));
  press('KeyF');
  assert.equal(play.point(68,260)?.id,'hunt-hint');
  press('Tab');
  assert.equal(play.point(68,180)?.id,'hunt-boss');
  press('KeyF');press('Escape');
  assert.equal(play.status().mode,'help');
  press('KeyL');
  assert.equal(play.point(68,180)?.id,'hunt-boss');
  assert.deepEqual(save(),done);
});
test('#576 · rod shortcut returns to play, disappears during a cast and saves a landed catch before the next autosave',()=>{
  const g=fresh();
  Object.assign(g.h,{x:2000,y:160,grounded:true});
  assert.equal(addStock(g,fishingRod,1),1);
  assert.ok(bindQuick(g,5,{slot:g.pack.cells.findIndex(c=>c?.item===fishingRod)}));
  const {play,press,frame,click,save}=run(g);
  press('Digit6');
  click(256,185,'fishing-guide');
  assert.equal(play.status().mode,'hunt');
  assert.equal(play.point(65,261)?.id,'hunt-hint');
  press('Escape');
  assert.equal(play.status().mode,'play');
  const {x,y}=viewport(createGame(snapshot(g)));
  const cast=()=>click(2024-x,162-y,undefined);
  cast();
  assert.notEqual(play.point(256,185)?.id,'fishing-guide');
  for(let i=0;i<53;i++)frame();
  const before=save();
  assert.equal(before.fishingLog,undefined);
  cast();
  const landed=save();
  assert.equal(landed.fishingLog.jungle.common,1);
  assert.equal(stockCount(createGame(landed),'fish'),1);
  assert.ok(landed.clock-before.clock<1);
  assert.equal(play.point(256,185)?.id,'fishing-guide');
});

test('#576 · actual Mac input can reach each pool through the rod controls at 80%, 90% and 100%',()=>{
  const world=fresh();
  assert.equal(addStock(world,fishingRod,1),1);
  assert.ok(bindQuick(world,5,{slot:world.pack.cells.findIndex(c=>c?.item===fishingRod)}));
  for(const {zone} of anglerRows){
    const spot=fishingSpot(world,zone);
    const save={...snapshot(world),...spot.bank};
    for(const scale of [80,90,100]){
      const g=createGame(save);
      const {play,press,click}=run(g,scale);
      press('Digit6');
      const {x,y}=viewport(g);
      const note=zone+' '+scale;
      assert.ok(castingRows(g).includes(spot.y),note);
      for(const u of zone==='valley'?[1336,1352]:[spot.x]){
        for(let v=0;v<CELL;v++)assert.equal(play.point(u-x,spot.y+v-y)?.id,undefined,note+' row '+v);
      }
      click(spot.x-x,spot.y+8-y,undefined);
      assert.equal(play.status().mode,'play',note);
      assert.equal(g.fishing?.zone,zone,note);
    }
  }
});

test('#576 · the book shows the remaining XP to the cap, then stops promising experience',()=>{
  const g=fresh(),app={mode:'hunt',huntFishing:true,px:-1,py:-1};
  for(const [xp,label] of [[85,'+5 опыта'],[89,'+1 опыта'],[90,'опыт на пределе']]){
    g.professions.fishing.xp=xp;
    const b=new Screen(),expected=new Screen();
    hud(b,g,0,app);
    text(expected,'Рыба ×1 · '+label,23,50,'ffcb62');
    for(const [i,pixel] of expected.data.entries())if(pixel)assert.equal(b.data[i],pixel,xp+' XP');
  }
});
