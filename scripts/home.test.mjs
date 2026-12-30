import { hold, takeFromPack } from './held-material.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, snapshot, STEP, useFurnishing } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';
import { editBlock, blocked } from '../game/terrain.js';
import { place } from '../game/grid.js';
import { handleAncientReward } from '../game/ancient-rewards.js';
import { SPAWN, BEACON, ground } from '../game/valley.js';
import { session } from '../game/session.js';

const reload = g => createGame(JSON.parse(JSON.stringify(snapshot(g))));
const put = (g,material,x,y=192) => editBlock(g,{x,y,material,place:true});
function home(spec) {
  const g=createGame(undefined,'fox',spec);
  Object.assign(g.h,{x:264,y:208,grounded:true});
  g.used=true;
  return g;
}
function die(g) {
  g.h.hp=0;
  g.respawn=STEP;
  tick(g,STEP);
  assert.ok(g.h.hp>0);
  assert.ok(!blocked(g,g.h.x,g.h.y));
}
for(const spec of [undefined,{seed:147,size:'small',generatorVersion:7}]) {
  const version=spec?'v7':'valley';
  test('R140 bed selection, save during defeat, blocked and removed bed in '+version,()=>{
    let g=home(spec);
    g.stations.push({item:'sawmill',x:232,y:208});
    addStock(g,'plank',5); addStock(g,'cloth',3);
    assert.ok(makeFixture(g,'bed'));
    assert.ok(put(g,'bed',272));
    assert.equal(stockCount(g,'bed'),0);
    assert.equal(g.bed,null);
    assert.ok(useFurnishing(g,g.decor[0]));
    g=reload(g);
    assert.equal(g.bed,g.decor[0]);
    g.h.hp=0;
    assert.equal(reload(g).h.x,288);
    die(g);
    assert.equal(g.h.x,288);
    assert.equal(g.h.y,208);
    g.h.x=264;
    addStock(g,'stone',1);
    assert.ok(put(g,'stone',288,176));
    die(g);
    assert.equal(g.h.x,SPAWN);
    assert.ok(editBlock(g,{x:272,y:192}));
    assert.equal(stockCount(g,'bed'),1);
    g=reload(g);
    assert.equal(g.bed,null);
    die(g);
    assert.equal(g.h.x,SPAWN);
  });

  test('two prepared teleporters support return, distance and blocked-destination checks in '+version,()=>{
    let g=home(spec);
    addStock(g,'teleporter',2);
    assert.ok(put(g,'teleporter',240));
    assert.ok(put(g,'teleporter',288));
    g=reload(g);
    const [a,b]=g.decor;
    g.h.x=400;
    assert.equal(useFurnishing(g,a,b),false);
    g.h.x=248;
    assert.equal(useFurnishing(g,a,a),false);
    assert.ok(useFurnishing(g,a,b));
    assert.equal(g.h.x,296);
    assert.ok(useFurnishing(g,b,a));
    assert.equal(g.h.x,248);
    assert.ok(place(g.grid,288,176,'stone','front',g.map.baseAt).ok);
    assert.equal(useFurnishing(g,a,b),false);
    assert.equal(g.h.x,248);
  });
}

test('a plank teaches table, shelf and bed while the workshop charges every ingredient',()=>{
  const g=home();
  g.stations.push({item:'sawmill',x:232,y:208});
  addStock(g,'plank',6);addStock(g,'nail',4);
  for (const item of ['table','shelf']) assert.ok(makeFixture(g,item));
  assert.equal(stockCount(g,'plank'),0);
  assert.equal(stockCount(g,'nail'),0);
  assert.ok(put(g,'table',272));
  assert.ok(place(g.grid,288,160,'wall','back',g.map.baseAt).ok);
  assert.ok(put(g,'shelf',288,160));
  assert.deepEqual(reload(g).decor,g.decor);
});

