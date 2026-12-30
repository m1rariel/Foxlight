import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,promptFor,snapshot} from '../game/world.js';
import {place} from '../game/grid.js';
import {blocked,vertical} from '../game/terrain.js';
import {resolveDeath} from '../game/death.js';
import {session} from '../game/session.js';
import {crossColorHall,reachDungeonRoom} from './dungeon-travel.mjs';
const scene=(seed=42,size='small')=>{
  const g=createGame(undefined,'fox',{seed,size,generatorVersion:8});
  g.used=true;
  const {x,y}=g.greenPortal;
  Object.assign(g.h,{x,y,grounded:true});
  return g;
};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
test('#497 · a missing portal neither discards victories nor creates a route on reload',()=>{
  for(const g of [createGame(),scene(),createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:9})]) {
    const raw=snapshot(g);
    delete raw.greenPortal;
    for(const history of [{},{bossWins:['frost','jungle'],bossRematchWins:['jungle']}]) {
      const restored=reload(createGame({...raw,...history}));
      assert.equal(restored.used,true);
      assert.equal(restored.greenPortal,undefined);
      const saved=snapshot(restored);
      assert.deepEqual(saved.bossWins,history.bossWins);
      assert.deepEqual(saved.bossRematchWins,history.bossRematchWins);
      assert.equal(saved.greenPortal,undefined);
    }
  }
});
test('#510 · inactive gate records survive without enabling a route',()=>{
  for(const generatorVersion of [8,9]){
    const raw=snapshot(createGame(undefined,'wolf',{seed:42,size:'small',generatorVersion}));
    delete raw.greenPortal;
    const g=reload(createGame({...raw,forestWins:7}));
    assert.ok(g.used);
    assert.ok(!g.greenPortal && !g.gates?.length);
    const saved=snapshot(g);
    assert.deepEqual(saved.gates,raw.gates);
    assert.equal(saved.forestWins,7);
    assert.equal(saved.greenPortal,undefined);
  }
});
const use=g=>tick(g,STEP,{press:true,use:true});

test('new worlds have a free portal at the first ruins, old maps stay unchanged',()=>{
  for(const size of ['small','medium','large'])for(const seed of [1,42,147,999999]){
    const g=scene(seed,size),p=g.greenPortal;
    assert.ok(Math.abs(p.x-g.recipeSites.cache.x)<=80);
    assert.ok(!blocked(g,p.x,p.y));
    assert.equal(vertical(g,p,p.y),p.y);
    assert.match(promptFor(g).label,/Каменная пещера.*без ключа/);
    const save=snapshot(g);
    delete save.greenPortal;
    assert.ok(!createGame(save).greenPortal);
  }
});
test('resume inside, collect coins and golden key once, leave and revisit',()=>{
  let g=scene();
  use(g);
  const clock=g.clock;
  reachDungeonRoom(g);
  crossColorHall(g,'right');
  assert.equal(g.clock,clock);
  g=reload(g);
  assert.ok(g.expedition.x>150);
  use(g);
  assert.equal(g.coins,10);
  g=reload(g);
  assert.ok(g.greenPortal.claimed);
  use(g);
  crossColorHall(g,'left');
  use(g);
  assert.ok(!g.expedition);
  assert.equal(g.h.x,g.greenPortal.x);
  assert.equal(g.h.y,g.greenPortal.y);
  use(g);
  reachDungeonRoom(g);
  crossColorHall(g,'right');
  use(g);
  assert.equal(g.coins,10);
});
test('obstructed return lands on a closest free supported cell',()=>{
  let g=scene();
  use(g);
  reachDungeonRoom(g);
  const p=g.greenPortal;
  assert.ok(place(g.grid,p.x,p.y-16,'stone','front',g.map.baseAt));
  g=reload(g);
  use(g);
  assert.ok(!g.expedition);
  assert.equal(Math.hypot(g.h.x-p.x,g.h.y-p.y),16);
  assert.ok(!blocked(g,g.h.x,g.h.y));
  assert.equal(vertical(g,g.h,g.h.y),g.h.y);
});
test('session E saves entry and exit immediately and isolates cave controls',()=>{
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(scene()))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>play.frame(now+=40,512,288);
  const press=k=>{play.keyDown(k);frame();play.release(k);frame();};
  frame();press('KeyE');
  assert.ok(JSON.parse(files.get(key)).greenPortal.inside);
  press('KeyN');press('KeyB');press('KeyL');
  assert.equal(play.status().mode,'play');
  press('Escape');press('Escape');press('KeyE');
  assert.ok(!JSON.parse(files.get(key)).greenPortal.inside);
});

