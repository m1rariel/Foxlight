import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { mobStats } from '../game/mob-ai.js';
import { blocked, solid } from '../game/terrain.js';
import { parrySword, drawMantis } from '../game/fungal-mantis.js';
import { renderer } from '../game/render.js';
import { slimePose } from '../game/slime-motion.js';

function scene() {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature('mantis',620,208,'mushroom');g.slimes=[m];
  Object.assign(g.h,{x:655,y:208,grounded:true,face:-1});
  return {g,m,h:g.h};
}
const follow=(h,m)=>({left:h.x>m.x+32,right:h.x<m.x+24});
function until(g,m,fn,input=()=>({}),limit=5000) {
  for(let i=0;i<limit;i++) {
    tick(g,STEP,input());
    assert.ok(!blocked(g,m.x,m.y,12,17));
    if(fn())return;
  }
  assert.fail(`${m.ai?.state}/${m.ai?.mantisMove} at ${m.x},${m.y}; hp ${g.h.hp}`);
}
function warning(g,m,kind,h=g.h) {
  until(g,m,()=>m.warning && m.ai.mantisMove===kind,()=>follow(h,m));
}

test('mantis naturally performs all five moves, separately warns followups and draws each signal',()=>{
  const {g,m,h}=scene(),moves=new Set(),draw=renderer();let jumping=false,behind=false;
  for(let i=0;i<4000 && moves.size<5;i++) {
    tick(g,STEP,follow(h,m));
    assert.ok(!blocked(g,m.x,m.y,12,17));
    if(m.warning) {
      moves.add(m.ai.mantisMove);let lines=0;
      drawMantis({line:()=>lines++},m,m.x,m.y,0,g);assert.ok(lines>0);
      draw(g,{mode:'play',px:-1,py:-1});
    }
    if(m.attacking && m.ai.mantisMove==='jump') {jumping ||= m.y<195;behind ||= m.x>m.ai.targetX;}
  }
  assert.deepEqual([...moves],['lunge','slash','jump','feint','parry']);
  assert.ok(jumping && behind);assert.ok(h.hp>0);
});

test('crossed lunge commits to at most three blocks and movement input makes it lose balance',()=>{
  for(const evade of [false,true]) {
    const {g,m,h}=scene();warning(g,m,'lunge');const dir=m.ai.dir,start=m.x,hp=h.hp;
    while(m.warning && m.ai.time<m.ai.windup-.12)tick(g,STEP);
    until(g,m,()=>m.ai.state==='recover',()=>({right:evade}));
    assert.equal(h.hp===hp,evade);assert.equal(m.ai.dir,dir);
    assert.ok(m.x>start && m.x-start<=48.01);assert.equal(m.ai.mantisOffBalance,evade);
    if(evade) {const x=m.x;for(let i=0;i<30;i++)tick(g,STEP);assert.equal(m.x,x);}
  }
});

test('two slashes become three strictly below thirty percent and each has its own warning',()=>{
  for(const fraction of [.3,.29]) {
    const {g,m,h}=scene();
    m.hp=m.maxHp*fraction;
    warning(g,m,'slash');
    let attacks=0,active=false,warnings=1;
    for(let i=0;i<500 && m.ai.state!=='recover';i++) {
      tick(g,STEP,follow(h,m));
      if(m.warning && active) warnings++;
      if(m.attacking && !active) attacks++;
      active=m.attacking;
    }
    assert.equal(attacks,fraction<.3?3:2);
    assert.equal(warnings,attacks);
  }
});

test('feint itself never attacks and permits waiting for the real slash before a dash',()=>{
  const {g,m,h}=scene();warning(g,m,'feint');const hp=h.hp;
  while(m.ai.mantisMove==='feint') {tick(g,STEP);assert.equal(m.attacking,false);}
  assert.equal(h.hp,hp);assert.equal(m.warning,true);assert.equal(m.ai.mantisMove,'slash');
  while(m.warning && m.ai.time<m.ai.windup-.04)tick(g,STEP);
  tick(g,STEP,{dash:true});assert.ok(h.dash>0);
  for(let i=0;i<18;i++)tick(g,STEP);
  assert.equal(h.hp,hp);
});

