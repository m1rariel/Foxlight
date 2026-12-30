import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP, useFurnishing } from '../game/world.js';
import { session } from '../game/session.js';
import { addStock, stockCount } from '../game/inventory.js';
import { editPack } from '../game/pack-controls.js';
import { editBlock } from '../game/terrain.js';
import { presets } from '../game/difficulty.js';
import { healthLimit } from '../game/vitals.js';
import { beginGrab } from '../game/mob-grab.js';
import { shoot } from '../game/jungle-shots.js';
import { createMiniBoss } from '../game/mini-boss.js';

const valleyKey='foxlight.valley.v1',worldKey='foxlight.world.v2';
const spec={seed:42,size:'small',generatorVersion:9};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const advance=(g,n,input)=>{for (let i=0;i<n;i++)tick(g,STEP,input);};
const poison=g=>Object.assign(g.h,{hp:1,conditions:{poison:{remaining:2,next:STEP}}});
function stocked(spec,mode,species='wolf',rules=presets[mode]) {
  const g=createGame(undefined,species,spec,rules);
  g.used=true;
  g.slimes=[];
  g.coins=100;
  addStock(g,'wood',3,'valley');
  addStock(g,'wood',3,'jungle');
  addStock(g,'ore',3);
  addStock(g,'soup',8);
  addStock(g,'arrow',8);
  addStock(g,'heartRing',1);
  g.gear.ring1='heartRing';
  g.pack.cells.find(cell=>cell?.item==='wood').favorite=true;
  g.chests.push({id:1,x:144,y:208,slots:[{item:'wood',count:9}]});
  Object.assign(g.h,{x:264,y:208,grounded:true});
  for (const [x,item] of [[272,'bed'],[240,'rack']]) {
    addStock(g,item,1);
    assert.ok(editBlock(g,{x,y:192,material:item,place:true}),item);
  }
  assert.ok(useFurnishing(g,g.decor[0]));
  g.decor[1].display={item:'sword',count:1,instanceId:'stored:sword'};
  return reload(g);
}

for(const [mode,coins,wood] of [[0,100,6],[1,75,6],[2,50,5],[3,0,0]]) {
  test('preset '+mode+' charges once, persists items and returns to the active bed or stays fallen',()=>{
    const g=stocked(undefined,mode);
    poison(g);
    tick(g,STEP);
    for (const saved of [g,reload(g),reload(reload(g))]) {
      assert.equal(saved.coins,coins);
      assert.equal(stockCount(saved,'wood'),wood);
      assert.equal(stockCount(saved,'ore'),mode===3?0:3);
      assert.equal(stockCount(saved,'soup'),mode===3?0:8);
      assert.equal(stockCount(saved,'arrow'),mode===3?0:8);
      assert.equal(saved.gear.ring1,mode===3?undefined:'heartRing');
      assert.equal(saved.chests[0].slots[0]?.count,mode===3?undefined:9);
      assert.equal(saved.decor[1].display?.item,mode===3?undefined:'sword');
      if (mode===2) {
        const favorite=saved.pack.cells.find(cell=>cell?.favorite);
        assert.equal(favorite.count,2);
        assert.equal(favorite.species,'valley');
      }
      if (mode===3) {
        assert.ok(saved.used && saved.fallen);
        assert.equal(saved.h.hp,0);
        assert.ok(saved.pack.cells.every(cell=>cell===null));
        assert.ok(saved.pack.quick.every(cell=>cell===null));
      }
    }
    const saved=reload(g);
    assert.equal(saved.h.x,288);
    assert.equal(saved.h.hp,mode===3?0:healthLimit(saved.h));
    advance(g,160);
    assert.equal(g.h.x,mode===3?264:288);
    assert.equal(g.h.hp,mode===3?0:healthLimit(g.h));
    assert.equal(g.coins,coins);
  });

  for(const species of ['fox','cat']) test(species+' rescue precedes losses in preset '+mode,()=>{
    let g=stocked(undefined,mode,species);
    const x=g.h.x;
    if(species==='fox') g.wisps=5;
    else g.lives=1;
    poison(g);
    tick(g,STEP);
    g=reload(g);
    assert.equal(g.h.x,x);
    assert.equal(g.h.hp,species==='fox'?Math.ceil(healthLimit(g.h)/2):1);
    assert.equal(g[species==='fox'?'wisps':'lives'],0);
    assert.equal(stockCount(g,'wood'),6);
    assert.equal(g.coins,100);
    assert.ok(!g.fallen);
    poison(g);
    tick(g,STEP);
    assert.equal(g.coins,coins);
    assert.equal(stockCount(g,'wood'),wood);
    assert.equal(g.fallen,mode===3);
  });
}

