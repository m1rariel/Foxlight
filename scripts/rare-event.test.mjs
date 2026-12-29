import test from 'node:test';
import assert from 'node:assert/strict';
import { calendar, daySeconds, minutesAt } from '../game/calendar.js';
import { dailyRareEvent, rareEventAt, rareManaTime } from '../game/rare-event.js';
import { createGame, snapshot, dark, STEP, tick } from '../game/world.js';
import { mimicDrop } from '../game/mimic-loot.js';
import { creature } from '../game/encounters.js';
import { Screen, c } from '../game/art.js';
import { drawRareForeground, drawRareSky } from '../game/rare-event-art.js';
import { renderer } from '../game/render.js';
import { inSun } from '../game/desert-weather.js';

const spec={seed:42,size:'small',generatorVersion:7};
const days={magicFog:2,eclipse:9,aurora:17,shower:74,bloodMoon:94};
const eclipse=dailyRareEvent(spec.seed,days.eclipse);
const eclipseClocks={day:eclipse.begins+30-daySeconds,night:eclipse.ends+36,eclipse:eclipse.begins+30};
const roundTrip=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
const seasonAt=day=>['Весна','Лето','Осень','Зима'][Math.floor(day/3)%4];

test('one stable roll per date across 98,304 dates and all five distinct events',()=>{
  const totals={};
  let rare=0;
  for(let seed=0;seed<4096;seed++) {
    for(let day=0;day<24;day++) {
      const event=dailyRareEvent(seed,day);
      if(!event)continue;
      rare++;
      totals[event.id]=(totals[event.id]??0)+1;
      assert.equal(calendar(event.begins).day,day+1);
      assert.equal(calendar(event.ends-STEP).day,day+1);
      assert.equal(minutesAt(event.ends)%1440,event.daylight?1200:360);
      assert.equal(dailyRareEvent(seed,day).id,event.id);
    }
  }
  assert.ok(Math.abs(rare/(4096*24)-.15)<.005,rare);
  assert.equal(Object.keys(totals).length,5);
  assert.ok(Object.values(totals).every(n=>n>2500),JSON.stringify(totals));
});

test('seed 42 encounters all five at the right clock boundaries with normal calendar after reload',()=>{
  const g=createGame(undefined,'cat',spec);
  g.used=true;
  for(const [id,day] of Object.entries(days)) {
    const event=dailyRareEvent(spec.seed,day);
    assert.equal(event.id,id);
    for(const [clock,expected] of [[event.begins-STEP,null],[event.begins,id],[event.ends-STEP,id],[event.ends,null]]) {
      g.clock=clock;
      const loaded=roundTrip(g);
      assert.equal(rareEventAt(g)?.id??null,expected);
      assert.equal(rareEventAt(loaded)?.id??null,expected);
      assert.deepEqual(calendar(loaded.clock),calendar(clock));
    }
    g.clock=(day+1)*daySeconds-208-STEP;
    tick(g,STEP,{right:true});
    assert.deepEqual(calendar(g.clock),{day:day+2,season:seasonAt(day+1)});
  }
});

test('eclipse draws a dark day and increases the chance of existing surface encounters',()=>{
  const event=dailyRareEvent(spec.seed,days.eclipse);
  const make=clock=>{
    const g=createGame(undefined,'cat',spec);
    g.used=true;g.clock=clock;
    Object.assign(g.h,{x:640,y:g.map.ground(640)});
    Object.assign(g,{cam:384,camY:0,slimes:[]});
    Object.assign(g.encounters,{remaining:0,initial:0,rng:1979});
    return g;
  };
  const eclipse=make(event.begins+30), ordinary=make(event.begins+30-daySeconds);
  assert.ok(dark(eclipse)>.8);
  assert.equal(dark(ordinary),0);
  for(const g of [eclipse,ordinary])tick(g,STEP,{right:true});
  assert.equal(eclipse.encounters.last?.reason,'spawn');
  assert.equal(ordinary.encounters.last,null);
  assert.ok(eclipse.slimes.every(m=>m.zone==='valley' && m.x>=eclipse.map.west && m.x<=eclipse.map.east));
  eclipse.clock=event.ends;
  assert.ok(dark(eclipse)<.7);
});

