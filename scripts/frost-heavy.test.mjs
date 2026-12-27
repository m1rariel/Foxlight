import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { tickMob } from '../game/mob-ai.js';
import { heavyDamage, heavyContact, drawHeavy } from '../game/frost-heavy.js';
import { blocked } from '../game/terrain.js';
import { strikePoise, tickPoise } from '../game/poise.js';
import { mobStats } from '../game/mob-ai.js';
import { tickShots } from '../game/jungle-shots.js';
import { renderer } from '../game/render.js';
import { viewport } from '../game/viewport.js';
import { c } from '../game/art.js';

function scene(id='ibex',gap=110,ice=false) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,biomeAt:()=>ice?'frost':'valley',baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,620,208,'frost');m.dir=1;g.slimes=[m];
  Object.assign(g.h,{x:620+gap,y:208,grounded:true,face:-1});
  const step=()=>{g.t+=STEP;return tickMob(g,m,STEP);};
  function until(fn,limit=2000) {
    for(let i=0;i<limit;i++){const hit=step();assert.ok(!blocked(g,m.x,m.y,12,17));if(fn(hit))return;}
    assert.fail(`${id}: ${m.ai?.state}/${m.ai?.heavyMove}; mob ${m.x},${m.y}, hero ${g.h.x},${g.h.y}`);
  }
  return {g,m,h:g.h,step,until};
}
const ink={line(){},r(){},oval(){},star(){}};

test('ibex hoof warning commits a five-to-nine-cell run, then brakes longer on ice',()=>{
  const distances=[];
  for(const ice of [false,true]) {
    const {g,m,until,step}=scene('ibex',110,ice);
    until(()=>m.warning);assert.equal(m.ai.heavyMove,'charge');
    assert.ok(m.ai.heavyDistance>=80 && m.ai.heavyDistance<=144);
    let marks=0;drawHeavy({...ink,r(){marks++;}},m,m.x,m.y,0,g);assert.ok(marks);
    const x=m.x;until(()=>m.ai.state==='recover');
    assert.ok(Math.abs(m.x-x)>=80 && Math.abs(m.x-x)<=144+.01);
    const stop=m.x;
    for(let i=0;i<110 && m.ai.heavyBrake;i++)step();
    distances.push(m.x-stop);
    assert.equal(m.ai.heavyBrake,0);
  }
  assert.ok(distances[1]>distances[0]*2,JSON.stringify(distances));
});

test('a wall stuns a committed charge, while a wounded ibex signals exactly one repeat',()=>{
  const wall=scene();wall.until(()=>wall.m.attacking);
  const boundary=wall.m.x+40;
  wall.g.map.baseAt=(x,y)=>y>=208 || (x>=boundary && x<boundary+16)?'stone':null;
  wall.until(()=>wall.m.stun>0);assert.ok(!wall.m.attacking);assert.equal(wall.m.ai.heavyBrake,0);
  const hurt=scene();hurt.m.hp=1;hurt.until(()=>hurt.m.warning);
  hurt.until(()=>hurt.m.ai.state==='recover');
  hurt.h.x=hurt.m.x+100;
  hurt.until(()=>hurt.m.warning);
  assert.equal(hurt.m.ai.heavyMove,'charge');assert.equal(hurt.m.ai.heavyRepeat,false);
  assert.ok(hurt.m.ai.time<hurt.m.ai.windup);
});

test('horns cover the front and rear hooves cover the back, with clear warning and escape',()=>{
  for(const [gap,kind] of [[30,'horn'],[-30,'kick']]) {
    const {g,m,h,until,step}=scene('ibex',gap);
    until(()=>m.warning);assert.equal(m.ai.heavyMove,kind);
    let lines=0;drawHeavy({...ink,line(){lines++;}},m,m.x,m.y,0,g);assert.ok(lines);
    until(()=>m.attacking);assert.ok(step());
    h.x=m.x+(kind==='kick'?60:-60);assert.equal(step(),false);
    assert.equal(heavyContact(g,m),false);
  }
});

