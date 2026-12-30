import test from 'node:test';
import assert from 'node:assert/strict';
import { tickMob, mobStats } from '../game/mob-ai.js';
import { createGrid } from '../game/grid.js';
import { blocked } from '../game/terrain.js';
import { forestContact, forestDamage, drawForest } from '../game/valley-forest.js';
import { Screen } from '../game/art.js';
import { strikePoise, poiseLimit } from '../game/poise.js';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';

function scene(id='boar',gap=30) {
  const g={t:0,lit:false,noclip:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null},
  h:{x:500+gap,y:208,hp:100,face:-1,grounded:true}};
  const m={id,x:500,y:208,home:500,homeY:208,hp:mobStats[id].hp,dir:1,vy:0,respawn:0};
  const step=(dt=1/120)=>{g.t+=dt;const hit=tickMob(g,m,dt);if(hit)m.didHit=true;return hit;};
  const until=(f,max=2000)=>{for(let i=0;i<max;i++){const hit=step();if(f(hit))return;}assert.fail('condition not reached: '+JSON.stringify(m.ai));};
  return {g,m,step,until};
}

test('boar initial charge keeps its tell, committed direction and rush pace',()=>{
  const {g,m,step,until}=scene();
  until(()=>m.warning);
  assert.equal(m.ai.move,'charge');assert.equal(m.ai.windup,1);
  const dir=m.ai.dir;g.h.x=450;
  until(()=>m.attacking);
  const x=m.x;for(let i=0;i<12;i++)assert.equal(step(),false);
  assert.equal(m.ai.dir,dir);assert.ok(Math.abs(m.x-x-25.2)<1e-6);
  assert.equal(poiseLimit(m,mobStats.boar),6);
});

test('boar poise is six only during charge tells and attacks, five for tusks and toss',()=>{
  for(const [move,gap,y,limit] of [['charge',30,208,6],['tusks',18,208,5],['uppercut',18,176,5]]) {
    const {g,m,until}=scene('boar',gap);g.h.y=y;
    until(()=>m.warning);assert.equal(m.ai.move,move);assert.equal(poiseLimit(m,mobStats.boar),limit);
    until(()=>m.attacking);assert.equal(poiseLimit(m,mobStats.boar),limit);
    until(()=>m.ai.state==='recover');assert.equal(poiseLimit(m,mobStats.boar),5);
  }
});

test('heavy ice pursuit transfers walking momentum into the attack tell',()=>{
  const {g,m,step}=scene('boar',145);g.map.biomeAt=()=> 'frost';
  let previousVelocity=0;
  for(let i=0;i<600&&!m.warning;i++) {previousVelocity=m.ai?.walkVx||0;step();}
  assert.equal(m.warning,true);assert.ok(previousVelocity>0);
  assert.equal(m.ai.walkVx,0);
  assert.ok(Math.abs(m.ai.slide-(previousVelocity-320/120))<1e-6);
  const x=m.x;step();assert.ok(m.x>x);assert.equal(m.attacking,false);
});

test('completed charge slides on ice and slows during recovery, ordinary ground does not',()=>{
  for(const ice of [true,false]) {
    const {g,m,step,until}=scene();if(ice)g.map.biomeAt=()=> 'frost';
    until(()=>m.warning);g.h.x=450;
    until(()=>m.ai.state==='recover');
    const x=m.x,slide=m.ai.slide||0;
    if(ice)assert.ok(Math.abs(slide-(252*.6-320/120))<1e-6);
    else assert.equal(slide,0);
    for(let i=0;i<12;i++)step();
    if(ice){assert.ok(m.x>x);assert.ok(m.ai.slide>0&&m.ai.slide<slide);}
    else assert.equal(m.x,x);
  }
});

test('charge hitting a wall on ice has no sliding momentum after wall stun',()=>{
  const {g,m,until}=scene();g.map.biomeAt=()=> 'frost';
  until(()=>m.attacking);
  g.map.baseAt=(x,y)=>y>=208 || (x>=544 && x<560)?'stone':null;
  until(()=>m.stun>0);
  assert.equal(m.ai.slide,0);assert.equal(m.ai.state,'recover');
});

