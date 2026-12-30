import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP,tick,snapshot} from '../game/world.js';
import {learnTrial,trials} from '../game/spirit-trials.js';
import {creature} from '../game/encounters.js';
import {session} from '../game/session.js';

const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function scene(){
  const g=createGame(undefined,'fox',{seed:42,size:'small',generatorVersion:8});
  Object.assign(g,{used:true,lit:true,knowsSpark:true,grimoire:true,knowsIce:true,knowsWind:true,knowsEarth:true,slimes:[]});
  g.encounters.remaining=60;
  return g;
}
function cast(g,kind,x=g.h.x+32){
  tick(g,STEP,{cast:{kind,x,y:g.h.y-16}});
}
for(const t of trials)test(t.id+' needs three successful casts near its own spirit and learning at the table',()=>{
  let g=scene();
  const {x,y}=g.trials[t.id];
  assert.equal(g.map.biomeAt(x,y-1),t.biome);
  cast(g,t.id);
  assert.equal(g.trials[t.id].casts,0);
  Object.assign(g.h,{x,y,grounded:true,mana:0});
  cast(g,t.id);
  assert.equal(g.trials[t.id].casts,0);
  g.h.mana=5;
  cast(g,t.id==='spark'?'ice':'spark');
  assert.equal(g.trials[t.id].casts,0);
  for(let i=0;i<3;i++){
    g.h.mana=5;
    cast(g,t.id,x+32+i*16);
    assert.equal(g.trials[t.id].casts,i+1);
    assert.equal(learnTrial(g,t.id),false);
    g=reload(g);
  }
  // Spirit sites may sit on a tile edge. Tables occupy a cell centre.
  g.stations=[{item:'enchanting',x:Math.floor(x/16)*16+24,y}];
  assert.equal(learnTrial(g,t.id),true);
  assert.equal(learnTrial(g,t.id),false);
  assert.ok(reload(g).trials[t.id].learned);
});
test('four upgraded sparks deal five integral damage; ice, wind and wall gain 25 percent',()=>{
  for(const kind of ['spark','ice','wind','earth']){
    const g=scene();
    g.trials[kind].learned=true;
    Object.assign(g.h,{x:500,y:208,grounded:true});
    g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
    const m=creature('slime',608,208,'valley');
    Object.assign(m,{hp:100,maxHp:100,freeze:60});
    g.slimes=[m];
    for(let i=0;i<(kind==='spark'?4:1);i++)cast(g,kind,kind==='earth'?552:608);
    if(kind==='earth')assert.ok(Math.abs(g.spikes.remaining+STEP-3.75)<1e-6);
    for(let i=0;i<60 && !(kind==='wind' && m.knock>0);i++)tick(g,STEP);
    if(kind==='spark')assert.equal(m.hp,50);
    if(kind==='ice')assert.equal(m.chillRate,.5);
    if(kind==='wind')assert.ok(Math.abs(m.knock*Math.exp(STEP*8.6)-525)<1e-6);
  }
});
test('grimoire spirit page opens, upgrades at the table, and saves immediately',()=>{
  const g=scene();
  Object.assign(g.h,{x:264,y:208});
  g.stations=[{item:'enchanting',x:232,y:208}];
  g.trials.spark.casts=3;
  const key='foxlight.world.v2',files=new Map([[key,JSON.stringify(snapshot(g))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  let now=1;
  const frame=()=>play.frame(now+=40,512,288);
  frame();play.keyDown('KeyL');frame();play.release('KeyL');
  for(const [id,x,y] of [['trial-page',180,32],['master-spark',400,94]]){
    assert.equal(play.point(x,y)?.id,id);
    play.pointerDown(1,x,y,false,false);play.release(1);frame();
  }
  assert.ok(createGame(JSON.parse(files.get(key))).trials.spark.learned);
});
