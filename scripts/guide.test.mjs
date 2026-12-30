import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, promptFor } from '../game/world.js';
import { createGuide, guideEvent, guideGoal, guideRecipe, guideTarget, tickGuide, saveGuide,
  trackGuideRecipe, showGuideTarget, setGuideMode } from '../game/guide.js';
import { guideCard, chapters } from '../game/guide-pages.js';
import { addStock, removeStock } from '../game/inventory.js';
import { selectSlot } from '../game/pack-controls.js';
import { guideAction } from '../game/guide-ui.js';
import { session } from '../game/session.js';
import { hud } from '../game/ui.js';
import { Screen } from '../game/art.js';
import { walk, run } from './material-route.mjs';
import { lightBeacon } from './finale-route.mjs';
import { newBeaconRoute, stepBeaconRoute } from './beacon-route.mjs';

function start(seed=1,mode='novice') {
  const g=createGame(null,'fox',{size:'small',seed,generatorVersion:9});
  g.guide=createGuide(null,mode);
  return g;
}
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('#621 · two input routes light the beacon in different orders, then cast and reload',()=>{
  const legacy=newBeaconRoute();
  legacy.world.guide=createGuide();
  while (!legacy.done) stepBeaconRoute(legacy);
  const generated=start();
  lightBeacon(generated);
  for (const g of [legacy.world,generated]) {
    assert.ok(g.lit && g.knowsSpark);
    assert.equal(guideGoal(g),'cast');
    assert.ok(!g.guide.seen.has('bench'));
    const mana=g.h.mana;
    tick(g,STEP,{cast:{x:g.h.x+48,y:g.h.y-20}});
    assert.equal(g.h.mana,mana-1);
    assert.equal(guideGoal(g),'next');
    assert.equal(guideGoal(reload(g)),'next');
  }
  assert.deepEqual(chapters.at(-1)[1],['workshop','metal','garden','fishing','weapon','magic','biome','home']);
});

test('#621 · actual rejection on a green tree gives a starter tree and the copper axe path',()=>{
  const g=start(42);
  walk(g,6);
  assert.ok(selectSlot(g,{},2));
  assert.equal(promptFor(g,2).entity.style,'green');
  run(g,1,{press:true,attack:true});
  const lesson=guideCard(g);
  assert.equal(lesson.id,'tree');
  assert.match(lesson.goal,/медный топор/);
  assert.equal(lesson.recipe,'R060');
  const normal=guideTarget(g,'tree');
  assert.ok(!normal.style || normal.style==='shade');
  assert.equal(guideRecipe(g,lesson.recipe).known,false);
  assert.equal(guideRecipe(g,lesson.recipe).costs,undefined);
  assert.equal(g.bag[2],0);
  assert.ok(showGuideTarget(g,'tree'));
  walk(g,normal.x);
  assert.equal(promptFor(g,2).hint,undefined);
  for (let i=0;i<3;i++) {run(g,1,{press:true,attack:true});run(g,90);}
  assert.equal(g.bag[2],1);
  assert.notEqual(guideTarget(g,'tree').x,normal.x);
  run(g,730);
  assert.equal(g.guide.marker,null);
});

test('#621 · recipe tracking follows actual discoveries and nearby storage without consuming anything',()=>{
  const g=start();
  const id='R060';
  assert.ok(trackGuideRecipe(g,id));
  assert.match(guideCard(g).hint,/Медь/);
  assert.equal(guideRecipe(g,id).known,false);
  addStock(g,'copper',1);
  addStock(g,'wood',1);
  const chest={id:1,x:g.h.x+96,y:g.h.y,slots:Array(40).fill(null)};
  chest.slots[0]={item:'copper',count:2};
  g.chests.push(chest);
  const info=guideRecipe(g,id);
  assert.equal(info.known,true);
  assert.deepEqual(info.costs.map(c=>[c.item,c.have,c.count]),[['copper',3,3],['wood',1,1]]);
  assert.equal(info.ready,false);
  assert.match(info.hint,/верстак/);
  g.workbenches.push({x:g.h.x,y:g.h.y});
  assert.equal(guideRecipe(g,id).ready,true);
  chest.x++;
  assert.equal(guideRecipe(g,id).ready,false);
  assert.equal(chest.slots[0].count,2);
  assert.equal(g.bag[2],1);
  assert.equal(g.guide.tracked,id);
});

