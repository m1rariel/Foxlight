import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { text, width } from '../game/type.js';
import { createGame, snapshot } from '../game/world.js';
import { hud } from '../game/ui.js';
import { interfaceLayer } from '../game/ui-scale.js';
import { session } from '../game/session.js';
import { browseHunt } from '../game/hunt-book.js';
import { itemName, stockCount } from '../game/inventory.js';
import { rates } from '../game/encounter-rates.js';
import { treasureRoll, waitingTreasures } from '../game/treasure.js';
import { treasureById, treasureRows } from '../game/treasure-table.js';
import { stationNames } from '../game/workshop.js';

const fresh=()=>createGame(undefined,'fox',{generatorVersion:9,seed:42,size:'small'});
const zones=Object.keys(rates);
function controls(hits,b){
  for(const [i,a] of hits.entries()){
    assert.ok(a.x>=0 && a.y>=0 && a.x+a.w<=b.w && a.y+a.h<=b.h,a.id);
    for(const o of hits.slice(i+1))
      assert.ok(a.x+a.w<=o.x || o.x+o.w<=a.x || a.y+a.h<=o.y || o.y+o.h<=a.y,a.id+' / '+o.id);
  }
}

test('#573 · 225 guide views, 3 claim states and 3 interface scales, no clipped rates or crossed controls',()=>{
  const g=fresh();
  for(const state of ['fresh','pending','empty']){
    if(state!=='fresh'){
      g.greenPortal.claimed=true;
      for(const row of treasureRows)g.treasureLoot[row.id]=treasureRoll(g.mapSpec.seed,row)
        .map(c=>({...c,left:state==='empty'?0:c.count}));
    }
    const before=snapshot(g);
    for(const scale of [80,90,100]){
      const app={mode:'hunt',px:-1,py:-1,scale},frames=new Set(),layer=interfaceLayer(),b=new Screen();
      for(const r of treasureRows){
        app.huntPage=zones.indexOf(r.zone);
        app.treasureId=r.id;
        b.data.fill(0);
        layer(b,app,canvas=>hud(canvas,g,0,app));
        controls(app.hits,b);
        const has=id=>app.hits.some(h=>h.id==='hunt-'+id);
        for(const id of ['treasures','toggle','prev','next','back','box-'+r.id])assert.ok(has(id),id);
        assert.equal(has('claim'),state==='pending');
        assert.equal(has('waiting'),state==='pending');
        assert.equal(has('hint'),state!=='pending');
        const mark=b.data.reduce((v,p)=>Math.imul(v^p,65599)>>>0,0);
        assert.ok(!frames.has(mark),r.id);
        frames.add(mark);
        if(scale!==100)continue;
        const expected=new Screen();
        text(expected,r.percent+'%',488,53,'ffcb62',1);
        text(expected,(100-r.percent)+'%',488,85,'ffcb62',1);
        text(expected,r.gear.effect,231,67,'fff1c8');
        text(expected,r.recipe+' · Из детали · '+stationNames[r.station],214,104,'ffcb62');
        for(const [i,s] of r.supplies.entries()){
          const chance=s.percent+'%';
          text(expected,chance,488,138+i*18,s.percent===100?'a4e6cc':'ffcb62',1);
          assert.ok(width(itemName(s.item))+width('×'+s.max)<145,s.item);
        }
        for(let i=0;i<expected.data.length;i++)if(expected.data[i])assert.equal(b.data[i],expected.data[i],r.id);
        assert.ok(width(r.gear.effect)<=257,r.id);
        assert.ok(width(r.title)<=145,r.title);
        assert.ok(width('+ '+Object.entries(r.costs).map(([k,n])=>itemName(k)+' ×'+n).join(' + '))<=271);
      }
    }
    assert.deepEqual(snapshot(g),before);
  }
});