test('small v7 seed 42 x640 replays the same encounter rolls in an ordinary night and an eclipse',()=>{
  function encounter(clock,rng,belowSurface=false) {
    const g=createGame(undefined,'cat',spec);
    g.used=true;g.clock=clock;
    const y=g.map.ground(640)+(belowSurface?32:0);
    if(belowSurface)g.map={...g.map,baseAt:(_,v)=>v>=y?'stone':null};
    Object.assign(g.h,{x:640,y,grounded:true});
    Object.assign(g,{cam:384,camY:0,slimes:[]});
    Object.assign(g.encounters,{remaining:0,initial:0,rng});
    tick(g,STEP,{right:true});
    return {last:g.encounters.last,rng:g.encounters.rng,slimes:g.slimes};
  }
  for(const [rng,id] of [[1976,'boar'],[1977,'magpie'],[1979,'stump']]) {
    const day=encounter(eclipseClocks.day,rng);
    const night=encounter(eclipseClocks.night,rng);
    assert.equal(night.last?.id,id);
    assert.deepEqual(encounter(eclipseClocks.eclipse,rng),night);
    if(rng===1979)assert.equal(day.last,null);
    else {
      assert.equal(day.last.id,id);
      assert.ok(night.last.p>day.last.p);
    }
  }
  // The shallow passage falls outside the sky mask but still uses the
  // ordinary surface encounter odds. Let the encounter system classify it.
  const shallowNight=encounter(eclipseClocks.night,1979,true);
  assert.ok(shallowNight.last?.p>0);
  assert.deepEqual(encounter(eclipseClocks.eclipse,1979,true),shallowNight);
});

test('eclipse matches night sight, reaction, and leash via the actual world tick',()=>{
  function sense(clock,{y=208,gap,anchor=480,id='boar'}) {
    const g=createGame(undefined,'cat',spec);
    g.clock=clock;g.encounters=null;
    g.map={...g.map,ground:()=>208,baseAt:(_,v)=>v>=y?'stone':null};
    Object.assign(g.h,{x:480+gap,y,grounded:true});
    const m=creature(id,480,y,'valley',g);
    if(anchor!==480)m.perception={engaged:true,returning:false,lost:0,lastX:g.h.x,lastY:y,
      anchorX:anchor,anchorY:y,previousHP:m.hp};
    g.slimes=[m];
    tick(g,STEP,{right:true});
    const {visible,returning}=m.perception;
    return {visible,returning,windup:m.ai?.windup};
  }
  const results=scenario=>Object.fromEntries(Object.entries(eclipseClocks)
    .map(([phase,clock])=>[phase,sense(clock,scenario)]));
  for(const [scenario,check] of [
    [{gap:285},({night,day})=>{assert.ok(night.visible);assert.ok(!day.visible);}],
    [{gap:640,anchor:-160},({night,day})=>{assert.ok(!night.returning);assert.ok(day.returning);}],
    [{id:'cobra',gap:30},({night,day})=>{
      assert.ok(day.windup>0);
      assert.equal(night.windup,day.windup*.85);
    }],
    [{y:240,gap:285},({night,day})=>{assert.deepEqual(night,day);assert.ok(!night.visible);}],
  ]) {
    const states=results(scenario);
    check(states);
    assert.deepEqual(states.eclipse,states.night);
  }
});

test('an eclipse suppresses the existing desert sunlight bonus like ordinary night',()=>{
  const g=createGame(undefined,'cat',spec);
  g.map={...g.map,ground:()=>208,biomeAt:()=> 'desert'};
  Object.assign(g.h,{x:640,y:208});
  const cobra=creature('cobra',680,208,'desert',g);
  g.clock=eclipseClocks.day;
  assert.ok(inSun(g,cobra));
  for(const clock of [eclipseClocks.night,eclipseClocks.eclipse]) {
    g.clock=clock;
    assert.equal(inSun(g,cobra),false);
  }
});

test('effect signs have distinct overlay pixels and render only during their window',()=>{
  const draw=renderer(), colors=new Set();
  const g=createGame(undefined,'cat',spec);
  g.used=true;
  for(const [id,day] of Object.entries(days)) {
    const event=dailyRareEvent(spec.seed,day);
    g.clock=event.begins+15;
    const b=new Screen(512,288);
    drawRareSky(b,g,0);
    drawRareForeground(b,g,0);
    assert.ok(b.data.includes(c(event.color)),id);
    assert.ok(!colors.has(event.color));
    colors.add(event.color);
    if(id==='eclipse')assert.ok(b.data.includes(c('ffc881')));
    if(id==='bloodMoon')assert.ok(b.data.includes(c('df6269')));
    if(id==='aurora')assert.ok(b.data.includes(c('aff6d3')));
    if(id==='shower')assert.ok(b.data.includes(c('fff0c7')));
    assert.ok(draw(g,{mode:'play',px:-1,py:-1}).data.includes(c(event.color)),id);
    g.clock=event.ends;
    const after=new Screen();
    drawRareSky(after,g,0);
    drawRareForeground(after,g,0);
    assert.ok(after.data.every(pixel=>pixel===0),id);
  }
});

test('magic fog obscures distant terrain and highlights the existing unopened cache',()=>{
  const g=createGame(undefined,'cat',spec), event=dailyRareEvent(spec.seed,days.magicFog);
  const cache=g.scribe.tiles[2], cam=cache.x-419;
  g.clock=event.begins+1;
  Object.assign(g.h,{x:cam+250,y:g.map.ground(cam+250)});
  const b=new Screen(), base=c('24323f');
  b.data.fill(base);
  drawRareForeground(b,g,cam);
  const row=g.h.y-12;
  assert.notEqual(b.data[row*b.w+250],b.data[row*b.w+405]);
  assert.ok(b.data.includes(c('dbfaff')));
  assert.equal(g.scribe.read,false);
  assert.equal(g.scribe.opened,false);
  g.scribe.opened=true;
  b.data.fill(base);
  drawRareForeground(b,g,cam);
  assert.ok(!b.data.includes(c('dbfaff')));
});

