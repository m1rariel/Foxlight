import {biomeMobStats} from '../game/biome-creatures.js';
import {rates} from '../game/encounter-rates.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,snapshot,STEP,toggleNoclip} from '../game/world.js';
import {creature,tickEncounters} from '../game/encounters.js';
import {mobStats} from '../game/mob-ai.js';
import {viewport} from '../game/viewport.js';
import {blocked} from '../game/terrain.js';
import {renderer} from '../game/render.js';

function fresh(size='small',seed=302082) {
  const g=createGame(undefined,'fox',{generatorVersion:7,size,seed});
  g.used=true;
  return g;
}
function advance(g,n) { for(let i=0;i<n;i++)tick(g,STEP); }

test('Only fresh v7 gets one tutorial actor. A previous v7 retains its timers',()=>{
  const g=fresh();
  assert.deepEqual(g.slimes.map(m=>m.id),['slime']);
  const old=snapshot(g);
  delete old.encounters;
  old.slimes=[0,5,0,9,0,0,0,0];
  const loaded=createGame(old);
  assert.equal(loaded.encounters,undefined);
  assert.deepEqual(snapshot(loaded).slimes,old.slimes);
  assert.equal(createGame(snapshot(g)).slimes.length,1);
});

function attempt(g) {
  g.encounters.initial=1/60;
  tickEncounters(g,1/60);
  return g.encounters.last.reason;
}

test('Two physics ticks per probability draw, save preserves phase and exclusions',()=>{
  const g=fresh();
  tick(g,STEP);
  assert.equal(g.encounters.rng,302082);
  tick(g,STEP);
  assert.equal(g.encounters.rng,(Math.imul(302082,1664525)+1013904223)>>>0);
  g.encounters.avoid.push({x:420,y:208,time:45});
  advance(g,95);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.deepEqual(snapshot(loaded).encounters,snapshot(g).encounters);
  for(let i=0;i<5500;i++) {
    for(const world of [g,loaded]) tickEncounters(world,STEP);
    assert.deepEqual(g.encounters.last,loaded.encounters.last);
  }
  assert.equal(g.encounters.avoid.length,0);
});

test('Combat and wide view skip attempts. More than three enemies can coexist',()=>{
  const g=fresh();
  g.h.hurt=.1;
  assert.equal(attempt(g),'combat');
  g.h.hurt=0;
  g.viewWidth=4096;
  assert.equal(attempt(g),'no-site');
  g.viewWidth=512;
  for(let i=0;i<8;i++)attempt(g);
  assert.ok(g.slimes.length>3);
  for(const m of g.slimes)for(const n of g.slimes)if(m!==n)
    assert.ok(Math.hypot(m.x-n.x,m.y-n.y)>=128);
});

test('A living tutorial slime stays available. A distant ordinary actor expires without loot',()=>{
  const g=fresh();
  g.slimes.push(creature('hedgehog',896,192,'valley'));
  g.h.x=g.cam=2800;
  g.noclip={x:g.h.x,y:g.h.y};
  tickEncounters(g,19);
  assert.equal(g.slimes.length,2);
  tickEncounters(g,1);
  assert.equal(g.slimes.length,1);
  assert.ok(g.slimes[0].tutorial);
  assert.deepEqual(g.coinDrops,[]);
});

test('Offscreen expiry takes exactly 2400 consecutive steps, including across reload',()=>{
  let g=fresh();
  g.used=false;
  g.slimes.push(creature('hedgehog',576,g.map.ground(576),'valley',g));
  const move=x=>{g.h.x=g.cam=x;g.h.y=g.map.ground(x);};
  const advanceAway=n=>{for(let i=0;i<n;i++)tickEncounters(g,STEP);};
  move(1800);
  advanceAway(2399);
  assert.ok(g.slimes[1].away>19.99);
  move(576);
  advanceAway(1);
  assert.equal(g.slimes[1].away,0);
  move(1800);
  advanceAway(1200);
  g=createGame(snapshot(g));
  g.used=false;
  move(1800);
  advanceAway(1199);
  assert.equal(g.slimes.length,2);
  assert.ok(g.slimes[1].away>19.99);
  advanceAway(1);
  assert.deepEqual(g.slimes.map(m=>m.id),['slime']);
  assert.ok(g.slimes[0].tutorial);
  assert.deepEqual(g.coinDrops,[]);
});