test('ibex crosses a small fissure with real shared jumping physics',()=>{
  const {g,m,h,until}=scene('ibex',120);
  g.map.baseAt=(x,y)=>y>=208 && !(x>=640 && x<672)?'stone':null;
  h.x=740;
  until(()=>m.x>686 && m.grounded,3000);
  assert.equal(m.y,208);
});

test('golem warns separately for ground wave, arc throw and slow sweeping fist',()=>{
  for(const [gap,cycle,kind] of [[38,0,'slam'],[110,0,'rock'],[38,1,'sweep']]) {
    const {g,m,h,until,step}=scene('golem',gap);
    m.ai={state:'idle',time:0,heavyCycle:cycle};
    until(()=>m.warning);assert.equal(m.ai.heavyMove,kind);
    let marks=0;drawHeavy({line(){marks++;},r(){marks++;},oval(){marks++;},star(){marks++;}},m,m.x,m.y,0,g);assert.ok(marks);
    const before=JSON.stringify(snapshot(g).grid);
    until(()=>m.attacking);
    if(kind==='rock') {
      assert.equal(g.enemyShots.length,1);assert.equal(g.enemyShots[0].kind,'rock');
      assert.ok(g.enemyShots[0].gravity>0);assert.ok(g.enemyShots[0].vy<0);
      let hits=0;tickShots(g,.75,()=>hits++);assert.equal(hits,1);
    } else {
      let hit=false;until(value=>{hit||=value;return m.ai.state==='recover';});assert.ok(hit);
    }
    assert.equal(JSON.stringify(snapshot(g).grid),before);
    if(kind==='sweep') {h.x=m.x-60;assert.equal(step(),false);}
  }
});

test('ground wave is stopped by cover and a gap, never edits blocks, jump clears its height',()=>{
  for(const mode of ['jump','wall','gap']) {
    const {g,m,h,until,step}=scene('golem',38);
    until(()=>m.warning);until(()=>m.attacking);
    h.x=m.x+70;
    const edge=m.x+27;
    if(mode==='jump') h.y=160;
    else g.map.baseAt=(x,y)=>mode==='wall'?(y>=208 || x>=edge && x<edge+16?'stone':null):
      y>=208 && !(x>=edge && x<edge+32)?'stone':null;
    let hit=false;for(let i=0;i<90;i++)hit||=step();
    assert.equal(hit,false,mode);
    if(mode!=='jump')assert.ok(m.ai.heavyWaveStopped);
  }
});

test('golem plates carry half damage, poise break exposes a double-damage core only during stun',()=>{
  const {g,m}=scene('golem',38);
  assert.deepEqual([heavyDamage(m,1),heavyDamage(m,1)],[0,1]);
  assert.equal(heavyDamage(m,4),2);
  for(let i=0;i<5;i++)strikePoise(m,mobStats.golem);
  assert.equal(m.stun,.5);assert.equal(heavyDamage(m,2),4);
  let core=0;drawHeavy({...ink,star(){core++;}},m,m.x,m.y,0,g);assert.ok(core);
  tickPoise(m,.5,1);assert.equal(heavyDamage(m,2),1);
});

test('pack reservations, concealment, freeze and stun suppress heavy attacks',()=>{
  for(const id of ['ibex','golem']) {
    const {m,g,step,until}=scene(id,id==='ibex'?110:38);
    m.pack={canAttack:false,x:m.x,y:m.y};
    for(let i=0;i<90;i++){step();assert.ok(!m.warning && !m.attacking);}
    m.pack=null;until(()=>m.warning);
    const time=m.ai.time;m.freeze=.3;step();assert.equal(m.ai.time,time);assert.ok(!m.warning && !m.attacking);
    m.freeze=0;m.stun=.3;step();assert.ok(!m.warning && !m.attacking);
    assert.equal(g.h.hp,100);
  }
});

