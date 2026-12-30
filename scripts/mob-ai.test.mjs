import test from 'node:test';
import assert from 'node:assert/strict';
import { biomeMobStats } from '../game/biome-creatures.js';
import { mobStats, tickMob, mobPose } from '../game/mob-ai.js';
import { createGrid } from '../game/grid.js';
import { blocked } from '../game/terrain.js';

function setup(id='hedgehog',baseAt=(x,y)=>y>=208?'stone':null) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,ground:()=>208,baseAt},
    h:{x:530,y:208,hp:6,shadow:0,face:1}};
  const s=mobStats[id];
  const m={id,x:500,y:s.fly?168:208,home:500,homeY:s.fly?168:208,hp:s.hp,respawn:0,hurt:0,freeze:0,knock:0,dir:1,phase:0,vy:0,heard:null};
  return {g,m};
}
function run(g,m,seconds,step=1/120) {
  let hits=0, warnings=0;
  for(let t=0;t<seconds-1e-8;t+=step) {
    g.t+=step;
    if(tickMob(g,m,step)) { hits++; m.didHit=true; }
    if(m.warning) warnings++;
    assert.equal(blocked(g,m.x,m.y,12,17),false,`${m.id} intersects terrain`);
  }
  return {hits,warnings};
}

test('29 approved species, heavy damage and cooldowns match the table',()=>{
  const original=Object.entries(mobStats).filter(([id])=>!Object.hasOwn(biomeMobStats,id));
  assert.equal(original.length,29);
  for(const [id,s] of original) {
    const heavy=['boar','crab','snail','mimic','scarab','ibex','golem'].includes(id);
    assert.equal(s.heavy,heavy,id);
    assert.equal(s.damage,id==='mimic'?1.75:heavy?2:1,id);
    assert.equal(s.cooldown,s.action==='spores' ? 1.8 : s.windup<=.4 ? .6 : s.windup>=.7 ? 1.5 : 1);
    assert.ok(s.windup>=.25 && s.windup<=1.6);
  }
  assert.equal(mobStats.amanita.hp,4);
});
test('all species update on supported terrain without embedded bodies',()=>{
  for(const id of Object.keys(mobStats)) {
    const {g,m}=setup(id); run(g,m,5);
    assert.ok(Number.isFinite(m.x)&&Number.isFinite(m.y));
    assert.ok(['idle','tell','attack','move'].includes(mobPose(m,g.t).state));
  }
});
test('tell precedes attack and a new attack resets didHit after cooldown',()=>{
  const {g,m}=setup('cobra');
  run(g,m,.5); assert.equal(m.warning,true); assert.equal(m.attacking,false);
  assert.equal(mobPose(m,g.t).state,'tell');
  const first=run(g,m,.15); assert.equal(first.hits,1);
  assert.equal(m.didHit,true);
  assert.equal(run(g,m,.5).hits,0);
  assert.equal(run(g,m,1.7).hits,1);
});
test('sound sources lead hunters without authorizing attacks through walls',()=>{
  const {g,m}=setup('boar',(x,y)=>y>=208||(x>=544&&x<560)?'stone':null);
  g.h.x=600; m.heard={x:590,until:20};
  const {hits,warnings}=run(g,m,3);
  assert.equal(hits,0); assert.equal(warnings,0); assert.ok(m.x<=532);
});
test('protected home, lit beacon and concealment prevent attacks',()=>{
  for(const kind of ['home','beacon','shadow','noclip']) {
    const {g,m}=setup('cobra');
    if(kind==='home') {g.h.x=260; m.x=290; m.home=290;}
    if(kind==='beacon') {g.lit=true;g.h.x=823;m.x=720;m.home=720;}
    if(kind==='shadow') g.h.shadow=1;
    if(kind==='noclip') g.noclip=true;
    const result=run(g,m,3); assert.equal(result.hits,0); assert.equal(result.warnings,0);
  }
});
test('airborne attacks cannot pass through a wall and jump bodies fall after support removal',()=>{
  const {g,m}=setup('wasp',(x,y)=>y>=208||(x>=544&&x<560)?'stone':null);
  g.h.x=600; run(g,m,4); assert.ok(m.x<=532);
  const ground=setup('frog'); ground.g.h.shadow=1;
  ground.g.map.baseAt=(x,y)=>y>=272?'stone':null;
  run(ground.g,ground.m,1); assert.equal(ground.m.y,272);
});
test('freeze suspends warning and hurt cancels an active attack',()=>{
  const {g,m}=setup('cobra'); run(g,m,.2);
  const clock=m.ai.time; m.freeze=.3; run(g,m,.2);
  assert.ok(Math.abs(m.ai.time-clock)<1e-8); assert.equal(m.attacking,false);
  m.freeze=0;run(g,m,.45);assert.equal(m.attacking,true);
  m.hurt=.2;run(g,m,.01);assert.equal(m.attacking,false);
});
test('jump attacks are harmless on ascent, and frame stalls preserve contacts',()=>{
  const {g,m}=setup('frog');run(g,m,.73); assert.equal(m.attacking,true);
  assert.ok(m.vy<0); assert.equal(tickMob(g,m,.02),false);
  const cobra=setup('cobra'); assert.equal(tickMob(cobra.g,cobra.m,.9),true);
});
test('ibex stops before an unsupported ledge',()=>{
  const {g,m}=setup('ibex',(x,y)=>y>=208&&x<544?'stone':null);
  g.h.x=540;run(g,m,2);assert.ok(m.x+12<544);
});
test('low sweeps prepare at hero height and return after the pass',()=>{
  for(const id of ['magpie','bat']) {
    const {g,m}=setup(id);
    let attack=false;
    for(let i=0;i<360;i++) {
      g.t+=1/120; tickMob(g,m,1/120);
      if(m.attacking) { attack=true;assert.ok(Math.abs(m.y-(g.h.y-8))<6);break; }
    }
    assert.equal(attack,true);
  }
});
test('active attack direction stays fixed and hearing expires',()=>{
  const {g,m}=setup('boar');run(g,m,1.05);assert.equal(m.attacking,true);
  const dir=m.ai.dir;g.h.x=m.x-30;run(g,m,.1);assert.equal(m.ai.dir,dir);
  const hunter=setup('golem');hunter.g.h.x=900;hunter.m.heard={x:550,until:.1};
  run(hunter.g,hunter.m,.2);assert.equal(hunter.m.heard,null);
});