test('Real sword kills award coins by weight, only slimes supply the Spark, no respawn on reload',()=>{
  for (const id of ['slime',...Object.keys(mobStats)].filter(id=>!Object.hasOwn(biomeMobStats,id))) {
    const g=fresh();
    const zone=Object.keys(rates).find(key=>Object.hasOwn(rates[key].weights,id));
    const m=creature(id,576,208,zone);
    g.slimes=[m];
    m.hp=1;
    // Close in on fleeing birds and wait for the hermit's shell to open.
    const start={magpie:554,vulture:554,dragonfly:526};
    Object.assign(g.h,{x:start[id]??540,y:208,face:1});
    if(id==='crab' || id==='scarab') {
      advance(g,70);
      assert.equal(m.ai.state,'opening');
    }
    tick(g,STEP,{press:true,attack:true});
    advance(g,60);
    assert.equal(m.hp,0,id);
    assert.equal(g.coinDrops.length,1,id);
    assert.equal(g.bag[3],id==='slime'?1:0,id);
    const loaded=createGame(snapshot(g));
    assert.equal(loaded.slimes.length,0);
    assert.equal(loaded.encounters.avoid.length,1);
    const coins=g.coinDrops[0].amount;
    assert.equal(loaded.coinDrops[0].amount,coins);
    if(id==='mimic'){
      assert.ok(coins>=15 && coins<=30);
      assert.equal(loaded.coinDrops[0].amount,coins);
      assert.ok(g.coinDrops[0].treasure);
      assert.equal(loaded.coinDrops[0].treasure,g.coinDrops[0].treasure);
    }
    for(let i=0;i<45;i++) tick(loaded,STEP,{right:true});
    assert.equal(loaded.coins,coins,id);
    assert.equal(loaded.coinDrops.length,0);
    assert.equal(createGame(snapshot(loaded)).coins,coins);
  }
});

test('The actual tutorial slime can be defeated for the beacon',()=>{
  const g=fresh();
  Object.assign(g.h,{x:537,y:208,face:1});
  for(let i=0;i<330;i++)tick(g,STEP,{attack:true,press:i===0});
  assert.equal(g.bag[3],1);
  assert.equal(g.slimes.length,0);
});

test('Heavy charge removes 24 HP once; warning outside body range is safe',()=>{
  const g=fresh();
  const m=creature('boar',576,208,'valley');
  g.slimes=[m];
  Object.assign(g.h,{x:548,y:208});
  advance(g,100);
  assert.equal(g.h.hp,100);
  assert.ok(m.warning);
  advance(g,45);
  assert.equal(g.h.hp,76);
  assert.ok(m.didHit);
  assert.ok(g.h.inv>0);
  advance(g,24);
  assert.equal(g.h.hp,76);
});

test('Actual spawns on v7 are outside both viewports and have empty bodies',()=>{
  const draw=renderer();
  for(const size of ['small','medium','large']) for(const width of [512,1024]){
    const g=fresh(size);
    g.viewWidth=width;g.viewHeight=width===512?288:480;
    let successes=0;
    for(const x of [256,1100,2440,5100,-5600]){
      g.h.x=x;g.h.y=g.map.ground(x);g.cam=x-256;
      const view=viewport(g,g.viewWidth,g.viewHeight);
      for(let i=0;i<20;i++) {
        attempt(g);
        const e=g.encounters.last;
        if(e.reason!=='spawn')continue;
        successes++;
        assert.ok(e.x<view.x-48||e.x>view.x+view.width+48);
        assert.equal(blocked(g,e.x,e.y,12,17),false);
        assert.equal(g.map.biomeAt(e.x,e.y-1),e.zone);
        g.slimes.pop();
      }
      draw(g,{mode:'play'},g.viewWidth,g.viewHeight);
    }
    assert.ok(successes>5);
  }
});

test('A travelling hero can encounter mobs on both sides',()=>{
  const g=fresh();
  Object.assign(g.h,{x:5100,y:g.map.ground(5100),vx:100});
  g.cam=4844;
  let left=0,right=0;
  g.encounters.initial=0;
  g.slimes=[];
  for(let i=0;i<60000;i++){
    const last=g.encounters.last;
    tickEncounters(g,1/60);
    const e=g.encounters.last;
    if(e!==last && e.reason==='spawn'){
      e.x>g.h.x?right++:left++;
      g.slimes=[];
    }
  }
  assert.ok(right>left && left>10);
});