test('#621 · skipped lessons never gate progress, spending a required item reopens it',()=>{
  const g=start();
  assert.equal(guideGoal(g),'plant');
  for (const id of ['spark','wood','crop','stone']) addStock(g,id,1);
  assert.equal(guideGoal(g),'beacon');
  assert.equal(g.guide.seen.has('pack'),false);
  removeStock(g,'wood',1);
  assert.equal(guideGoal(g),'wood');
  addStock(g,'wood',1);
  removeStock(g,'spark',1);
  assert.equal(guideGoal(g),'pack');
  guideEvent(g,'pack');
  assert.equal(guideGoal(g),'spark');
  assert.equal(guideTarget(g,'spark').tutorial,true);
});

test('#621 · an unfinished crop, mint and a ripe food crop have distinct targets',()=>{
  const g=start();
  g.cropKinds[0]='mint'; g.crops[0]=12;
  assert.equal(guideGoal(g),'plant');
  g.crops[1]=1;
  assert.equal(guideGoal(g),'grow');
  g.crops[1]=9;
  assert.equal(guideGoal(g),'crop');
  assert.equal(guideTarget(g,'crop').x,201);
  g.crops[1]=-1;
  g.plots.push({x:280,y:208,kind:'crop',age:9});
  assert.equal(guideGoal(g),'crop');
  assert.equal(guideTarget(g,'crop').x,280);
});

test('#621 · first events, repeat refusals, quiet combat, delayed help and disabled mode',()=>{
  const g=start();
  tickGuide(g,26);
  assert.ok(g.guide.idle>=25);
  guideEvent(g,'tree',{entity:{style:'maple'}});
  guideEvent(g,'tree',{entity:{style:'maple'}});
  assert.equal(g.guide.hints.length,1);
  assert.equal(guideCard(g).recipe,'R064');
  assert.equal(g.guide.hints[0].more,true);
  g.h.hurt=1;
  tickGuide(g,STEP);
  assert.ok(g.guide.quiet>0);
  assert.equal(g.guide.hints[0].remaining,10);
  g.h.hurt=0;
  setGuideMode(g,'standard');
  guideEvent(g,'pack');
  assert.equal(g.guide.hints.length,0);
  guideEvent(g,'pick','Нужна стальная кирка');
  assert.equal(guideCard(g).recipe,'R071');
  setGuideMode(g,'novice');
  addStock(g,'copperOre',1);
  addStock(g,'copper',1);
  tickGuide(g,3);
  assert.deepEqual(g.guide.hints.map(h=>h.id),['ore','smelt']);
  tickGuide(g,7);tickGuide(g,7);
  guideEvent(g,'smelt');
  assert.equal(g.guide.hints.length,0);
  setGuideMode(g,'off');
  guideEvent(g,'full');
  assert.equal(g.guide.hints.length,0);
  const old=createGame();
  assert.equal(old.guide.mode,'off');
  assert.equal(snapshot(old).guide,undefined);
  assert.doesNotThrow(()=>tickGuide({guide:old.guide},STEP));
  const shallow={...old};
  delete shallow.guide;
  assert.doesNotThrow(()=>hud(new Screen(),shallow,0,{mode:'play',hits:[],viewTop:0}));
});

test('#621 · personal progress persists while pointers, transient tips and invalid fields do not',()=>{
  const g=start();
  guideEvent(g,'pack');
  showGuideTarget(g,'stone');
  trackGuideRecipe(g,'R060');
  g.guide.collapsed=true;
  const copy=reload(g);
  assert.deepEqual(saveGuide(copy),saveGuide(g));
  assert.equal(copy.guide.marker,null);
  assert.equal(copy.guide.hints.length,0);
  setGuideMode(copy,'off');
  const paused=reload(copy);
  assert.equal(paused.guide.mode,'off');
  assert.ok(paused.guide.seen.has('pack'));
  assert.equal(paused.guide.tracked,'R060');
  const invalid=createGuide({mode:'never',seen:['fake','pack','pack',{},'__proto__'],tracked:'bogus',axe:'R001',pick:3},'off');
  assert.equal(invalid.mode,'off');
  assert.deepEqual([...invalid.seen],['pack']);
  assert.equal(invalid.tracked,null);
  assert.equal(invalid.axe,'R060');
});