test('expert loses crafted ingredients and keeps usable supplies, tools, storage and keys',()=>{
  const g=stocked(spec,2);
  const materials=['lamp','paint','vial','enchantBlank'];
  const protectedItems=['apple','arrow','poisonArrow','soup','healingPotion','catCharm','torch',
    'bucket','lavaBucket','poisonBucket','rack'];
  for (const item of [...materials,...protectedItems]) {
    const missing=8-stockCount(g,item);
    if (missing) assert.equal(addStock(g,item,missing),missing,item);
  }
  g.greenPortal.claimed=true;
  poison(g);
  tick(g,STEP);
  const saved=reload(g);
  for (const item of materials) assert.equal(stockCount(saved,item),6,item);
  for (const item of protectedItems) assert.equal(stockCount(saved,item),8,item);
  assert.equal(stockCount(saved,'pickaxe'),1);
  assert.equal(saved.gear.ring1,'heartRing');
  assert.equal(saved.chests[0].slots[0].count,9);
  assert.equal(saved.greenPortal.claimed,true);
});

test('custom loss and permanent rules are independent; empty pack reloads without starter equipment',()=>{
  const g=stocked(spec,3,'fox',{...presets[3],coins:25,items:2,permanent:false});
  g.greenPortal.claimed=true;
  poison(g);
  tick(g,STEP);
  const saved=reload(g);
  assert.equal(saved.coins,75);
  assert.equal(saved.h.hp,100);
  assert.ok(saved.pack.cells.every(cell=>!cell));
  assert.equal(saved.chests[0].slots[0].count,9);
  assert.equal(saved.decor[1].display.item,'sword');
  assert.equal(saved.greenPortal.claimed,true);
  advance(saved,100,{slash:true,charge:true});
  assert.equal(saved.h.action,null);
  assert.equal(saved.h.charge,0);

  const fallen=stocked(undefined,1,'cat',{...presets[1],coins:0,permanent:true});
  fallen.lives=0;
  poison(fallen);
  tick(fallen,STEP);
  const terminal=reload(fallen);
  assert.ok(terminal.fallen);
  assert.equal(terminal.h.hp,0);
  assert.equal(terminal.coins,100);
  assert.equal(stockCount(terminal,'wood'),6);
});

function startSlot(files,setItem=(key,value)=>files.set(key,value)) {
  const play=session({storage:{probe(){},getItem:key=>files.get(key),setItem},sound:{enable(){},play(){}}});
  let now=1;
  const frames=(n=1)=>{for(let i=0;i<n;i++) play.frame(now+=50,512,288);};
  frames();
  const key=k=>{play.keyDown(k);play.release(k);frames();};
  const click=(x,y)=>{play.pointerDown(0,x,y,false,false);play.release(0);frames();};
  return {play,frames,key,click};
}

for(const config of [undefined,spec]) test('death is saved on the lethal frame and rejects resume in '+(config?'v2':'v1'),()=>{
  const storageKey=config?worldKey:valleyKey;
  const g=stocked(config,3);
  poison(g);
  const files=new Map([[storageKey,JSON.stringify(snapshot(g))]]);
  let writes=0;
  const {play,frames}=startSlot(files,(key,value)=>{writes++;files.set(key,value);});
  frames();
  assert.equal(play.status().mode,'death');
  assert.equal(writes,1);
  const saved=files.get(storageKey);
  assert.equal(JSON.parse(saved).hp,0);
  const p=startSlot(files);
  assert.equal(p.play.status().mode,'death');
  p.key('Escape');
  p.key('KeyJ');
  assert.equal(p.play.status().mode,'death');
  p.key('Enter');
  assert.equal(p.play.status().mode,'worlds');
  p.click(config?140:370,224);
  assert.equal(p.play.status().mode,'worlds');
  p.key('Escape');
  assert.equal(p.play.status().mode,'death');
  assert.equal(files.get(storageKey),saved);
});