test('A three-cell passage never fills with a second enemy',()=>{
  const g=fresh();
  g.map={...g.map,ground:()=>0,biomeAt:()=> 'frost',
    baseAt:(x,y)=>y>=208||y<160?'stone':null};
  Object.assign(g.h,{x:2000,y:208});
  g.cam=1744;
  g.slimes=[creature('centipede',1900,208,'frost')];
  attempt(g);
  assert.equal(g.encounters.last.reason,'passage');
  assert.equal(g.slimes.length,1);
  g.slimes=[];
  attempt(g);
  assert.equal(g.encounters.last.reason,'spawn');
});

test('Session pause cannot bank a roll or alter the saved remainder',async()=>{
  const {session}=await import('../game/session.js');
  const g=fresh();
  g.encounters.initial=.12;
  const key='foxlight.world.v2';
  const data=new Map([[key,JSON.stringify(snapshot(g))]]);
  const play=session({storage:{probe(){},getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},
    sound:{enable(){},play(){}}});
  play.frame(1);
  play.frame(51);
  play.keyDown('Escape');
  const saved=()=>JSON.parse(data.get(key)).encounters;
  const before=saved();
  assert.ok(before.initial>0 && before.initial<.12);
  for(let i=1;i<=5;i++) play.frame(51+i*10000);
  play.save();
  assert.deepEqual(saved(),before);
  play.keyDown('Escape');
  play.frame(50100);
  play.frame(50180);
  play.save();
  assert.ok(saved().initial<before.initial);
});

test('Unsupported habitats stay empty and the timer crosses boundaries',()=>{
  const g=fresh();
  g.slimes=[];
  const baseAt=(_,y)=>y>=208?'stone':null;
  for(const zone of ['sandstone','unknown']){
    g.map={...g.map,biomeAt:()=>zone,baseAt,ground:()=>208};
    tickEncounters(g,STEP);
    assert.equal(g.encounters.remaining,STEP);
    attempt(g);
    assert.equal(g.encounters.last.reason,'no-site');
  }
  assert.equal(g.slimes.length,0);
});

test('On real v7 floors the marsh, mushroom forest and ice caves admit their specialist species',()=>{
  for (const [seed,x,y,zone,expected] of [
    [302082,1392,208,'jungle',['frog','leech','heron','crab','dragonfly','doll']],
    [198210,-3040,128,'mushroom',['amanita','snail','mole','mantis','puffball','jelly']],
    [0,-4424,752,'frost',['bat','centipede']],
  ]) {
    const g=fresh('small',seed);
    Object.assign(g.h,{x,y});
    g.cam=x-256;g.camY=y-144;
    assert.equal(blocked(g,x,y),false);
    const missing=new Set(expected);
    for(let i=0;i<500 && missing.size;i++) {
      g.slimes=[];
      g.encounters.initial=0;
      const last=g.encounters.last;
      for(let j=0;j<6000 && last===g.encounters.last;j++)tickEncounters(g,1/60);
      const e=g.encounters.last;
      if(e.reason==='spawn' && missing.delete(e.id)) {
        assert.equal(e.zone,zone);
        assert.equal(blocked(g,e.x,e.y,12,17),false);
      }
    }
    assert.deepEqual([...missing],[]);
  }
});

test('All 29 new species warn before first real damage and respect their damage tier',()=>{
  for(const [id,stats] of Object.entries(mobStats).filter(([id])=>!Object.hasOwn(biomeMobStats,id))){
    const g=createGame();
    g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null};
    const m=creature(id,500,stats.fly?160:208,'valley');
    g.slimes=[m];
    // Leave room for flyers to line up and step out of the rising jump
    // so the first hit measures the actual attack, not incidental touch.
    const gap={golem:40,magpie:56,bat:56,hound:44,frog:48,leopard:48};
    Object.assign(g.h,{x:500+(gap[id]??28),y:208,face:1});
    let warning=0;
    for(let i=0;i<650 && g.h.hp===100;i++) {
      tick(g,STEP,{right:(id==='frog'||id==='leopard') && i>=1 && i<6});
      if(m.warning)warning+=STEP;
    }
    assert.ok(warning+STEP>=stats.windup,id);
    const zone=Object.keys(rates).find(key=>Object.hasOwn(rates[key].weights,id));
    const power={valley:12,jungle:14,mushroom:16,desert:20,frost:25};
    assert.equal(g.h.hp,100-power[zone]*stats.damage,id);
    assert.equal(m.didHit,true,id);
  }
});

