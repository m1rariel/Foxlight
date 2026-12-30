import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick, promptFor } from '../game/world.js';
import { session } from '../game/session.js';
import { viewport } from '../game/viewport.js';
import { putDisplay } from '../game/display.js';
import { series } from '../game/series.js';
import { addStock, bindQuick, stockCount } from '../game/inventory.js';
import { editPack, selectSlot } from '../game/pack-controls.js';
import { editBlock, blockTarget } from '../game/terrain.js';
import { miningTargets } from '../game/mining-hold.js';
import { miningRate } from '../game/professions.js';

const fresh=()=>createGame(undefined,'fox',{seed:147,size:'small',generatorVersion:7});
const load=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function equip(g,item) {
  assert.equal(addStock(g,item,1),1);
  const app={mode:'pack'};
  editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
  assert.ok(editPack(g,app,'wear:mainHand'));
  assert.equal(g.h.seriesTool?.item,item);
}
function table(g) {
  Object.assign(g.h,{x:-104,y:96});
  assert.equal(addStock(g,'table',1),1);
  const block={x:-80,y:80};
  assert.ok(editBlock(g,{...block,place:true,material:'table'}));
  return block;
}
function finish(g) {
  for(let i=0;i<150 && (g.h.action || g.stop>0);i++) tick(g,STEP);
  assert.equal(g.h.action,null);
}
for(let n=59;n<=78;n++) {
  const item='gearR0'+n, kind=['pickaxe','axe','hammer','shovel'][(n-59)%4];
  const fraction=[1,.95,.90,.85,.80][Math.floor((n-59)/4)];
  test(item+' '+kind+' after equipping and loading',()=>{
    let g=fresh();
    equip(g,item);
    g=load(g);
    assert.equal(g.h.seriesTool,series[item]);
    assert.equal(g.h.seriesTool.kind,kind);
    const input={press:true,attack:true};
    let node,resource;
    if(kind==='hammer') {
      input.block=table(g);
      resource='table';
    } else {
      node=kind==='shovel' ? g.workshopSites.find(s=>s.item==='sand') :
        g.nodes.find(s=>s.kind===(kind==='axe'?'tree':'ore'));
      Object.assign(g.h,{x:node.x,y:node.y,grounded:true});
      assert.equal(promptFor(g,g.h.tool)?.entity,node);
      resource=kind==='axe'?'wood':kind==='shovel'?'sand':'stone';
    }
    const before=stockCount(g,resource);
    const hits=node?.hp??1;
    for(let i=0;i<hits;i++) {
      tick(g,STEP,input);
      assert.ok(Math.abs(g.h.action.t-STEP/fraction)<1e-10);
      finish(g);
    }
    assert.equal(stockCount(g,resource),before+1);
    if(kind==='hammer') assert.equal(g.decor.length,0);
    if(kind==='shovel') assert.ok(node.cooldown>0);
    assert.equal(stockCount(load(g),resource),before+1);
  });
}

for (const item of ['gearR077','gearR078']) test(item+' cannot dig terrain, hold-mine or strike ore',()=>{
  const g=fresh();
  equip(g,item);
  const node=g.nodes.find(n=>n.kind==='ore');
  Object.assign(g.h,{x:node.x,y:node.y});
  const block={x:node.x,y:node.y};
  assert.ok(blockTarget(g,block)?.ok);
  assert.deepEqual(miningTargets(g,block),[]);
  assert.notEqual(promptFor(g,1)?.entity,node);
  tick(g,STEP,{block});
  assert.equal(g.h.action,null);
  assert.ok(selectSlot(g,{},1));
  assert.equal(promptFor(g,1)?.entity,node);
  tick(g,STEP,{block});
  assert.equal(g.h.action.t,STEP);
  finish(g);
  assert.notEqual(blockTarget(g,block)?.ok,true);
});

test('Hammer rechecks furniture identity and selection before contact',()=>{
  for(const change of ['replace','switch','leave']) {
    const g=fresh();
    equip(g,'gearR077');
    const block=table(g);
    tick(g,STEP,{block});
    assert.ok(g.h.action);
    if(change==='replace') {
      assert.ok(editBlock(g,block));
      assert.ok(editBlock(g,{...block,place:true,material:'table'}));
    } else if(change==='switch') assert.ok(selectSlot(g,{},1));
    else g.h.x+=128;
    finish(g);
    assert.equal(stockCount(g,'table'),0);
    assert.equal(g.decor.length,1);
  }
});