function playHome(g) {
  const files=new Map([['foxlight.valley.v1',JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=0;
  const frames=(n=1)=>{for(let i=0;i<n;i++) play.frame(now+=60,512,288);};
  frames();
  const read=()=>{play.save();return createGame(JSON.parse(files.get('foxlight.valley.v1')));};
  const click=(x,y,right=false)=>{play.pointerDown(0,x,y,right,false);play.release(0);frames();};
  const key=(k,letters='')=>{play.keyDown(k,letters);play.release(k);frames();};
  const button=id=>{
    for(let y=0;y<288;y+=4) for(let x=0;x<512;x+=4) if(play.point(x,y)?.id===id) return click(x,y);
    assert.fail('missing '+id);
  };
  const right=x=>{const loaded=read();click(x+8-Math.round(loaded.cam),200-Math.round(loaded.camY),true);};
  return {play,frames,read,click,key,button,right};
}

test('backpack installs prepared sign and edits text via native-style key events',()=>{
  const g=home();
  addStock(g,'sign',1);
  const p=playHome(g);
  takeFromPack({...p,load:p.read},'sign');
  p.right(288);p.frames(12);
  assert.equal(p.read().decor[0]?.item,'sign');
  p.right(288);
  assert.equal(p.play.status().mode,'decor');
  assert.equal(p.play.needsTimedFrame(),false);
  for(const ch of 'Дом 1!') p.key('Text',ch);
  assert.equal(p.play.commandEnabled('Backspace'),true);
  p.key('Enter');
  assert.equal(p.play.commandEnabled('Backspace'),false);
  assert.equal(p.read().decor[0].text,'Дом 1!');
  p.right(288);
  p.key('Backspace');p.key('Escape');
  assert.equal(p.read().decor[0].text,'Дом 1!');
});

test('secondary click assigns a bed and selects destinations through the game UI',()=>{
  const g=home();
  addStock(g,'bed',1);assert.ok(put(g,'bed',272));
  const p=playHome(g);
  p.right(288);p.button('decor-bed');
  assert.equal(p.read().bed.x,272);
  const travel=home();
  addStock(travel,'teleporter',2);
  assert.ok(put(travel,'teleporter',240)); assert.ok(put(travel,'teleporter',288));
  const t=playHome(travel);
  t.right(240);t.button('travel:1');
  assert.equal(t.read().h.x,296);
  t.right(288);t.button('travel:0');
  assert.equal(t.read().h.x,248);
});

test('the displayed sword cannot attack or charge until it is taken back',()=>{
  const g=home();
  addStock(g,'rack',1);
  assert.ok(put(g,'rack',288));
  const p=playHome(g);
  p.right(288);
  p.button('display:'+g.pack.cells.findIndex(c=>c?.item==='sword'));
  const loaded=p.read();
  assert.equal(loaded.decor[0].display.item,'sword');
  assert.notEqual(loaded.h.tool,0);
  for(let i=0;i<100;i++) {
    tick(loaded,STEP,{slash:true,charge:true});
    assert.equal(loaded.h.action,null);
    assert.equal(loaded.h.charge,0);
  }
  p.right(288);p.button('decor-take');
  const returned=p.read();
  tick(returned,STEP,{slash:true});
  assert.equal(returned.h.action.tool,0);
});

test('paint controls stay clear of the quick belt',async()=>{
  const {hud}=await import('../game/ui.js');
  const {surface}=await import('../game/art.js');
  const {furnishings}=await import('../game/decor.js');
  const g=home();
  for(const item of [...furnishings,'paint']) addStock(g,item,1);
  hold(g,'paint');
  const app={mode:'play'};
  hud(surface(512,288),g,0,app);
  const hits=app.hits.filter(h=>h.id.startsWith('decor:'));
  assert.equal(hits.length,6);
  for(const a of hits) for(const b of app.hits) {
    if (a===b) continue;
    assert.ok(a.x>=b.x+b.w || a.y>=b.y+b.h || b.x>=a.x+a.w || b.y>=a.y+a.h,a.id+' vs '+b.id);
  }
});

test('mannequin pages keep all three beacon finds separate from Back and preserve the chosen instance',()=>{
  const g=home();
  Object.assign(g,{lit:true,knowsSpark:true});
  Object.assign(g.h,{x:BEACON,y:ground(BEACON)});
  for(const id of ['combat','athletics','magic']) g.professions[id].xp=90;
  for(const item of ['yesterdayLight','dawnThread','hollowStar']) {
    const app={beaconTab:'rewards'};
    handleAncientReward(g,app,'reward:select:'+item);
    assert.ok(handleAncientReward(g,app,'reward:take'));
  }
  Object.assign(g.h,{x:264,y:208});
  addStock(g,'mannequin',1);
  assert.ok(put(g,'mannequin',288));
  const p=playHome(g);
  const choice=g.pack.cells.findIndex(c=>c?.item==='hollowStar');
  const original=g.pack.cells[choice];
  p.right(288);
  assert.equal(p.play.point(256,199)?.id,'decor-cancel');
  p.button('decor-next');
  p.button('decor-prev');
  p.button('decor-next');
  p.button('decor-cancel');
  p.right(288);
  p.button('decor-next');
  p.button('display:'+choice);
  const loaded=p.read();
  assert.deepEqual(loaded.decor[0].display,original);
  assert.equal(loaded.pack.cells[choice],null);
  p.right(288);
  p.button('decor-take');
  const returned=p.read();
  assert.deepEqual(returned.pack.cells.filter(c=>c?.instanceId===original.instanceId),[original]);
  assert.equal(returned.decor[0].display,undefined);
});