test('Noclip on 302082 populates the route before the timed roll and flies into view of the new enemy',()=>{
  const draw=renderer();
  for(const width of [512,1024]) for(const dir of ['left','right']){
    const g=fresh(),hp=g.h.hp;
    g.viewWidth=width;g.viewHeight=width===512?288:480;
    toggleNoclip(g);
    const input=i=>({[dir]:true,jump:i<55});
    for(let i=0;i<360 && !g.encounters.last?.initial;i++)tick(g,STEP,input(i));
    const e=g.encounters.last,v=viewport(g,width,g.viewHeight);
    assert.equal(e.reason,'spawn');
    assert.ok(e.initial && g.map.ground(g.h.x)-g.h.y>3*16);
    assert.ok(dir==='left'?e.x<v.x-48:e.x>v.x+width+48);
    const m=g.slimes.at(-1);
    for(let i=0;i<480&&Math.abs(m.x-g.h.x)>30;i++)tick(g,STEP,input(1200+i));
    assert.ok(Math.abs(m.x-g.h.x)<=30);
    const render=()=>draw(g,{mode:'play'},width,g.viewHeight).data;
    const pixels=render().slice();
    g.slimes.pop();
    assert.ok(render().some((c,i)=>c!==pixels[i]));
    g.slimes.push(m);
    g.h.x=m.x;g.h.y=m.y;
    advance(g,360);
    assert.equal(g.h.hp,hp);
    toggleNoclip(g);
    assert.equal(g.noclip,null);
    assert.ok(!blocked(g,g.h.x,g.h.y));
  }
});

test('Flight through rock consumes a single attempt without spawning or banking it',()=>{
  const g=fresh(),rng=g.encounters.rng;
  toggleNoclip(g);
  g.h.y=g.map.ground(g.h.x)+1;
  attempt(g);
  assert.equal(g.encounters.last.reason,'no-site');
  assert.equal(g.encounters.rng,rng);
  toggleNoclip(g);
  tickEncounters(g,STEP);
  assert.equal(g.encounters.remaining,STEP);
});

test('198210 before the beacon: the western route produces a visible enemy within four seconds',()=>{
  for(const width of [512,1024]){
    const g=fresh('small',198210);
    g.viewWidth=width;g.viewHeight=width===512?288:480;
    let seen=false;
    for(let i=0;i<480&&!seen;i++){
      tick(g,STEP,{left:true,jump:g.h.grounded&&g.map.ground(g.h.x-20)<g.h.y});
      const v=viewport(g,width,g.viewHeight);
      seen=g.slimes.some(m=>!m.tutorial&&m.x>v.x+16&&m.x<v.x+width-16&&m.y>v.y&&m.y<v.y+v.height);
    }
    assert.ok(!g.lit && seen);
  }
});

test('Loading a crowded save keeps all patrols without a fresh population burst',()=>{
  const g=fresh();
  g.encounters.initial=0;
  g.slimes=[];
  for(let i=0;g.slimes.length<20 && i<32;i++){
    const x=4800+i*144+8;
    if(blocked(g,x,g.map.ground(x),12,17))continue;
    g.slimes.push({...creature('scorpion',x,g.map.ground(x),'desert'),patrolDir:i%2?1:-1});
  }
  assert.equal(g.slimes.length,20);
  const loaded=createGame(snapshot(g));
  assert.deepEqual(loaded.slimes.map(m=>m.patrolDir),g.slimes.map(m=>m.patrolDir));
  assert.equal(loaded.encounters.initial,0);
});

test('Stationary hero sees a patrolling mob before the beacon on a mushroom clearing',()=>{
  for(const width of [512,1024]){
    const g=fresh('small',198210);
    g.viewWidth=width;g.viewHeight=width===512?288:480;
    Object.assign(g.h,{x:-1600,y:g.map.ground(-1600)});
    g.cam=-1856;g.camY=g.h.y-144;
    let entered=false;
    for(let i=0;i<30/STEP && !entered;i++){
      tick(g,STEP,{});
      const v=viewport(g,width,g.viewHeight);
      entered=g.slimes.some(m=>!m.tutorial && m.x>v.x+16 && m.x<v.x+width-16 &&
        m.y>v.y+16 && m.y<v.y+v.height && Math.abs(m.x-m.home)>3*16);
    }
    assert.ok(entered && !g.lit);
  }
});

