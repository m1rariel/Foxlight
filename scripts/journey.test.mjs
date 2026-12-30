import test from 'node:test';
import { reachDungeonRoom } from './dungeon-travel.mjs';
import assert from 'node:assert/strict';
import { createGame, snapshot, STEP, tick } from '../game/world.js';
import { session } from '../game/session.js';
import { duration, fullJourney, markJourney, portals, regions, rooms, total } from '../game/journey.js';
import { width } from '../game/type.js';

const spec={seed:0,size:'small',generatorVersion:9};
const fresh=()=>createGame(undefined,'fox',spec,{mode:1});
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));

test('journal counts simulation steps and keeps a detached checkpoint through reload',()=>{
  let g=fresh();
  for(let i=0;i<120;i++)tick(g,STEP);
  const old=snapshot(g);
  assert.equal(old.journey.unknown,120);
  assert.equal(old.journey.marks['visit:valley'].unknown,1);
  g.journey.activity='peace';
  tick(g,STEP);
  assert.equal(old.journey.peace,0);
  g=reload(g);
  assert.equal(g.journey.activity,'peace');
  assert.equal(total(g.journey),121);
  assert.equal(duration(121),'00:00:01');
  assert.equal(duration(120*15*3600),'15:00:00');
  tick(g,STEP*2);
  assert.equal(reload(g).journey.assisted,true);
});
test('old, modified and malformed saves cannot acquire an invented start time',()=>{
  const save=snapshot(fresh());
  delete save.journey;
  assert.equal(createGame(save).journey,undefined);
  assert.equal(createGame().journey,undefined);
  for(const rules of [{mode:0},{mode:2},{mode:1,damage:50}])
    assert.equal(createGame(undefined,'fox',spec,rules).journey,undefined);
  for(const change of [{unknown:-1},{activity:'x'},{adventure:Infinity},{marks:{finale:{adventure:1,peace:0,unknown:0}}}]) {
    const data=snapshot(fresh());
    Object.assign(data.journey,change);
    assert.equal(createGame(data).journey,undefined);
  }
});
test('full route needs every required stop even beyond the XP cap, and freezes on the last one',()=>{
  const g=fresh(),j=g.journey;
  g.progression.xp=2900;
  j.adventure=10;
  markJourney(g,'finale');
  for(const id of regions)for(const kind of ['visit','mini','boss','again'])markJourney(g,kind+':'+id);
  for(const id of portals)markJourney(g,'portal:'+id);
  for(const id of rooms.slice(1))markJourney(g,'room:'+id);
  assert.equal(fullJourney(j),undefined);
  j.peace=2;
  markJourney(g,'room:126');
  j.peace=90;
  markJourney(g,'room:126');
  assert.equal(total(fullJourney(j)),12);
  assert.equal(total(j.marks.finale),10);
});
test('a visit and immediate return from the mine does not count as completion',()=>{
  const g=fresh();
  const gate=g.gates.find(p=>p.room===126);
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
  tick(g,STEP,{press:true,use:true});
  assert.equal(g.expedition.portal.room,126);
  const next=reload(g);
  tick(next,STEP,{press:true,use:true});
  assert.ok(!next.expedition);
  assert.equal(total(next.journey),2);
  assert.equal(next.journey.marks['room:126'],undefined);
});
test('Q and T pause the timer, a click changes only future activity, blur does not add wall time',()=>{
  assert.ok(width('Уровень 30  ·  Очки талантов 29')<200);
  for(const [w,h] of [[512,288],[640,360]]){
    const key='foxlight.world.v2';
    const files=new Map([[key,JSON.stringify(snapshot(fresh()))]]);
    const s=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
    const read=()=>JSON.parse(files.get(key)).journey;
    const keypress=k=>{s.keyDown(k);s.release(k);};
    let now=1;
    const frame=(ms=25)=>s.frame(now+=ms,w,h);
    const click=(x,y,id)=>{
      frame();
      assert.equal(s.point(x,y)?.id,id);
      s.pointerDown(0,x,y,false,false);
      s.release(0);
    };
    frame();frame();
    keypress('KeyQ');
    const before=read();
    assert.ok(before.unknown>0);
    click(w/2+116,h/2-126,'journey');
    frame(60000);
    click(w/2,h/2-40,'activity:peace');
    assert.equal(read().activity,'peace');
    assert.equal(total(read()),total(before));
    keypress('KeyQ');keypress('KeyT');
    assert.equal(s.status().mode,'journey');
    click(w/2,h/2+95,'quest');
    keypress('KeyQ');frame();frame();
    s.blur();
    const after=read();
    assert.equal(after.unknown,before.unknown);
    assert.ok(after.peace>0);
    frame(20000);s.save();
    assert.deepEqual(read(),after);
  }
});
test('a colour room requires the far side and the exit, even with a reload between them',()=>{
  let g=fresh();
  const gate=g.gates.find(p=>p.color==='blue');
  g.lit=true;
  Object.assign(g.h,{x:gate.x,y:gate.y,grounded:true});
  const use=()=>tick(g,STEP,{press:true,use:true});
  use();use();
  assert.ok(!g.expedition);
  assert.equal(g.journey.marks['portal:blue'],undefined);
  use();
  reachDungeonRoom(g);
  for(let n=0;n<1000 && g.expedition.x<175;n++)tick(g,STEP,{right:true});
  assert.equal(g.expedition.roomSeen,true);
  g=reload(g);
  assert.equal(g.journey.marks['portal:blue'],undefined);
  for(let n=0;n<1000 && g.expedition.x>-176;n++)tick(g,STEP,{left:true});
  use();
  assert.ok(!g.expedition);
  assert.equal(total(g.journey.marks['portal:blue']),total(g.journey));
});