test('sword input is parried once in the separate stance; waiting exposes recovery',()=>{
  for(const attack of [true,false]) {
    const {g,m,h}=scene();warning(g,m,'parry');
    until(g,m,()=>m.ai.state==='parry',()=>follow(h,m));
    const hp=m.hp;h.face=Math.sign(m.x-h.x);
    if(attack) {
      until(g,m,()=>m.ai.state==='recover',()=>({slash:true}));
      assert.equal(m.hp,hp);assert.ok(m.ai.mantisParryCooldown>3);
      assert.equal(parrySword(m),false);
    } else {
      until(g,m,()=>m.ai.state==='recover');
      tick(g,STEP,{slash:true});
      until(g,m,()=>m.hp<hp,()=>({slash:true}));
    }
  }
});

test('parry rejects dead, frozen, stunned and hurt mantises and expires at its boundary',()=>{
  const {g,m}=scene();warning(g,m,'parry');until(g,m,()=>m.ai.state==='parry');
  for(const [key,value] of [['hp',0],['respawn',1],['freeze',1],['stun',1],['hurt',1]]) {
    const old=m[key];m[key]=value;assert.equal(parrySword(m),false,key);m[key]=old;
  }
  m.ai.time=.55;assert.equal(parrySword(m),false);
});

test('concealment cancels warnings, walls stop lunge and every state leaves terrain unchanged',()=>{
  for(const mode of ['shadow','wall']) {
    const {g,m,h}=scene();warning(g,m,'lunge');const before=JSON.stringify(snapshot(g).grid);
    if(mode==='shadow')h.shadow=3;
    else g.map.baseAt=(x,y)=>y>=208 || x>=640 && x<656?'stone':null;
    for(let i=0;i<120;i++)tick(g,STEP);
    assert.equal(h.hp,100);assert.equal(m.attacking,false);
    assert.equal(JSON.stringify(snapshot(g).grid),before);
  }
});

test('shared freeze suspends mantis, stun clears attack and sword input produces death with no residual strike',()=>{
  const {g,m,h}=scene();warning(g,m,'lunge');const time=m.ai.time;
  m.freeze=.3;for(let i=0;i<12;i++)tick(g,STEP);assert.equal(m.ai.time,time);
  m.freeze=0;m.stun=.3;tick(g,STEP);assert.equal(m.warning,false);assert.equal(m.attacking,false);
  m.stun=0;
  until(g,m,()=>m.respawn>0,()=>({...follow(h,m),slash:true}));
  assert.equal(slimePose(m,g.t)?.state,'death');const hp=h.hp;
  for(let i=0;i<110;i++)tick(g,STEP);
  assert.equal(slimePose(m,g.t),null);assert.equal(h.hp,hp);
  let lines=0;drawMantis({line:()=>lines++},m,m.x,m.y,0,g);assert.equal(lines,0);
});

test('a mantis landing on just the edge of a tile exits the jump before its next strike',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  Object.assign(g.h,{x:-2704,y:128,grounded:true});
  const m=creature('mantis',-2664,128,'mushroom',g);
  g.slimes=[m];g.clock=224;g.combatSeed=1421;g.encounters.remaining=30;
  let airborne=false,landed=false,finished=false;
  for(let step=0;step<800;step++){
    tick(g,STEP);
    if(m.ai?.mantisMove==='jump' && m.attacking){
      if(!m.grounded)airborne=true;
      if(airborne && m.grounded && !solid(g,m.x,m.y+1) && solid(g,m.x+11,m.y+1))landed=true;
    }else if(airborne){
      assert.ok(m.grounded);
      assert.ok(m.warning || m.ai.state==='recover');
      finished=true;
      break;
    }
  }
  assert.ok(landed,'the body landed before its centre reached solid ground');
  assert.ok(finished,'jump must not stay active while standing on a ledge');
});

test('on edge support the mantis still warns with its own opening lunge',()=>{
  const {g,m}=scene();
  g.map.baseAt=(x,y)=>x>=624 && y>=208?'stone':null;
  assert.equal(solid(g,m.x,m.y+1),false);
  until(g,m,()=>m.warning);
  assert.equal(m.ai.mantisMove,'lunge');
});