test('close boar cycles tusks and upward toss, both have avoidable tells',()=>{
  const {g,m,until}=scene('boar',18);
  until(()=>m.warning);assert.equal(m.ai.move,'tusks');
  until(hit=>hit);assert.equal(m.ai.move,'tusks');
  until(()=>m.ai?.state==='idle');
  until(hit=>hit);assert.equal(m.ai.move,'tusks');
  until(()=>m.ai?.state==='idle');
  until(()=>m.warning);assert.equal(m.ai.move,'uppercut');assert.equal(m.ai.windup,.7);
  const target=m.ai.targetX;g.h.x=m.x-40;
  until(()=>m.attacking);assert.equal(m.ai.targetX,target);
  assert.equal(forestContact(g,m,mobStats.boar),false);
  g.h.x=m.x+18;assert.equal(forestContact(g,m,mobStats.boar),true);
});

test('boar can prepare its upward toss against a visible airborne target',()=>{
  const {g,m,until}=scene('boar',18);g.h.y=176;g.h.grounded=false;
  until(()=>m.warning);assert.equal(m.ai.move,'uppercut');assert.equal(m.ai.windup,.7);
  until(()=>m.attacking);assert.equal(forestContact(g,m,mobStats.boar),true);
});

test('real uppercut damage tosses the hero upward without charge stun',()=>{
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null};
  const m=creature('boar',500,208,'valley');g.slimes=[m];
  Object.assign(g.h,{x:518,y:176,vy:0,face:-1,grounded:false,hp:100});
  for(let i=0;i<180 && g.h.hp===100;i++)tick(g,STEP,{});
  assert.equal(m.ai.move,'uppercut');assert.ok(g.h.hp<100);
  assert.equal(g.h.vy,-220);assert.equal(g.h.grounded,false);assert.equal(g.h.stun,0);
});

test('wounded boar turns once with a second tell; 30% does not enable double charge',()=>{
  for(const hp of [1,mobStats.boar.hp*.3]) {
    const {g,m,until}=scene();m.hp=hp;
    until(()=>m.attacking);
    const dir=m.ai.dir;
    // Moving behind is a response to the first tell, not input read by launch.
    g.h.x=500;
    if(hp===1) {
      until(()=>m.warning);
      assert.equal(m.ai.move,'charge');assert.equal(m.ai.dir,-dir);
      assert.equal(m.ai.doubleCharge,0);assert.equal(m.ai.windup,.55);
      until(()=>m.attacking);
      until(()=>m.ai.state==='recover');
      assert.equal(m.ai.forestAttacks,2);
    } else {
      until(()=>m.ai.state==='recover');assert.equal(m.ai.forestAttacks,1);
    }
  }
});

test('charge wall impact stuns without terrain edits or erasing recovery state',()=>{
  const {g,m,until}=scene();
  until(()=>m.attacking);
  g.map.baseAt=(x,y)=>y>=208 || (x>=544 && x<560)?'stone':null;
  const before=JSON.stringify(g.grid);
  until(()=>m.stun>0);
  assert.equal(m.stun,.5);assert.equal(m.ai.state,'recover');
  assert.ok(m.x<=532);assert.equal(blocked(g,m.x,m.y,12,17),false);
  assert.equal(JSON.stringify(g.grid),before);assert.equal(m.attacking,false);
});

test('protected-zone edge stops a charge without pretending it is a wall',()=>{
  const {g,m,step,until}=scene();
  Object.assign(m,{x:320,home:320});g.h.x=290;
  until(()=>m.attacking);
  until(()=>m.ai.state==='recover');
  assert.ok(m.x>=282);assert.ok(!(m.stun>0));
  for(let i=0;i<30;i++)step();
  assert.ok(!(m.stun>0));
});