test('terminal world keeps its slot and allows a different living save to resume',()=>{
  const g=stocked(spec,3);
  g.greenPortal.claimed=true;
  poison(g);
  tick(g,STEP);
  const dead=JSON.stringify(snapshot(g));
  const living=stocked(undefined,2);
  const files=new Map([[worldKey,dead],[valleyKey,JSON.stringify(snapshot(living))],['foxlight.active',worldKey]]);
  assert.equal(JSON.parse(dead).greenPortal.claimed,false);
  const p=startSlot(files);
  assert.equal(p.play.status().mode,'death');
  p.key('Enter');
  p.click(370,224);
  assert.equal(p.play.status().mode,'play');
  assert.equal(files.get(worldKey),dead);
  assert.equal(files.get('foxlight.active'),valleyKey);
});

test('failed death write blocks changing slots and retries the same committed loss',()=>{
  const g=stocked(undefined,3);
  poison(g);
  const files=new Map([[valleyKey,JSON.stringify(snapshot(g))]]);
  let writable=false;
  const {play,frames,key}=startSlot(files,(k,v)=>{
    if(!writable) throw new Error('write failed');
    files.set(k,v);
  });
  frames();
  assert.equal(play.status().mode,'death');
  assert.equal(play.status().persistence,false);
  key('Enter');
  assert.equal(play.status().mode,'death');
  assert.equal(JSON.parse(files.get(valleyKey)).hp,1);
  writable=true;
  frames(24);
  assert.equal(play.status().persistence,true);
  assert.equal(JSON.parse(files.get(valleyKey)).fallen,true);
  assert.equal(startSlot(files).play.status().mode,'death');
});

test('an immediate restart keeps a spent rescue or the losses and bed before respawn',()=>{
  for(const [mode,species] of [[3,'cat'],[1,'wolf']]) {
    const g=stocked(undefined,mode,species);
    poison(g);
    if(species==='cat')g.lives=1;
    const files=new Map([[valleyKey,JSON.stringify(snapshot(g))]]);
    startSlot(files).frames();
    const p=startSlot(files);
    assert.equal(p.play.status().mode,'play');
    const saved=JSON.parse(files.get(valleyKey));
    assert.equal(saved.coins,species==='cat'?100:75);
    assert.equal(saved.x,species==='cat'?264:288);
    assert.equal(saved.hp,species==='cat'?1:105);
    assert.equal(saved.lives,species==='cat'?0:undefined);
  }
});

test('every lethal hit or periodic damage path charges the same rules once',()=>{
  const sources=['contact','projectile','drain','world lava','room lava','arena','arena poison','mini boss'];
  for(const source of sources) {
    const outside=['contact','projectile','drain','world lava','mini boss'].includes(source);
    const g=createGame(undefined,'wolf',outside?undefined:spec,presets[2]);
    g.coins=100;
    g.h.hp=1;
    if (outside) {
      const m=g.slimes[2];
      Object.assign(g.h,{x:m.x,y:g.map.ground(m.x)});
      Object.assign(m,{phase:.9,grounded:true,vy:0,y:g.h.y});
      if (source==='projectile') {
        g.slimes=[];
        shoot(g,{x:g.h.x-8,y:g.h.y},'venom',g.h.x,g.h.y-14);
      } else if (source==='drain') {
        m.id='leech';
        m.hp=1;
        g.slimes=[m];
        assert.ok(beginGrab(g,m));
        g.h.grab.remaining=2+STEP/2;
      } else if (source==='world lava') {
        g.slimes=[];
        const x=Math.floor(g.h.x/16)*16,y=g.h.y-16;
        g.water={cells:new Map([[x+','+y,[x,y,'lava']]]),elapsed:0};
      } else if (source==='mini boss') {
        g.slimes=[];
        g.miniBoss=createMiniBoss(g,{biome:'valley',x:g.h.x-45,y:g.h.y});
      }
    } else if(source==='room lava') {
      const portal=g.gates.find(p=>p.room===137);
      g.expedition={portal,x:-40,y:48,vy:0,grounded:true};
    } else {
      const portal=g.gates.find(p=>p.biome==='depths');
      g.expedition={portal,x:100,y:-56,grounded:true,vy:0,
        boss:{hp:18,phase:1,target:100,time:2.6,hit:false,intro:0,inv:0,change:0}};
      if(source==='arena poison') {
        g.expedition.boss.time=0;
        poison(g);
      }
    }
    for (let i=0;i<600 && g.h.hp>0;i++) tick(g,STEP);
    assert.equal(g.h.hp,0,source);
    assert.equal(g.coins,50,source);
    assert.ok(!g.expedition && !g.h.grab,source);
    assert.equal(reload(g).coins,50,source);
  }
});

