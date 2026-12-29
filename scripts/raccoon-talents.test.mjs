import { nextFang } from '../game/fang.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { GENERATOR_VERSION } from '../game/generator.js';
import { choose } from '../game/talents.js';
import { award, level } from '../game/progression.js';
import { names } from '../game/biomes.js';
import { bossNames } from '../game/gates.js';
import { CELL } from '../game/grid.js';
import { useScribe } from '../game/scribe-ruins.js';
import { drawRaccoon, rememberSlime } from '../game/raccoon-talents.js';
import { addStock, stockCount } from '../game/inventory.js';
import { placeChest } from '../game/chest-placement.js';
import { personalChest } from '../game/chests.js';
import { editPack } from '../game/pack-controls.js';
import { session } from '../game/session.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function hero(rank,side,seed) {
  const g=createGame(undefined,'raccoon',seed==null ? undefined : {seed,size:'small',generatorVersion:GENERATOR_VERSION});
  award(g,'beacon');
  for (const id of Object.keys(names)) {
    award(g,'biome',id);
    award(g,'mini',id);
  }
  for (const id of Object.keys(bossNames)) award(g,'boss',id);
  for (let i=126;i<=137;i++) award(g,'room',i);
  assert.equal(level(g),30);
  assert.ok(choose(g,rank,side));
  assert.equal(choose(g,rank,side==='a'?'b':'a'),false);
  return reload(g);
}
function marks(g) {
  const arrows=[],labels=[];
  drawRaccoon({w:512,p(){},poly:(...p)=>arrows.push(p),r:(...p)=>labels.push(p)},g,g.h.x-256);
  return {arrows,labels};
}
function wait(g,seconds) {
  for (let i=0;i<Math.round(seconds/STEP);i++) tick(g,STEP);
}
function bind(g,n=1) {
  addStock(g,'chest',n);
  const app={chestOpen:true};
  for(let i=0;i<n;i++) {
    g.h.face=i?-1:1;
    assert.ok(placeChest(g));
    app.chestId=g.chests.at(-1).id;
    assert.ok(editPack(g,app,'assignChest',false));
  }
  return {...app,remoteChest:true,chestOpen:true};
}

function launch(g) {
  const key='foxlight.valley.v1';
  const data=new Map([[key,JSON.stringify({...snapshot(g),x:800})],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},sound:{enable(){},play(){}}});
  play.frame(1,512,288);
  return {play,read:()=>createGame(JSON.parse(data.get(key)))};
}
function remoteClick(g,id) {
  const {play,read}=launch(g);
  play.keyDown('KeyR'); play.release('KeyR'); play.frame(41,512,288);
  let hit;
  for (let y=3;y<288 && !hit;y+=6) for (let x=3;x<512;x+=6)
    if (play.point(x,y)?.id===id) { hit=[x,y]; break; }
  assert.ok(hit);
  play.pointerDown(0,...hit,false,false,{});
  play.release(0); play.frame(81,512,288);
  return read();
}

test('10a points at the third slab through 12 cells and stops on collection',()=>{
  const g=hero(10,'a',42), tile=g.scribe.tiles[2];
  Object.assign(g.h,tile);
  g.h.x-=12*CELL+1;
  assert.equal(marks(g).arrows.length,0);
  g.h.x++;
  const {arrows,labels}=marks(g);
  assert.ok(arrows[0][1]>256);
  assert.equal(labels.length,0);
  Object.assign(g.h,tile);
  useScribe(g,'tile');
  assert.equal(stockCount(g,'lens'),1);
  assert.equal(marks(reload(g)).arrows.length,0);
});

test('10b shows the actual desk yield including only the seeded clasp',()=>{
  for(const seed of [0,1]) {
    const g=hero(10,'b',seed);
    Object.assign(g.h,g.scribe.desk);
    assert.equal(marks(g).arrows.length,0);
    assert.equal(marks(g).labels.length,1+seed);
    useScribe(g,'read');
    useScribe(g,'dismantle');
    assert.deepEqual(['plank','nail','silver'].map(id=>stockCount(g,id)),[2,1,seed]);
    assert.equal(marks(reload(g)).labels.length,0);
  }
});

test('20a remote matching respects species, stack limit, cursor, quick slots and favorites',()=>{
  const g=hero(20,'a'), app=bind(g), c=personalChest(g);
  g.h.x=800;
  addStock(g,'wood',9,'maple');
  addStock(g,'stone',7);
  g.pack.cells.find(s=>s?.item==='stone').favorite=true;
  c.slots.splice(0,5,{item:'wood',species:'maple',count:997},{item:'wood',species:'valley',count:1},
    {item:'apple',count:1},{item:'stone',count:1},{item:'wood',species:'maple',count:1,favorite:true});
  const click=()=>editPack(g,app,'matchChest',false);
  app.packSelection={slot:0};
  assert.equal(click(),false);
  app.packSelection=null;
  const saved=remoteClick(g,'matchChest');
  assert.equal(stockCount(saved,'wood'),7);
  assert.equal(personalChest(saved).slots[0].count,999);
  assert.ok(click());
  assert.equal(click(),false);
  assert.deepEqual(c.slots.filter(Boolean).map(s=>s.count),[999,1,1,1,1]);
  assert.equal(stockCount(reload(g),'wood'),7);
});

