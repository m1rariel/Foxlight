import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP,snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {tickMob,mobStats,mobPose} from '../game/mob-ai.js';
import {shellDamage} from '../game/mob-tactics.js';

function scene(id,gap=100){
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null};
  const m=creature(id,500,mobStats[id].fly?160:208,'valley');
  g.slimes=[m];
  Object.assign(g.h,{x:500+gap,y:208,face:-1,grounded:true});
  const run=(n,dx=0)=>{
    let hits=0;
    for(let i=0;i<n;i++){
      g.h.x+=dx;
      g.t+=STEP;
      if(tickMob(g,m,STEP))hits++;
    }
    return hits;
  };
  return {g,h:g.h,m,run};
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);

test('Standing still invites a longer charge. Crossing behind during the tell avoids it',()=>{
  const idle=scene('boar',90),away=scene('boar',90);
  idle.run(28);away.run(28,.5);
  assert.ok(idle.m.warning && idle.h.x-idle.m.x>48);
  assert.ok(!away.m.warning && away.m.x>idle.m.x);
  const target=idle.m.ai.targetX;
  idle.h.x=450;
  assert.equal(idle.run(160),0);
  assert.equal(idle.m.ai.targetX,target);
  assert.ok(idle.m.x>target);
});

test('Four pursuit cadences and a committed rush track hero speed and stride',()=>{
  for(const [id,dx,speed,rate] of [['golem',0,.55,.75],['hedgehog',0,.85,1],
    ['hound',0,1.08,1.3],['hound',.6,1.25,1.55]]){
    const {m,run}=scene(id,145);
    run(1);
    const x=m.x,t=mobPose(m,0).seconds;
    run(12,dx);
    close((m.x-x)/14,speed);
    close((mobPose(m,0).seconds-t)*15/12*41/14,rate);
  }
  const {m,run}=scene('boar',38);
  run(125);
  const x=m.x,t=mobPose(m,0).seconds;
  run(12);
  close((m.x-x)/14,1.8);
  close((mobPose(m,0).seconds-t)*24/12*41/14,2);
});

test('A visible run leads the dive; a late reversal cannot redirect it',()=>{
  const {h,m,run}=scene('vulture',65);
  run(2,.35);
  h.action={tool:0}; // The vulture takes the opening while the hero is busy.
  for(let i=0;i<110&&!m.warning;i++)run(1,.35);
  assert.ok(m.warning);
  close(m.ai.targetX-h.x,.35*120*.16);
  const x=m.ai.targetX;
  run(100,-.6);
  assert.ok(m.attacking && m.ai.vx>0);
  close(m.ai.targetX,x);
});

test('A wasp aims above the second visible takeoff but not the first',()=>{
  for(const repeat of [false,true]){
    const {m,h,run}=scene('wasp',85);
    run(1);
    if(repeat){ h.grounded=false; h.y-=2; run(1); h.grounded=true; h.y+=2; run(1); }
    for(let i=0;i<100 && h.x-m.x>50;i++)run(1);
    h.grounded=false;
    for(let i=0;i<5&&!m.warning;i++){h.y-=1;run(1);}
    assert.ok(m.warning);
    close(m.ai.targetY,h.y-8-(repeat?14.4:0));
  }
});

test('Sword series prompts a shell, then a punishable opening. A single swing is insufficient',()=>{
  const {g,h,m}=scene('crab',30);
  for(let i=0;i<160 && m.ai?.state!=='shell';i++)tick(g,STEP,{slash:true});
  assert.equal(m.ai.state,'shell');
  assert.equal(m.hp,m.maxHp-6);
  for(let i=0;i<120 && m.ai.state==='shell';i++)tick(g,STEP,{slash:true});
  assert.equal(m.ai.state,'opening');
  assert.equal(m.hp,m.maxHp-7);
  assert.equal(m.shellRemainder,20);
  for(let i=0;i<90 && m.hp===m.maxHp-7;i++)tick(g,STEP,{slash:true});
  // Opening removes directional armor. Slash resistance still applies:
  // Scaled sword contacts preserve the slash and shell fractional remainders.
  assert.equal(m.hp,m.maxHp-18);
  assert.equal(m.damageRemainders.slash,0);
  assert.equal(m.shellRemainder,20);
  assert.equal(m.armorRemainder,-40);
  assert.equal(m.ai.state,'opening');
  assert.equal(h.hp,100);
  const shell={ai:{state:'shell'}};
  let loss=0;
  for(let i=0;i<20;i++)loss+=shellDamage(shell,1);
  assert.equal(loss,3);
});