const fungal=['amanita','snail','jelly','mantis','mole','puffball'];
function untilAttack(g,m) {
  for(let i=0;i<600;i++) {
    g.t+=1/120;
    const hit=tickMob(g,m,1/120);
    if(m.attacking) return hit;
  }
  assert.fail(`${m.id} never attacked`);
}
test('fungal species use the approved health, tells and distinct actions',()=>{
  const expected={amanita:[4,.6,'hop'],snail:[16,.9,'shell'],jelly:[4,.8,'tentacles'],
    mantis:[7,.6,'sickles'],mole:[4,.7,'uppercut'],puffball:[4,1,'spores']};
  for(const [id,row] of Object.entries(expected)) {
    const s=mobStats[id];assert.deepEqual([s.hp,s.windup,s.action],row);
    const {g,m}=setup(id);g.h.x=528;if(s.fly) m.y=m.homeY=160;
    const result=run(g,m,4);assert.ok(result.warnings>0,id);assert.ok(result.hits>0,id);
  }
});
test('amanita hops vertically with one-block drift and only hits while descending',()=>{
  const {g,m}=setup('amanita');g.h.x=528;
  assert.equal(untilAttack(g,m),false);
  assert.equal(m.x,500);assert.ok(m.vy<0);
  assert.equal(run(g,m,.3).hits,0);assert.ok(m.y<208);
  assert.equal(run(g,m,.35).hits,1);
  assert.ok(m.x<=516.01);assert.ok(m.y<=208);
  run(g,m,.1);assert.equal(m.y,208);assert.equal(m.ai.state,'recover');
});
test('snail gives a short shell push and the heavy recovery window',()=>{
  const {g,m}=setup('snail');g.h.x=528;untilAttack(g,m);
  const start=m.x;assert.equal(run(g,m,.11).hits,1);
  assert.ok(m.x-start<=16.01);assert.equal(m.ai.state,'recover');
  run(g,m,1.4);assert.equal(m.ai.state,'recover');
  assert.equal(mobStats.snail.damage,2);
});
test('jelly lowers three-block threads while its body stays above the hero',()=>{
  const {g,m}=setup('jelly');m.y=m.homeY=160;g.h.x=528;
  assert.equal(untilAttack(g,m),true);assert.ok(Math.abs(m.x-g.h.x)<=14);
  const body={x:m.x,y:m.y};m.didHit=true;run(g,m,.15);
  assert.equal(m.x,body.x);assert.equal(m.y,body.y);
  const side=setup('jelly');side.m.y=side.m.homeY=160;
  untilAttack(side.g,side.m);side.g.h.x=side.m.x+20;
  assert.equal(run(side.g,side.m,.1).hits,0);
  side.g.h.x=side.m.x;side.g.h.y=side.m.y+82;
  assert.equal(run(side.g,side.m,.1).hits,0);
});
test('mantis waits in ambush then lunges at most three blocks in a fixed direction',()=>{
  const {g,m}=setup('mantis');g.h.x=580;
  assert.deepEqual(run(g,m,1),{hits:0,warnings:0});assert.equal(m.x,500);
  g.h.x=540;untilAttack(g,m);const start=m.x,dir=m.ai.dir;
  assert.equal(run(g,m,.16).hits,1);g.h.x=m.x-30;
  run(g,m,.14);assert.equal(m.ai.dir,dir);assert.ok(m.x-start<=48.01);
});
test('mole follows sound on the surface and strikes upward only near its snout',()=>{
  const {g,m}=setup('mole');g.h.x=900;m.heard={x:550,until:20};
  assert.equal(run(g,m,.3).hits,0);assert.ok(m.x>500);assert.equal(m.y,208);
  g.h.x=m.x+12;untilAttack(g,m);const x=m.x;
  g.h.x=x-20;assert.equal(run(g,m,.05).hits,0);
  g.h.x=x+12;g.h.y=196;assert.equal(run(g,m,.05).hits,1);
  assert.equal(m.x,x);assert.equal(m.y,208);
});
test('puffball radial pulse hits only once, independent of the lingering spore effect',()=>{
  for(const offset of [-28,28]) {
    const {g,m}=setup('puffball');g.h.x=m.x+offset;
    assert.equal(untilAttack(g,m),true);m.didHit=true;
    assert.equal(run(g,m,.25).hits,0);
  }
  const {g,m}=setup('puffball');run(g,m,.9);g.h.x=550;
  assert.equal(untilAttack(g,m),false);
  g.h.x=510;assert.equal(run(g,m,.2).hits,0);
  assert.equal(m.x,500);assert.equal(m.y,208);
});
test('fungal attacks respect cover, concealment, freeze and species vulnerability',()=>{
  for(const id of fungal) {
    const wall=setup(id,(x,y)=>y>=208||(x>=544&&x<560)?'stone':null);
    wall.g.h.x=580;const hidden=run(wall.g,wall.m,2);
    assert.equal(hidden.hits,0,id);assert.equal(hidden.warnings,0,id);
    const {g,m}=setup(id);g.h.shadow=1;
    assert.deepEqual(run(g,m,.2),{hits:0,warnings:0});
    g.h.shadow=0;
    for(let i=0;i<600&&!m.warning;i++) run(g,m,1/120);
    assert.equal(m.warning,true,id);
    const elapsed=m.ai.time;m.freeze=.2;run(g,m,.1);
    assert.equal(m.ai.time,elapsed,id);m.freeze=0;m.hurt=.2;run(g,m,.01);
    assert.equal(m.ai.state,['snail','mantis'].includes(id)?'warning':'recover',id);
  }
});