test('20b assigns two real chests, selects via R and remembers the destination',()=>{
  const g=hero(20,'b');
  bind(g,2);
  const next=remoteClick(g,'personal:1');
  assert.equal(next.chests.filter(c=>c.personal).length,2);
  assert.equal(personalChest(next).id,1);
  assert.equal(editPack(next,{remoteChest:true,chestOpen:true,chestId:1},'matchChest',false),false);
});

function win() {
  const g=hero(30,'a');
  rememberSlime(g,{id:'wasp',hp:0});
  tick(g,STEP,{ultimate:true});
  assert.equal(g.ultimateCooldown,0);
  g.h.x=317;
  Object.assign(g.slimes[2],{phase:.05,x:354,hp:1});
  for(let i=0;i<40 && !g.slimeMemory;i++) tick(g,STEP,{attack:true,press:i===0});
  assert.equal(g.slimeMemory,20);
  return reload(g);
}

test('30a one copied slime jump survives reload and rises at most three blocks',()=>{
  const g=win(), y=g.h.y;
  tick(g,STEP,{ultimate:true});
  assert.equal(g.ultimateCooldown,30);
  assert.equal(g.slimeMemory,0);
  let peak=0;
  for(let i=0;i<60;i++) { tick(g,STEP); peak=Math.max(peak,y-g.h.y); }
  assert.ok(peak>3*CELL-2 && peak<=3*CELL,String(peak));
  assert.ok(!reload(g).slimeMemory);
});

test('30a expires at 20 seconds without spending cooldown',()=>{
  const g=win();
  g.slimes=[];
  wait(g,20-STEP);
  assert.ok(g.slimeMemory>0);
  tick(g,STEP,{ultimate:true});
  assert.equal(g.slimeMemory,0);
  assert.equal(g.ultimateCooldown,0);
});

test('30b delivers at two-second intervals to the selected chest, including across reload',()=>{
  let g=hero(30,'b');
  assert.ok(choose(g,20,'b'));
  bind(g,2);
  for(const item of ['wood','stone','dirt','iron','plank','nail','ore']) addStock(g,item,2);
  g.pack.cells.find(s=>s?.item==='wood').favorite=true;
  tick(g,STEP,{ultimate:true});
  assert.equal(g.ultimateCooldown,30);
  wait(g,2-STEP);
  assert.ok(!personalChest(g).slots.some(Boolean));
  tick(g,STEP);
  assert.equal(personalChest(g).slots[0].item,'stone');
  g=reload(g);
  assert.equal(g.courier.id,2);
  assert.ok(editPack(g,{remoteChest:true,chestOpen:true,chestId:2},'personal:1',false));
  wait(g,8);
  assert.ok(!g.courier);
  assert.ok(!g.chests[0].slots.some(Boolean));
  assert.deepEqual(g.chests[1].slots.filter(Boolean).map(s=>s.item),['stone','dirt','iron','plank','nail']);
  assert.deepEqual(['apple','wood','ore'].map(item=>stockCount(g,item)),[2,2,2]);
});

test('30b no launch without room, no overflow or fallback after removal',()=>{
  const g=hero(30,'b');
  addStock(g,'stone',8);
  const enter=()=>tick(g,STEP,{ultimate:true});
  enter();
  assert.equal(g.ultimateCooldown,0);
  bind(g);
  const c=personalChest(g);
  c.slots=c.slots.map(()=>({item:'stone',count:999}));
  c.slots[0]={item:'stone',count:1,favorite:true};
  enter();
  assert.equal(g.ultimateCooldown,0);
  c.slots[1].count=998;
  enter();
  wait(g,2);
  assert.equal(stockCount(g,'stone'),7);
  assert.equal(c.slots[0].count,1);
  g.chests=[];
  wait(g,2);
  assert.ok(!g.courier);
  assert.equal(stockCount(g,'stone'),7);
});

test('30b Enter starts one job and rechecks reservations after launch',()=>{
  const g=hero(30,'b');
  bind(g);
  for (const item of ['stone','wood','dirt']) addStock(g,item,3);
  const {play,read}=launch(g);
  play.keyDown('Enter'); play.release('Enter'); play.frame(41,512,288);
  const next=read();
  assert.ok(next.ultimateCooldown>29 && next.courier.left>9);
  const cells=next.pack.cells;
  cells.find(c=>c?.item==='stone').favorite=true;
  next.pack.quick[5]={slot:cells.findIndex(c=>c?.item==='wood')};
  wait(next,2);
  assert.equal(personalChest(next).slots[0].item,'dirt');
  assert.equal(stockCount(next,'stone'),3);
  assert.equal(stockCount(next,'wood'),3);
  assert.ok(next.courier.left<=8);
});

test('30b leaves the worn Fang in hand and delivers the spare instance',()=>{
  const g=hero(30,'b');
  bind(g);
  const blade=Array.from({length:7},()=>nextFang(g)).find(c=>c.rarity===6);
  const slot=g.pack.cells.indexOf(null);
  g.pack.cells[slot]=blade;
  const app={packFilter:'equipment'};
  editPack(g,app,'cell:'+slot);
  assert.ok(editPack(g,app,'wear:mainHand'));
  assert.equal(g.equippedFangId,blade.instanceId);
  const spare=nextFang(g);
  g.pack.cells[g.pack.cells.indexOf(null)]=spare;
  tick(g,STEP,{ultimate:true});
  wait(g,2);
  const loaded=reload(g);
  assert.equal(loaded.equippedFangId,blade.instanceId);
  assert.equal(loaded.h.fang.instanceId,blade.instanceId);
  assert.equal(personalChest(loaded).slots[0].instanceId,spare.instanceId);
});