test('Pickaxe speeds up all blocks and stacks with profession only for veins',()=>{
  for(const material of ['copperOre','stone','dirt']) {
    const g=fresh();
    equip(g,'gearR075');
    g.professions.mining.xp=10000;
    assert.ok(miningRate(g.professions)>1);
    const block={x:272,y:192}, base=g.map.baseAt;
    g.map={...g.map,baseAt:(x,y,layer)=>x===272 && y===192 && layer==='front'?material:base(x,y,layer)};
    const before=stockCount(g,material);
    assert.ok(blockTarget(g,block)?.ok);
    tick(g,STEP,{block});
    const rate=material==='copperOre'?2*miningRate(g.professions):2;
    assert.ok(Math.abs(g.h.action.t-STEP*rate)<1e-10);
    let frames=1;
    while(g.h.action && frames<100) {tick(g,STEP);frames++;}
    assert.ok(Math.abs(frames*STEP-.81/rate)<=STEP+1e-9);
    assert.equal(stockCount(g,material),before+1);
  }
});

test('Occupied rack remains protected and cannot be collected by a hammer',()=>{
  const g=fresh();
  equip(g,'gearR077');
  Object.assign(g.h,{x:-104,y:96});
  const block={x:-80,y:80};
  assert.equal(addStock(g,'rack',1),1);
  assert.ok(editBlock(g,{...block,place:true,material:'rack'}));
  assert.ok(putDisplay(g,g.decor[0],g.pack.cells.findIndex(c=>c?.item==='sword')));
  tick(g,STEP,{block});
  assert.equal(g.h.action,null);
  assert.equal(load(g).decor[0].display.item,'sword');
  assert.equal(stockCount(g,'rack'),0);
});

for(const item of ['gearR077','gearR078']) test(item+' held pointer after loading only collects its intended target',()=>{
  const g=fresh();
  equip(g,item);
  const hammer=item==='gearR077';
  const site=hammer?{x:288,y:192}:g.workshopSites.find(s=>s.item==='sand');
  if(hammer) {
    assert.equal(addStock(g,'table',1),1);
    assert.ok(editBlock(g,{...site,place:true,material:'table'}));
  } else Object.assign(g.h,{x:site.x,y:site.y});
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const sounds=[];
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(id){sounds.push(id)}},fullscreen(){}});
  const before=load(g),cam=viewport(before,512,288);
  play.frame(1,512,288);
  play.pointerDown(1,site.x+4-cam.x,site.y+4-cam.y,false,false);
  for(let i=1;i<=16;i++) play.frame(1+80*i,512,288);
  play.keyDown('Digit1');
  play.release('Digit1');
  for(let i=17;i<=25;i++) play.frame(1+80*i,512,288);
  assert.ok(!sounds.includes('swing'));
  play.release(1);
  play.save();
  const after=createGame(JSON.parse(files.get(key)));
  assert.equal(stockCount(after,hammer?'table':'sand'),1);
  assert.deepEqual(after.grid.chunks,before.grid.chunks);
  assert.equal(after.decor.length,0);
});

test('#575 · held left click cuts maple beside the summoning sign without starting a fight',()=>{
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9});
  const tree=g.nodes.find(n=>n.style==='maple');
  Object.assign(g.h,{x:tree.x,y:tree.y,grounded:true});
  equip(g,'gearR064');
  assert.ok(bindQuick(g,8,{slot:g.pack.cells.findIndex(c=>c?.item==='gearR064')}));
  g.used=true;
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},
    sound:{enable(){},play(){}},fullscreen(){}});
  assert.equal(promptFor(g)?.type,'miniSign');
  const cam=viewport(g,512,288);
  let t=1;
  play.frame(t,512,288);
  function chop(){
    play.pointerDown(0,tree.x-cam.x,tree.y-24-cam.y,false,false);
    for(let i=0;i<32;i++)play.frame(t+=60,512,288);
    play.release(0);
    play.save();
    return createGame(JSON.parse(files.get(key)));
  }
  play.keyDown('Digit3');play.release('Digit3');play.frame(t+=50,512,288);
  const refused=chop();
  assert.equal(refused.nodes.find(n=>n.style==='maple').hp,3);
  assert.equal(stockCount(refused,'wood'),0);
  assert.ok(!refused.miniBoss);
  // Return to the equipped axe via a separate shortcut.
  play.keyDown('Digit9');play.release('Digit9');play.frame(t+=50,512,288);
  const next=chop();
  assert.equal(next.h.seriesTool?.item,'gearR064');
  assert.equal(stockCount(next,'wood'),1);
  assert.equal(next.pack.cells.find(c=>c?.item==='wood').species,'maple');
  assert.ok(!next.miniBoss);
});