test('stump wakes with warning, then cycles claw, ground wave and fixed cracked roots',()=>{
  const {g,m,step,until}=scene('stump');
  until(()=>m.warning);assert.equal(m.ai.move,'wake');
  until(()=>m.ai.state==='recover');assert.equal(m.didHit,false);
  for(const move of ['claw','wave','roots']) {
    until(()=>m.warning);assert.equal(m.ai.move,move);
    if(move==='wave')assert.equal(m.ai.windup,.7);
    if(move==='roots') {
      assert.equal(m.ai.rootX,g.h.x);assert.equal(m.ai.rootY,208);
      const rootX=m.ai.rootX;g.h.x=rootX-40;
      until(()=>m.attacking);
      assert.equal(m.ai.rootX,rootX);assert.equal(forestContact(g,m,mobStats.stump),false);
      g.h.x=rootX;assert.equal(forestContact(g,m,mobStats.stump),true);
      while(m.attacking)step();
    } else {
      until(hit=>hit);assert.equal(m.ai.move,move);
      until(()=>m.ai.state==='recover');
    }
  }
});

test('ground wave is jumpable and ends at a wall or a missing ground block',()=>{
  for(const obstacle of ['wall','gap']) {
    const {g,m,step,until}=scene('stump');
    until(()=>m.warning && m.ai.move==='wave');
    until(()=>m.attacking);
    g.h.y=170;g.h.grounded=false;
    assert.equal(forestContact(g,m,mobStats.stump),false);
    g.map.baseAt=(x,y)=>obstacle==='wall' ? y>=208 || (x>=528&&x<544) ? 'stone':null :
      y>=208 && !(x>=528&&x<544)?'stone':null;
    for(let i=0;i<60;i++)step();
    assert.equal(m.ai.waveStopped,true);
    assert.ok(m.ai.waveX<528);
  }
});

test('observed sword series prompts bark, fractional damage, then a punishable opening',()=>{
  const {g,m,step,until}=scene('stump');
  until(()=>m.ai.state==='idle' && m.ai.awake);
  g.h.action={tool:0};step();g.h.action={tool:0};step();
  assert.equal(m.ai.move,'bark');assert.equal(m.ai.state,'shell');
  assert.equal(forestDamage(m,1),0);assert.equal(m.shellRemainder,50);
  assert.equal(forestDamage(m,1),1);assert.equal(m.shellRemainder,0);
  until(()=>m.ai.state==='opening');assert.equal(forestDamage(m,1),1);
  for(let i=0;i<3;i++)strikePoise(m,mobStats.stump);
  assert.equal(m.stun,.5);assert.equal(m.ai,null);
});

test('real held sword input raises bark after repeated visible swings',()=>{
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null};
  const m=creature('stump',500,208,'valley');g.slimes=[m];
  Object.assign(g.h,{x:530,y:208,face:-1,grounded:true,hp:100});
  for(let i=0;i<100;i++)tick(g,STEP,{});
  let bark=false;
  for(let i=0;i<240 && m.hp>0;i++) {
    tick(g,STEP,{slash:true});
    if(m.ai?.move==='bark' && m.ai.state==='shell') {bark=true;break;}
  }
  assert.equal(bark,true);assert.equal(m.hp,m.maxHp-10);assert.ok(m.observation.flurry);
});

test('visibility and pack slots cancel preparation before any forest attack',()=>{
  for(const id of ['boar','stump']) for(const cause of ['shadow','pack']) {
    const {g,m,step,until}=scene(id);
    until(()=>m.warning);
    if(cause==='shadow')g.h.shadow=4;else m.pack={canAttack:false,x:470,y:208};
    for(let i=0;i<180;i++)assert.equal(step(),false);
    assert.equal(m.attacking,false);
  }
});

test('all forest move overlays render without touching terrain or dead bodies',()=>{
  const {g,m}=scene('stump');const before=JSON.stringify(g.grid),b=new Screen();
  for(const id of ['boar','stump']) for(const move of ['charge','tusks','uppercut','wake','bark','claw','wave','roots'])
    for(const state of ['warning','attack','shell']) {
      Object.assign(m,{id,ai:{move,state,time:.1,duration:.3,dir:1,rootX:530,rootY:208,waveX:520,waveY:208}});
      drawForest(b,m,100,208,400,g);
    }
  m.hp=0;drawForest(b,m,100,208,400,g);
  assert.equal(JSON.stringify(g.grid),before);
});
