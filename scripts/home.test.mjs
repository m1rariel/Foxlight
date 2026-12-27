import { miningTargets } from '../game/mining-hold.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, snapshot, STEP, useFurnishing } from '../game/world.js';
import { addStock, stockCount } from '../game/inventory.js';
import { makeFixture } from '../game/craft.js';
import { editBlock, blocked } from '../game/terrain.js';
import { place } from '../game/grid.js';
import { SPAWN } from '../game/valley.js';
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
    g.water ??= {cells:new Map()};
    for (const top of [176,192]) {
      g.water.cells.set('288,'+top,[288,top,'lava']);
      assert.equal(useFurnishing(g,a,b),false);
      assert.equal(g.h.x,248);
      g.water.cells.delete('288,'+top);
    }
    g.drop=.2;
    assert.ok(useFurnishing(g,a,b));
    assert.equal(g.h.x,296);
    assert.equal(g.drop,0);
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

test('pickaxe menu installs prepared sign and edits text via native-style key events',()=>{
  const g=home();
  addStock(g,'sign',1);
  const p=playHome(g);
  p.key('Digit2');
  p.button('decor-list');
  p.button('decor:sign');
  p.right(288);p.frames(12);
  assert.equal(p.read().decor[0]?.item,'sign');
  p.right(288);
  assert.equal(p.play.status().mode,'decor');
  for(const ch of 'Дом 1!') p.key('Text',ch);
  p.key('Enter');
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

test('the largest furniture menu and palette stay clear of the quick belt',async()=>{
  const {hud}=await import('../game/ui.js');
  const {surface}=await import('../game/art.js');
  const {furnishings}=await import('../game/decor.js');
  const g=home();
  for(const item of [...furnishings,'paint']) addStock(g,item,1);
  g.h.tool=1;
  const app={mode:'play',decorList:true};
  hud(surface(512,288),g,0,app);
  const hits=app.hits.filter(h=>h.id.startsWith('decor:'));
  assert.equal(hits.length,furnishings.length+6);
  for(const a of hits) for(const b of app.hits) {
    if (a===b) continue;
    assert.ok(a.x>=b.x+b.w || a.y>=b.y+b.h || b.x>=a.x+a.w || b.y>=a.y+a.h,a.id+' vs '+b.id);
  }
});

test('Held mining preserves the bed, the adjacent teleporter and their supports',()=>{
  const g=home();
  addStock(g,'bed',1);
  addStock(g,'teleporter',1);
  assert.ok(put(g,'bed',272));
  assert.ok(put(g,'teleporter',240));
  assert.ok(useFurnishing(g,g.decor[0]));
  g.h.tool=1;
  addStock(g,'stone',1);
  assert.ok(put(g,'stone',288,176));
  const targets=miningTargets(g,{x:304,y:208});
  assert.deepEqual(targets,[{x:288,y:176}]);
  assert.ok(!targets.some(({x,y})=>[272,288].includes(x) && (y===192 || y===208)));
  assert.equal(editBlock(g,{x:272,y:192,automatic:true}),null);
  for (const x of [240,272,288]) assert.equal(editBlock(g,{x,y:208}),null);

  const p=playHome(g);
  p.key('Digit2');
  const camera=p.read();
  p.play.pointerDown(0,304-Math.round(camera.cam),208-Math.round(camera.camY),false,false);
  p.frames(35);
  p.play.release(0);
  const loaded=p.read();
  assert.deepEqual(loaded.decor,g.decor);
  assert.equal(loaded.bed,loaded.decor[0]);
  assert.equal(stockCount(loaded,'stone'),1);
  p.click(280-Math.round(loaded.cam),200-Math.round(loaded.camY));
  p.frames(12);
  const removed=p.read();
  assert.equal(removed.bed,null);
  assert.deepEqual(removed.decor,[g.decor[1]]);
  assert.equal(stockCount(removed,'bed'),1);
});


test('teleporting onto a platform clears the previous drop through input',()=>{
  const g=home();
  addStock(g,'teleporter',2);
  addStock(g,'platform',1);
  assert.ok(put(g,'platform',288,176));
  assert.ok(put(g,'teleporter',240));
  assert.ok(put(g,'teleporter',288,160));
  g.h.x=248;
  g.drop=.22;
  assert.ok(useFurnishing(g,g.decor[0],g.decor[1]));
  assert.equal(g.drop,0);
  tick(g,STEP);
  assert.equal(g.h.y,176);
  assert.equal(g.h.grounded,true);
});


test('respawning over a platform clears drop through after defeat',()=>{
  const g=home();
  g.h.x=272;
  addStock(g,'bed',1);
  addStock(g,'platform',2);
  for(const x of [288,304]) assert.ok(put(g,'platform',x,176));
  assert.ok(put(g,'bed',288,160));
  assert.ok(useFurnishing(g,g.decor[0]));
  g.drop=.22;
  die(g);
  assert.equal(g.h.x,304);
  assert.equal(g.h.y,176);
  assert.equal(g.drop,0);
  tick(g,STEP);
  assert.equal(g.h.y,176);
  assert.equal(g.h.grounded,true);
});