test('#621 · the guide uses actual HUD hits, opens from Q, restores modes and links to crafting',()=>{
  const source=start();
  const files=new Map([['foxlight.world.v2',JSON.stringify(snapshot(source))]]);
  const screen=new Screen();
  let app;
  const play=session({storage:{probe(){},getItem:key=>files.get(key),setItem:(key,val)=>files.set(key,val)},
    sound:{play(){},enable(){}},draw(g,a){app=a;a.viewTop=0;hud(screen,g,0,a);return screen;}});
  let t=0;
  const frame=()=>play.frame(t+=20,512,288);
  function click(id) {
    const hit=app.hits.find(h=>h.id==='guide:'+id);
    assert.ok(hit,id);
    play.pointerDown('mouse',hit.x+hit.w/2,hit.y+hit.h/2,false,false);
    play.release('mouse');frame();
  }
  function key(k) {play.keyDown(k);play.release(k);frame();}
  frame();
  click('collapse');
  assert.ok(play.world.guide.collapsed);
  click('collapse');click('show');
  assert.ok(play.world.guide.marker);
  click('open');click('mode:off');click('close');
  assert.equal(app.mode,'play');
  assert.ok(!app.hits.some(h=>h.id.startsWith('guide:')));
  key('KeyQ');key('KeyG');
  assert.equal(app.mode,'guide');
  click('mode:novice');key('Escape');
  assert.equal(app.mode,'quest');
  key('KeyG');click('chapter:2');
  assert.ok(app.hits.some(h=>h.id==='guide:track:R060'));
  assert.ok(!app.hits.some(h=>h.id==='guide:recipe:R060'));
  click('track:R060');click('tracked');
  assert.equal(play.world.guide.tracked,'R060');
  click('chapter:0');click('page:bench');click('recipe:R001');
  assert.equal(app.mode,'pack');
  assert.equal(app.recipeId,'R001');
  assert.equal(app.chestCraft,true);
});

test('#621 · all illustrated lessons have reachable controls, including manual replay',()=>{
  const g=start();
  const b=new Screen();
  const app={mode:'play',hits:[]};
  guideAction(g,app,'guide:open');
  for (const [,pages] of chapters) for (const id of pages) {
    assert.ok(guideAction(g,app,'guide:page:'+id));
    hud(b,g,0,app);
    assert.ok(app.hits.some(h=>h.id==='guide:again'));
    for (const hit of app.hits) {
      assert.ok(hit.x>=0 && hit.y>=0 && hit.x+hit.w<=b.w && hit.y+hit.h<=b.h,hit.id);
      const cx=hit.x+hit.w/2,cy=hit.y+hit.h/2;
      assert.equal(app.hits.filter(h=>cx>=h.x && cx<h.x+h.w && cy>=h.y && cy<h.y+h.h).length,1,hit.id);
    }
  }
  guideAction(g,app,'guide:again');
  assert.equal(app.mode,'play');
  assert.equal(guideCard(g).id,'home');
});

test('#621 · targets include the nearest ripe hybrid, parents, stations and chests',()=>{
  const g=start(42), app={mode:'play'};
  for(const [i,id] of ['dawnBloom','moonBell','sunBloom','starBloom'].entries()){
    const ripe={kind:id,age:20,x:1768,y:160};
    g.plots=[{...ripe,x:344,age:1},ripe];
    guideAction(g,app,'guide:open');
    guideAction(g,app,'guide:page:'+id);
    guideAction(g,app,'guide:locate');
    assert.equal(g.guide.marker.target,ripe);
    g.guide.marker=null;
    guideAction(g,app,'guide:open');
    guideAction(g,app,'guide:track:R'+(244+i));
    guideAction(g,app,'guide:tracked');
    guideAction(g,app,'guide:locate');
    assert.equal(g.guide.marker?.target,ripe);
  }
  g.plots=[{kind:'crop',x:440,y:208},{kind:'sunBloom',x:488,y:208}];
  assert.equal(guideTarget(g,'starBloom'),g.plots[1]);
  g.chests=[{x:680,y:208,slots:[]}];
  g.stations=[{item:'alchemy',x:408,y:208}];
  assert.equal(guideTarget(g,'chest'),g.chests[0]);
  assert.equal(guideTarget(g,'alchemy'),g.stations[0]);
});

test('#621 · all eight personal goals stay selected through reload and can be cleared',()=>{
  const g=start(1);
  lightBeacon(g);
  tick(g,STEP,{cast:{x:g.h.x+32,y:g.h.y-16}});
  for(const id of chapters.at(-1)[1]) {
    const app={mode:'guide'};
    assert.ok(guideAction(g,app,'guide:path:'+id));
    assert.equal(guideCard(reload(g)).id,id);
    assert.equal(app.mode,'play');
    guideAction(g,app,'guide:open');
    assert.ok(guideAction(g,app,'guide:path:'+id));
    assert.equal(g.guide.path,null);
  }
});