test('ordinary movement input escapes a signalled charge without dash or debug movement',()=>{
  const {g,m,h}=scene('ibex',110);
  for(let i=0;i<240 && !m.warning;i++)tick(g,STEP);
  assert.equal(m.ai.heavyMove,'charge');
  const hp=h.hp;
  for(let i=0;i<160 && m.ai.state!=='recover';i++)tick(g,STEP,{right:true});
  assert.equal(h.hp,hp);
});


test('a real horn hit launches the hero and locked rock aim permits an ordinary running escape',()=>{
  const horns=scene('ibex',30);let launched=false;
  for(let i=0;i<240 && horns.h.hp===100;i++) {
    tick(horns.g,STEP);
    if(horns.h.hp<100) launched=horns.h.vy<-150 && !horns.h.grounded;
  }
  assert.ok(launched);
  for(const escape of [false,true]) {
    const {g,m,h}=scene('golem',110);
    for(let i=0;i<240 && !m.warning;i++)tick(g,STEP);
    assert.equal(m.ai.heavyMove,'rock');
    const target=m.ai.targetX;
    for(let i=0;i<240;i++)tick(g,STEP,{right:escape});
    assert.equal(h.hp===100,escape);
    if(escape)assert.ok(h.x>target+80);
  }
});

test('reload preserves golem armour remainder but not a pending attack or exposed core',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  const x=-6000,m=creature('golem',x,g.map.ground(x),'frost');g.slimes=[m];
  m.ai={state:'warning',heavyMove:'rock'};heavyDamage(m,1);m.stun=.3;
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g)))).slimes.find(m=>m.id==='golem');
  assert.ok(next);assert.equal(next.shellRemainder,50);assert.equal(next.ai,undefined);
  assert.ok(!next.stun);assert.equal(heavyDamage(next,1),1);
});

test('ordinary controls escape the horn, rear kick, ground wave and wide sweep after their signals',()=>{
  for(const [id,gap,cycle,kind] of [['ibex',30,0,'horn'],['ibex',-30,0,'kick'],['golem',38,0,'slam'],['golem',38,1,'sweep']]) {
    const {g,m,h}=scene(id,gap);
    m.ai={state:'idle',time:0,heavyCycle:cycle};
    for(let i=0;i<240 && !m.warning;i++)tick(g,STEP);
    assert.equal(m.ai.heavyMove,kind);
    for(let i=0;i<240 && m.ai.state!=='recover';i++)
      tick(g,STEP,kind==='slam'?{jump:i>=95 && i<100}:{left:gap<0,right:gap>0});
    assert.equal(m.ai.state,'recover');assert.equal(h.hp,100,kind);
  }
});

test('loss of sight cancels preparation and a heard mining location guides an unseen golem without attacking',()=>{
  for(const id of ['ibex','golem']) {
    const {m,h,until,step}=scene(id,id==='ibex'?110:38);
    until(()=>m.warning);h.shadow=3;step();
    assert.ok(!m.warning && !m.attacking);assert.ok(!m.ai.heavyRepeat);
  }
  const {m,h,step}=scene('golem',200);
  h.shadow=10;m.heard={x:700,y:208,until:10};
  const x=m.x;for(let i=0;i<60;i++)step();
  assert.ok(m.x>x);assert.ok(!m.warning && !m.attacking);
});


test('shared renderer paints the exposed golem core during actual poise stun',()=>{
  const g=createGame(),draw=renderer();
  const m=creature('golem',g.h.x+70,208,'frost');g.slimes=[m];
  const view=viewport(g),x=Math.round(m.x-view.x),y=Math.round(m.y-13-view.y);
  const before=draw(g,{mode:'play'}).data.slice();
  for(let i=0;i<5;i++)strikePoise(m,mobStats.golem);
  assert.ok(m.stun>0);
  const frame=draw(g,{mode:'play'});
  assert.equal(frame.data[y*frame.w+x],c('ffffff'));
  assert.notEqual(before[y*frame.w+x],frame.data[y*frame.w+x]);
});