test('new ground and flying mobs patrol both directions within nine blocks of home',()=>{
  for(const id of ['hedgehog','golem','wasp']) {
    const {g,m}=setup(id);g.h.x=1800;m.patrolDir=1;
    let min=m.x,max=m.x,left=false,right=false;
    for(let i=0;i<2400;i++) {
      run(g,m,1/120);min=Math.min(min,m.x);max=Math.max(max,m.x);
      left ||= m.patrolDir===-1;right ||= m.patrolDir===1;
      assert.equal(m.ai.state,'idle');assert.equal(m.warning,false);
      assert.ok(Math.abs(m.x-m.home)<=9*16+.001);
    }
    assert.ok(left&&right,id);assert.ok(max>m.home+130,id);assert.ok(min<m.home-10,id);
    assert.equal(m.y,m.homeY,id);
  }
});
test('patrol ignores the unseen hero position and preserves legacy stationary mobs',()=>{
  for(const id of ['hedgehog','wasp']) {
    const a=setup(id),b=setup(id);a.g.h.x=1800;b.g.h.x=-800;
    a.m.patrolDir=b.m.patrolDir=-1;
    run(a.g,a.m,2);run(b.g,b.m,2);
    assert.equal(a.m.x,b.m.x,id);assert.equal(a.m.y,b.m.y,id);
    const legacy=setup(id);legacy.g.h.x=1800;run(legacy.g,legacy.m,2);
    assert.equal(legacy.m.x,legacy.m.home,id);
  }
});
test('patrol reverses at walls, ledges and map boundaries without falling',()=>{
  const cases=[
    setup('hedgehog',(x,y)=>y>=208||(x>=544&&y>=160)?'stone':null),
    setup('wasp',(x,y)=>y>=208||x>=544?'stone':null),
    setup('hedgehog',(x,y)=>y>=208&&x<544?'stone':null),
    setup('hedgehog'),
  ];
  cases[3].g.map.east=544;
  for(const {g,m} of cases) {
    g.h.x=1800;m.patrolDir=1;
    let reversed=false;
    for(let i=0;i<240;i++) {
      run(g,m,1/120);reversed ||= m.patrolDir===-1;
      assert.ok(m.x<=532+.001);assert.equal(m.y,m.homeY);
    }
    assert.equal(reversed,true,m.id);assert.ok(m.x<500);
  }
});
test('home protection works from negative coordinates without protecting the whole west',()=>{
  for(const side of [-1,1]) {
    const {g,m}=setup();g.h.x=1800;
    m.x=m.home=side<0?-40:310;m.patrolDir=-side;
    run(g,m,2);
    assert.equal(m.patrolDir,side);
    assert.ok(side<0?m.x<-12:m.x>282);
  }
  const {g,m}=setup('cobra');m.x=m.home=-100;g.h.x=-70;
  assert.ok(run(g,m,1).hits>0);
  m.x=m.home=-30;g.h.x=5;m.ai=null;
  assert.deepEqual(run(g,m,2),{hits:0,warnings:0});
});
test('patrol keeps ambushes still, sound pursuit active and return tether authoritative',()=>{
  for(const id of ['stump','leech','mantis','mimic']) {
    const {g,m}=setup(id);g.h.x=1800;m.patrolDir=1;run(g,m,2);
    assert.equal(m.x,m.home,id);assert.equal(m.patrolDir,1,id);
  }
  const {g,m}=setup('boar');g.h.x=1800;m.patrolDir=-1;m.heard={x:550,until:20};
  run(g,m,.5);assert.ok(m.x>500);assert.equal(m.patrolDir,-1);
  m.x=1100;run(g,m,.1);assert.equal(m.ai.state,'return');assert.ok(m.x<1100);
  run(g,m,24);assert.ok(m.x<m.home+9*16);
});
test('detecting a hero interrupts patrol for the normal warning and attack',()=>{
  const {g,m}=setup('cobra');g.h.x=1800;m.patrolDir=-1;run(g,m,.5);
  g.h.x=m.x+28;assert.equal(run(g,m,.1).warnings>0,true);
  assert.equal(m.dir,1);assert.equal(m.patrolDir,-1);
  assert.equal(run(g,m,.6).hits,1);
});
test('patrol turns before a lit beacon and can traverse a supported single-block step',()=>{
  const beacon=setup('wasp');beacon.g.lit=true;beacon.g.h.x=1800;
  beacon.m.x=beacon.m.home=700;beacon.m.patrolDir=1;
  let turned=false;
  for(let i=0;i<240;i++) {
    run(beacon.g,beacon.m,1/120);turned ||= beacon.m.patrolDir===-1;
    assert.ok(beacon.m.x<=729);
  }
  assert.equal(turned,true);
  const stairs=setup('hedgehog',(x,y)=>y>=(x>=544?192:208)?'stone':null);
  stairs.g.h.x=1800;stairs.m.patrolDir=1;run(stairs.g,stairs.m,2);
  assert.ok(stairs.m.x>560);assert.equal(stairs.m.y,192);
});
test('return finishes before an unseen mob resumes its stored patrol',()=>{
  const {g,m}=setup('hedgehog');g.h.x=1800;m.patrolDir=-1;m.x=900;
  run(g,m,.1);assert.equal(m.ai.state,'return');assert.equal(m.patrolDir,-1);
  let resumed=false;
  for(let i=0;i<1800;i++) {
    run(g,m,1/120);
    if(m.ai.state==='idle' && m.x<500) {resumed=true;break;}
  }
  assert.equal(resumed,true);assert.equal(m.patrolDir,-1);
});