test('#342 · the cave chest never overflows a valid wallet or pays twice',()=>{
  const base=scene();
  use(base);
  reachDungeonRoom(base);
  crossColorHall(base,'right');
  for(const room of [0,1,2,3,4,5,6,7,8,9,10,11,101]){
    const balance=Number.MAX_SAFE_INTEGER-room;
    base.coins=balance;
    let g=reload(base);
    assert.equal(g.coins,balance);
    use(g);
    const expected=balance+Math.min(room,10);
    assert.equal(g.coins,expected);
    g=reload(g);
    assert.equal(g.coins,expected);
    assert(g.greenPortal.claimed);
    // Leave room for another payment to make a duplicated award observable.
    g.coins-=20;
    crossColorHall(g,'left');use(g);
    assert(!g.expedition);
    use(g);
    reachDungeonRoom(g);
    crossColorHall(g,'right');use(g);
    assert.equal(reload(g).coins,expected-20);
  }
});

function wheelSession(g){
  let state;
  const raw=JSON.stringify(snapshot(g));
  const play=session({
    storage:{probe(){},getItem:k=>k==='foxlight.world.v2'?raw:null,setItem(){}},
    sound:{enable(){},play(){}},
    draw(game){state=game;return {bytes:[]};}
  });
  play.frame(1,512,288);
  return {play,state};
}

test('#347 · cave and respawn lock wheel selection until control returns',()=>{
  const {play,state}=wheelSession(scene());
  play.keyDown('KeyE');play.frame(41,512,288);play.release('KeyE');
  assert.ok(state.expedition);
  const checkLock=()=>{
    for(const delta of [1,-1]){
      play.wheel(delta);
      assert.deepEqual([state.h.tool,state.quickSlot],[0,0]);
    }
  };
  checkLock();
  play.keyDown('KeyE');play.frame(81,512,288);play.release('KeyE');
  assert.ok(!state.expedition);
  play.wheel(1);
  assert.equal(state.quickSlot,1);
  play.wheel(-1);
  assert.equal(state.quickSlot,0);
  state.h.hp=0;
  assert.equal(resolveDeath(state),'respawn');
  checkLock();
});

test('#347 · a resumed boss fight still allows switching weapons',()=>{
  const g=createGame(undefined,'fox',{size:'small',seed:42,generatorVersion:9});
  const gate=g.gates.find(p=>p.biome==='valley');
  g.miniWins.add('valley');
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
  use(g);
  g.expedition.x=-96;
  use(g);
  const {play,state}=wheelSession(g);
  assert.ok(state.expedition.boss);
  play.wheel(1);
  assert.equal(state.quickSlot,1);
  play.wheel(-1);
  assert.equal(state.quickSlot,0);
});

test('#520 · interaction prioritizes the green portal and tools skip unrelated entrances',async()=>{
  const {nearbyPortal}=await import('../game/portal.js');
  const g=scene();
  const {x,y}=g.greenPortal;
  const first={color:'blue',x,y},second={color:'black',x,y};
  g.gates=[first,second];
  Object.assign(g.h,{x:x+22,y:y-18});
  assert.equal(nearbyPortal(g),g.greenPortal);
  g.greenPortal.x-=1;
  assert.equal(nearbyPortal(g),first);
  g.h.y-=.01;
  assert.equal(nearbyPortal(g),undefined);
  Object.defineProperty(g,'gates',{get(){assert.fail('tool scanned portals');}});
  Object.defineProperty(g,'miniSites',{get(){assert.fail('tool scanned signs');}});
  for(const tool of [1,2,3])promptFor(g,tool);
});

test('#521 · underground HP matches the surface rounding and retains fractional health',async()=>{
  const {renderer}=await import('../game/render.js');
  const g=scene();
  use(g);
  assert.ok(g.expedition);
  reachDungeonRoom(g);
  const draw=renderer(),save=snapshot(g);
  for(const hp of [0.1,7.199999999999993,99.5]){
    const loaded=createGame({...save,hp});
    assert.ok(loaded.used && loaded.expedition);
    const rounded=createGame({...save,hp:Math.ceil(hp)});
    for(const scale of [80,90,100]){
      const row=hero=>draw(hero,{mode:'play',scale}).data.slice(512*30,512*65);
      const expected=row(rounded);
      if(hp<1)assert.notDeepEqual(expected,row(g));
      assert.deepEqual(row(loaded),expected);
      assert.equal(loaded.h.hp,hp);
      assert.equal(snapshot(loaded).hp,hp);
    }
  }
});