test('celestial signs stay in view when the camera is above the valley',()=>{
  const g=createGame(undefined,'cat',spec);
  g.h.y=-580;
  for(const [id,color] of [['eclipse','ffc881'],['bloodMoon','df6269'],['aurora','aff6d3'],['shower','fff0c7']]) {
    g.clock=dailyRareEvent(spec.seed,days[id]).begins+15;
    const b=new Screen();
    b.offsetY=640;
    drawRareSky(b,g,0);
    assert.ok(b.data.includes(c(color)),id);
  }
});

test('aurora counts only the overlap of mana recovery with the event',()=>{
  const g=createGame(undefined,'cat',spec);
  const {begins,ends}=dailyRareEvent(spec.seed,days.aurora);
  for(const [t,expected] of [[begins,1],[begins+.5,1.5],[begins+1,2],[ends,2],[ends+.5,1.5],[ends+1,1]]) {
    g.clock=t;
    assert.equal(rareManaTime(g,1),expected);
  }
});

test('blood moon strengthens actual contact damage and the effect ends on dawn',()=>{
  const event=dailyRareEvent(115,8);
  function contact(clock) {
    const g=createGame();
    g.used=true;
    g.clock=clock;
    Object.assign(g.h,{x:390,y:208,grounded:true});
    g.slimes=[creature('slime',400,208,'valley',g)];
    for(let i=0;i<30 && g.h.hp===100;i++)tick(g,STEP,{left:i===0});
    return 100-g.h.hp;
  }
  const base=contact(event.ends);
  assert.ok(base>0);
  assert.ok(contact(event.begins+15)>base);
});

test('blood moon upgrades a single Mimic reward without changing coins or combat rolls',()=>{
  const event=dailyRareEvent(115,8);
  function victory(seed,clock,fangCount) {
    const g=createGame(), m=creature('mimic',390,208,'desert',g);
    g.combatSeed=seed;
    g.fangCount=fangCount;
    g.clock=clock;
    Object.assign(m,{hp:1,awake:true});
    g.slimes=[m];
    Object.assign(g.h,{x:348,y:208,grounded:true,face:1});
    for(let i=0;i<55 && m.hp;i++)tick(g,STEP,{slash:true});
    assert.equal(m.hp,0);
    return g;
  }
  let upgraded=0;
  for(let i=0;i<72;i++) {
    const seed=Math.imul(i,0x9e3779b9)>>>0;
    const g=victory(seed,event.begins+1,1), normal=victory(seed,event.ends,1);
    assert.equal(normal.coinDrops.length,1);
    assert.equal(g.coinDrops.length,1);
    const [drop]=g.coinDrops;
    assert.equal(drop.amount,normal.coinDrops[0].amount);
    assert.equal(g.combatSeed,normal.combatSeed);
    if(drop.treasure===normal.coinDrops[0].treasure){
      assert.deepEqual(drop,normal.coinDrops[0]);
      continue;
    }
    upgraded++;
    assert.equal(drop.treasure,'fangBlade');
    assert.ok(drop.fang.rarity>=2);
    assert.equal(drop.fang.instanceId,'fang:1');
    const loaded=roundTrip(g);
    assert.equal(loaded.fangCount,2);
    assert.equal(loaded.coinDrops.length,1);
    assert.deepEqual(loaded.coinDrops[0].fang,drop.fang);
  }
  assert.ok(upgraded>0);
});

test('blood moon preserves the next blade when below rare and keeps all six outcomes',()=>{
  const event=dailyRareEvent(115,8);
  const outcomes=new Set();
  let bonus=0;
  for(let i=0;i<12000;i++){
    const base={combatSeed:Math.imul(i,0x9e3779b9)>>>0,clock:event.ends,fangCount:i%7};
    const moon={...base,clock:event.begins+1};
    const a=mimicDrop(base,0,0),b=mimicDrop(moon,0,0);
    outcomes.add(b.treasure);
    assert.equal(base.combatSeed,moon.combatSeed);
    assert.equal(a.amount,b.amount);
    if(a.treasure!==b.treasure){
      bonus++;
      assert.ok(!a.fang && b.fang.rarity>=2);
      assert.equal(moon.fangCount,base.fangCount+1);
    }else{
      assert.deepEqual(b,a);
      assert.equal(moon.fangCount,base.fangCount);
    }
  }
  assert.equal(outcomes.size,6);
  assert.ok(Math.abs(bonus/12000-5/6*5/7/24)<.005,bonus);
});
