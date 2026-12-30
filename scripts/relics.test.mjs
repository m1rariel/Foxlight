import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { readableInventory, itemName } from '../game/inventory.js';
import { portalPrompt } from '../game/portal.js';
import { relicNames, isRelic, relicDescription } from '../game/relics.js';
import { reachDungeonRoom } from './dungeon-travel.mjs';

const rooms=[127,128,129,131,133];
const make=()=>createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:8});
const finds=g=>g.pack.cells.filter(isRelic);
const use=g=>tick(g,STEP,{press:true,use:true});
function reload(g){
  const data=JSON.parse(JSON.stringify(snapshot(g)));
  assert.ok(readableInventory(data));
  const restored=createGame(data);
  assert.deepEqual(finds(restored),finds(g));
  return restored;
}
function enter(g,room){
  const p=g.gates.find(p=>p.room===room);
  Object.assign(g.h,{x:p.x,y:p.y,grounded:true});
  use(g);
  assert.equal(g.expedition.portal.room,room);
  reachDungeonRoom(g);
}
function walk(g,x){
  const s=g.expedition;
  for(let i=0;i<500 && Math.abs(s.x-x)>1.2;i++)tick(g,STEP,s.x<x?{right:true}:{left:true});
  assert.ok(Math.abs(s.x-x)<=1.2);
}
function goal(g){
  walk(g,-64);
  tick(g,STEP,{jump:true});
  for(let i=0;i<110;i++)tick(g,STEP,{});
  walk(g,160);
  assert.equal(g.expedition.y,-48);
  use(g);
  assert.match(portalPrompt(g),/выход|Выход/);
}
function leave(g){
  walk(g,-176);
  use(g);
  assert.ok(!g.expedition);
}

for(const room of rooms)test('room '+room+' retains both finds and clues and cycles through three kinds',()=>{
  let g=make();
  for(let visit=0;visit<2;visit++){
    enter(g,room);
    walk(g,-112);use(g);
    assert.equal(finds(g).length,visit*2);
    walk(g,48);use(g);
    assert.match(portalPrompt(g),/Вернись|вернись|выше|верхнем/);
    g=reload(g);use(g);
    assert.equal(finds(g).length,visit*2+1);
    goal(g);
    g=reload(g);use(g);
    assert.equal(finds(g).length,visit*2+2);
    leave(g);
    g=reload(g);
  }
  const all=finds(g);
  assert.equal(new Set(all.map(c=>c.instanceId)).size,4);
  assert.deepEqual(all.slice(0,3).map(c=>c.item).sort(),['a','b','c'].map(k=>'relic'+room+k));
  assert.equal(all[0].item,all[3].item);
  for(const c of all){
    assert.equal(itemName(c.item),relicNames[c.item]);
    assert.ok(relicDescription(c).length>0 && relicDescription(c).length<=50);
  }
});

test('full bag preserves both reservations, clues and exit, even when collected in reverse order',()=>{
  let g=make();
  enter(g,128);
  const free=[];
  g.pack.cells.forEach((c,i)=>{
    if(!c){free.push(i);g.pack.cells[i]={item:'stone',count:1};}
  });
  walk(g,48);use(g);
  assert.match(portalPrompt(g),/верхнем/);
  assert.match(g.expedition.relicNotice.message,/полон/);
  goal(g);
  assert.equal(g.expedition.progress,10);
  assert.equal(finds(g).length,0);
  const saved=snapshot(g);
  leave(g);
  g=reload(g);
  enter(g,128);
  g.pack.cells[free[0]]=null;
  goal(g);
  assert.equal(finds(g)[0].instanceId,'relic:128:1');
  walk(g,48);
  for(let i=0;i<90;i++)tick(g,STEP,{down:true});
  use(g);
  g=reload(g);
  g.pack.cells[free[1]]=null;
  use(g);use(g);
  assert.equal(finds(g)[1].instanceId,'relic:128:0');
  assert.equal(finds(g).length,2);
  assert.deepEqual(saved.greenPortal.relics[128],{next:2,1:0,3:1});
  const original=createGame(saved);
  original.pack.cells[free[0]]=null;
  use(original);
  assert.deepEqual(finds(original)[0],finds(g)[0]);
});

test('only collectible marks are valid, and other trail rooms give no relic',()=>{
  assert.equal(new Set(Object.values(relicNames)).size,15);
  const g=make();
  enter(g,136);
  walk(g,48);use(g);goal(g);
  assert.equal(finds(g).length,0);
  const c={item:'relic127a',count:1,instanceId:'sample',rarity:1,properties:[{id:'moon',value:1}]};
  assert.ok(isRelic(c));
  for(const patch of [{item:'relic136a'},{count:2},{instanceId:' '},{rarity:4},{properties:[]},
    {properties:[{id:'hp',value:5}]},{rarity:2,properties:[...c.properties,...c.properties]}]){
    assert.equal(isRelic({...c,...patch}),false);
  }
});

test('missing counters or stale reservations never reuse an owned relic number',()=>{
  for(const room of rooms){
    const g=make();
    enter(g,room);
    walk(g,48);use(g);
    const first=finds(g)[0];
    assert.equal(first.instanceId,'relic:'+room+':0');
    leave(g);
    for(const chest of [false,true]){
      const raw=JSON.parse(JSON.stringify(snapshot(g)));
      if(chest){
        raw.inventory.cells[raw.inventory.cells.findIndex(isRelic)]=null;
        raw.chests=[{id:1,x:g.h.x,y:g.h.y,slots:[first]}];
        raw.greenPortal.relics[room]={next:2,1:0,3:1};
      }else delete raw.greenPortal.relics;
      let loaded=createGame(raw);
      assert.ok(loaded.used);
      enter(loaded,room);
      walk(loaded,48);use(loaded);
      assert.equal(finds(loaded).at(-1).instanceId,'relic:'+room+':'+(chest?2:1));
      loaded=reload(loaded);
      if(chest){
        assert.deepEqual(loaded.chests[0].slots[0],first);
        assert.equal(loaded.relics[room][3],1);
      }else assert.deepEqual(finds(loaded)[0],first);
    }
  }
});

test('#512 · the cave chest and outstanding relics in all five rooms survive two reloads',()=>{
  for(const generatorVersion of [8,9]){
    const raw=snapshot(createGame(undefined,'fox',{seed:42,size:'small',generatorVersion}));
    for(const claimed of [true,false]){
      const relics=Object.fromEntries(rooms.map((room,i)=>[room,
        [{next:1},{next:3,1:0},{next:5,3:4},{next:7,1:4,3:0},{next:Number.MAX_SAFE_INTEGER,3:1}][i]]));
      const greenPortal={claimed,relics};
      const g=reload(createGame({...raw,greenPortal}));
      assert.ok(g.used);
      assert.deepEqual(snapshot(g).greenPortal,greenPortal);
    }
  }
});