test('#353 · a previous write failure must not delay a newly spent rescue',()=>{
  for(const config of [undefined,spec])for(const mode of [0,1,2,3])for(const species of ['fox','cat']){
    const g=stocked(config,mode,species),key=config?worldKey:valleyKey;
    const reserve=species==='fox'?'wisps':'lives';
    g[reserve]=species==='fox'?5:1;
    poison(g);
    let raw=JSON.stringify(snapshot(g)),attempts=0;
    const play=session({
      storage:{probe(){},getItem:k=>k===key?raw:null,setItem(k,v){
        assert.equal(k,key);
        if(++attempts===1)throw Error('offline');
        raw=v;
      }},
      draw(){return {bytes:[]};},sound:{enable(){},play(){}}
    });
    play.frame(1,512,288);
    play.save();
    assert.equal(play.status().persistence,false);
    play.frame(51,512,288);
    assert.equal(attempts,2,[key,mode,species].join(' '));
    assert.equal(play.status().persistence,true);
    const saved=createGame(JSON.parse(raw));
    assert.ok(saved.used && !saved.fallen);
    assert.equal(saved[reserve],0);
    assert.equal(saved.coins,100);
    assert.equal(saved.h.hp,species==='fox'?Math.ceil(healthLimit(saved.h)/2):1);
  }
});

test('#353 · sustained failures retry a spent rescue on the timer, not every frame',()=>{
  const g=stocked(spec,3,'cat');
  g.lives=2;
  poison(g);
  g.h.conditions.poison.remaining=.1;
  let raw=JSON.stringify(snapshot(g)),attempts=0,writable=false;
  const play=session({
    storage:{probe(){},getItem:k=>k===worldKey?raw:null,setItem(k,v){
      attempts++;
      if(!writable)throw Error('offline');
      raw=v;
    }},
    draw(){return {bytes:[]};},sound:{enable(){},play(){}}
  });
  play.frame(1,512,288);
  play.save();
  for(let n=1;n<=18;n++)play.frame(1+n*50,512,288);
  assert.equal(attempts,2);
  assert.equal(play.status().persistence,false);
  writable=true;
  for(let n=19;n<=25;n++)play.frame(1+n*50,512,288);
  assert.equal(attempts,3);
  assert.equal(play.status().persistence,true);
  assert.equal(JSON.parse(raw).lives,1);
});

test('#443 · revival ends at 1.25 seconds with an exact zero and unlocks backpack actions',()=>{
  for(const [dt,steps] of [[STEP,150],[.01,125],[.05,25],[.03,42]]){
    const g=stocked(undefined,1);
    poison(g);
    tick(g,STEP);
    assert.equal(g.respawn,1.25);
    for(let i=1;i<steps;i++)tick(g,dt);
    assert.ok(g.respawn>0);
    assert.equal(g.h.hp,0);
    tick(g,dt);
    assert.equal(g.respawn,0);
    assert.equal(g.h.hp,healthLimit(g.h));
    assert.equal(g.coins,75);
    assert.equal(g.defeatRevision,1);
    const app={};
    const slot=g.pack.cells.findIndex(c=>c?.item==='soup');
    editPack(g,app,'cell:'+slot);
    assert.ok(editPack(g,app,'consume'));
    assert.equal(stockCount(g,'soup'),7);
    tick(g,STEP);
    assert.equal(g.respawn,0);
    assert.equal(g.defeatRevision,1);
  }
});