test('#573 · navigation by zone and hint reaches every site without revealing the roll or changing the world',()=>{
  const app={},g=fresh(),before=snapshot(g);
  browseHunt(app,'hunt-treasures',g);
  for(const zone of zones){
    const rows=treasureRows.filter(r=>r.zone===zone);
    for(const row of rows){
      assert.equal(app.treasureId,row.id);
      browseHunt(app,'hunt-hint',g);
      assert.match(app.huntMessage,row.field?/^Сундук · /:/^Портал · /);
      assert.ok(width(app.huntMessage)<279);
      assert.ok(!browseHunt(app,'hunt-claim',g));
      browseHunt(app,'hunt-down',g);
      assert.equal(app.huntMessage,undefined);
    }
    assert.equal(app.treasureId,zone);
    browseHunt(app,'hunt-up',g);
    assert.equal(app.treasureId,rows.at(-1).id);
    browseHunt(app,'hunt-next',g);
  }
  assert.equal(app.treasureId,'valley');
  assert.deepEqual(snapshot(g),before);
  browseHunt(app,'hunt-hint',createGame());
  assert.equal(app.huntMessage,'В этом мире нет такой точки');
});

function run(save){
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(save)]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let t=0;
  const frame=()=>play.frame(t+=40,512,288).slice();
  function press(id){
    play.keyDown(id);
    play.release(id);
    return frame();
  }
  function click(x,y,id,right=false){
    assert.equal(play.point(x,y)?.id,id);
    play.pointerDown(0,x,y,right,false);
    play.release(0);
    return frame();
  }
  frame();
  return {play,press,click,frame,save:()=>JSON.parse(files.get(key))};
}

test('#573 · E saves opening immediately, before the next timer and before a restart',()=>{
  const g=fresh(),p=g.treasureSites.find(p=>p.id==='valley');
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  const first=run(snapshot(g));
  first.press('KeyE');
  const data=first.save(),coins=g.coins+treasureById.valley.coins;
  assert.equal(data.coins,coins);
  const found=data.treasureLoot.valley[0];
  assert.equal(found.left,1);
  const next=run(data);
  next.press('KeyE');
  next.press('Enter');
  assert.equal(next.save().coins,coins);
  assert.equal(stockCount(createGame(next.save()),found.item),1);
});

test('#573 · Esc, L, T, clicks, Enter, H, Tab and wheel, only pending items can be collected while paused',()=>{
  const g=fresh();
  for(const id of ['valley','sky'])g.treasureLoot[id]=treasureRoll(42,treasureById[id]);
  const {play,press,click,frame,save}=run(snapshot(g));
  press('Escape');press('KeyL');
  const before=save();
  click(292,260,'hunt-treasures');
  assert.equal(play.status().mode,'hunt');
  assert.equal(play.needsTimedFrame(),false);
  click(67,260,'hunt-claim',true);
  assert.deepEqual(save(),before);
  press('Enter');
  const first=save();
  assert.equal(waitingTreasures(createGame(first)).length,1);
  assert.equal(first.clock,before.clock);
  assert.equal(first.coins,before.coins);
  press('Enter');
  assert.deepEqual(save(),first);
  play.point(-1,-1);
  const original=frame();
  assert.notDeepEqual(press('KeyH'),original);
  click(91,103,'hunt-box-blue');
  assert.equal(play.point(69,259)?.id,'hunt-hint');
  press('Enter');
  assert.deepEqual(save(),first);
  click(211,261,'hunt-waiting');
  click(63,260,'hunt-claim');
  const done=save();
  assert.equal(waitingTreasures(createGame(done)).length,0);
  for(const id of ['valley','sky'])assert.equal(stockCount(createGame(done),done.treasureLoot[id][0].item),1);
  assert.equal(done.coins,before.coins);
  assert.equal(done.clock,before.clock);
  press('ArrowRight');
  assert.equal(play.point(68,59)?.id,'hunt-box-valley');
  play.wheel(1);frame();
  assert.equal(play.point(68,59)?.id,'hunt-box-jungle');
  press('Tab');
  assert.equal(play.point(68,180)?.id,'hunt-boss');
  press('KeyT');
  assert.equal(play.point(68,59)?.id,'hunt-box-jungle');
  press('KeyT');
  assert.equal(play.point(68,180)?.id,'hunt-boss');
  press('Escape');
  assert.equal(play.status().mode,'help');
  assert.deepEqual(save(),done);
});