test('198210: stationary at either map boundary, new arrivals enter both clamped cameras',()=>{
  for(const width of [512,1024])for(const west of [true,false]){
    const g=fresh('small',198210);
    g.viewWidth=width;g.viewHeight=width===512?288:480;
    g.h.x=west?g.map.west+12:g.map.east-12;
    g.h.y=g.map.ground(g.h.x);
    g.cam=west?g.map.west:g.map.east-512;g.camY=g.h.y-160;
    let entered=false,last=null;
    for(let i=0;i<30/STEP&&!entered;i++){
      tick(g,STEP,{});
      const v=viewport(g,width,g.viewHeight),e=g.encounters.last;
      if(e!==last && e.reason==='spawn')assert.ok(west?e.x>v.x+width+48:e.x<v.x-48);
      last=e;
      entered=g.slimes.some(m=>!m.tutorial && m.x>v.x+16 && m.x<v.x+width-16 &&
        m.y>v.y+16 && m.y<v.y+v.height);
    }
    assert.ok(entered,JSON.stringify({west,width}));
  }
});

test('World clock expands surface detection at night without affecting the same underground chase',()=>{
  for(const night of [false,true]) for(const underground of [false,true]) {
    const g=createGame(), y=underground?320:208;
    g.map={...g.map,ground:()=>208,baseAt:(_x,h)=>h>=y?'stone':null};
    g.clock=night?65:0;
    const m=creature('boar',480,y,'valley');
    g.slimes=[m];
    Object.assign(g.h,{x:765,y});
    advance(g,60);
    assert.equal(m.x>480,night&&!underground);
  }
});

test('Injured enemies heal only after losing the hero and completing their search',()=>{
  for(const [id,seconds] of [['slime',5],['cobra',5],['boar',8]]) {
    const g=createGame();
    g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
    const m=creature(id,480,208,'valley');
    m.hp=1;
    g.slimes=[m];
    Object.assign(g.h,{x:502,y:208,inv:100});
    advance(g,6/STEP);
    assert.equal(m.hp,1,id);
    g.h.x=1200;
    advance(g,(seconds+5)/STEP-2);
    assert.equal(m.hp,1,id);
    advance(g,3);
    assert.equal(m.hp,11,id);
  }
});

test('#308 · defeating another slime starts the survivor’s patrol before reload',()=>{
  for(const x of [352,800]){
    const g=fresh(),tutorial=g.slimes[0];
    const y=g.map.ground(x),other=creature('slime',x,y,'valley',g);
    const patrol=creature('slime',960,g.map.ground(960),'valley',g);
    patrol.patrolDir=-1;
    g.slimes.push(other,patrol);
    other.hp=1;
    Object.assign(g.h,{x:x-36,y,face:1});
    assert.equal(tutorial.tutorial,true);
    assert.equal(tutorial.patrolDir,undefined);
    tick(g,STEP,{press:true,attack:true});
    for(let i=0;i<60&&other.hp>0;i++)tick(g,STEP);
    assert.equal(other.hp,0);
    assert.equal(g.bag[3],1);
    assert.equal(tutorial.tutorial,false);
    assert.equal(tutorial.patrolDir,x<576?-1:1);
    assert.equal(patrol.patrolDir,-1);
    const data=snapshot(g);
    const survivor=data.encounters.live.find(row=>row.home===576);
    const loaded=createGame(structuredClone(data));
    assert.deepEqual(snapshot(loaded).encounters.live.find(row=>row.home===576),survivor);
    delete survivor.patrolDir;
    assert.equal(createGame(data).slimes.find(row=>row.home===576).patrolDir,tutorial.patrolDir);
  }
});

test('defeated sites expire independently after reload and exactly at 45 seconds',()=>{
  const save=snapshot(fresh());
  save.encounters.avoid=[45,STEP,20,0,STEP,10].map((time,i)=>({x:256+i*16,y:208,time}));
  const g=createGame(JSON.parse(JSON.stringify(save)));
  // Isolate cooldowns from fresh rolls and movement.
  g.used=false;
  const sites=g.encounters.avoid;
  assert.deepEqual(sites.map(p=>p.time),[45,STEP,20,STEP,10]);
  tickEncounters(g,STEP);
  assert.deepEqual(sites.map(p=>p.x),[256,288,336]);
  assert.deepEqual(snapshot(g).encounters.avoid,sites);
  for(let i=1;i<5399;i++)tickEncounters(g,STEP);
  assert.equal(sites.length,1);
  assert.ok(Math.abs(sites[0].time-STEP)<1e-9);
  tickEncounters(g,STEP);
  assert.deepEqual(sites,[]);
  for(let i=0;i<1000;i++)sites.push({x:256,y:208,time:STEP});
  tickEncounters(g,STEP);
  assert.deepEqual(sites,[]);
});