test('Wounded birds withdraw, the hermit defends, and a leopard rages only below 30%',()=>{
  for(const id of ['magpie','vulture']){
    const {m,run}=scene(id,85);m.hp=1;run(12);
    assert.ok(m.x<500 && m.y<160 && !m.warning);
  }
  const crab=scene('crab');crab.m.hp=2;crab.run(1);
  assert.equal(crab.m.ai.state,'shell');
  const cat=scene('leopard',145);cat.m.hp=cat.m.maxHp/3;cat.run(12);
  close(cat.m.x-500,14*1.08);
  cat.m.hp=cat.m.maxHp*.2;const x=cat.m.x;cat.run(12);
  close(cat.m.x-x,14*1.25);
});

test('Quick, ordinary, heavy and special moves have measured tell and recovery times',()=>{
  for(const [id,wind,cool] of [['wasp',.4,.6],['cobra',.6,1],['boar',1,1.5],['puffball',1,1.8]]){
    const {m,run}=scene(id,28);
    const durations={};
    for(let i=0;i<550;i++){
      run(1);
      const state=m.ai.state;
      if(durations.recover && state!=='recover')break;
      durations[state]=(durations[state]||0)+STEP;
    }
    assert.ok(Math.abs(durations.warning-wind)<=STEP+1e-8,id);
    assert.ok(Math.abs(durations.recover-cool)<=STEP+1e-8,id);
  }
});

test('A second fight does not inherit the last fight’s sword pattern',()=>{
  const {m,h,g,run}=scene('cobra',60);
  h.action={tool:0};run(1);h.action={tool:0};run(1);
  assert.equal(m.ai.state,'evade');
  const x=m.x;run(14);assert.ok(m.x<x);
  h.action=null;h.shadow=20;run(750);
  assert.equal(m.observation,null);
  h.shadow=0;h.x=m.x+30;h.action={tool:0};run(1);
  assert.equal(m.observation.flurry,false);
  assert.equal(m.ai.state,'warning');
  assert.ok(!JSON.stringify(snapshot(g)).includes('observation'));
});

test('Reload keeps shell damage but discards the observed sequence and pending move',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:302082});
  const m=creature('crab',1664,176,'jungle');
  g.slimes=[m];
  Object.assign(g.h,{x:1634,y:176,face:1});
  for(let i=0;i<150 && !m.shellRemainder;i++)tick(g,STEP,{slash:true});
  assert.equal(m.shellRemainder,20);
  assert.ok(m.observation.flurry);
  const save=JSON.parse(JSON.stringify(snapshot(g)));
  const reload=()=>createGame(save).slimes.find(v=>v.id==='crab');
  const next=reload();
  assert.equal(next.shellRemainder,20);
  assert.equal(next.hp,next.maxHp-7);
  assert.ok(!next.observation && !next.ai);
  save.encounters.live.find(v=>v.id==='crab').shellRemainder=150;
  assert.equal(reload().shellRemainder,undefined);
});

test('Lost sight cancels a wasp tell before its first sting without corrupting flight',()=>{
  const {m,h,run}=scene('wasp',35);
  run(5); assert.ok(m.warning);
  h.shadow=1;
  assert.equal(run(120),0);
  assert.ok(Number.isFinite(m.x+m.y) && !m.attacking);
});
