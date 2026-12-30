import test from 'node:test';
import assert from 'node:assert/strict';
import { venomStep,venomContact,drawVenom } from '../game/desert-venom.js';
import { mobStats,tickMob } from '../game/mob-ai.js';
import { createGame,tick,STEP,snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { createGrid,CELL } from '../game/grid.js';

const dt=1/120;
function scene(id='scorpion',cycle=0,gap=48) {
  const g={t:0,lit:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(_x,y)=>y>=208?'dirt':null},h:{x:500+gap,y:208,hp:100}};
  const m=creature(id,500,208,'desert'),s=mobStats[id],p={visible:true,engaged:true,reaction:1},shots=[];
  m.ai={state:'idle',time:0,venomCycle:cycle};
  const ops={stage:(m,state)=>{Object.assign(m.ai,{state,time:0});m.warning=state==='warning';m.attacking=state==='attack';},
    finish:m=>ops.stage(m,'recover'),launch:m=>{m.didHit=false;ops.stage(m,'attack');},
    shoot:(...args)=>shots.push(args),move:(_g,m,dx,dy)=>{m.x+=dx;m.y+=dy;return false;},
    travel:(_g,m,_s,dt,x)=>{m.x+=Math.sign(x-m.x)*119*dt;}};
  const step=(n=1)=>{for(let i=0;i<n;i++){g.t+=dt;m.ai.time+=dt;venomStep(g,m,s,dt,p,{},ops);}};
  const until=(predicate,max=2000)=>{for(let i=0;i<max;i++){step();if(predicate())return;}assert.fail(`${id}: ${m.ai.state} ${m.ai.venomMove}`);};
  return {g,m,s,p,ops,shots,step,until};
}
test('scorpion hides with an exposed tail, then signals each distinct attack toward a fixed target',()=>{
  const hidden=scene();hidden.p.visible=hidden.p.engaged=false;hidden.step();
  assert.equal(hidden.m.ai.hiddenSand,true);assert.equal(hidden.m.x,500);
  let draws=0;const b={oval:()=>draws++,line:()=>draws++,r:()=>draws++};
  drawVenom(b,hidden.m,500,208,0,hidden.g);assert.ok(draws>=3);
  hidden.g.map.baseAt=(_x,y)=>y>=208?'stone':null;hidden.step();assert.equal(hidden.m.ai.hiddenSand,false);
  hidden.g.map.baseAt=(_x,y)=>y>=208?'dirt':null;hidden.g.map.biomeAt=()=>'jungle';hidden.step();assert.equal(hidden.m.ai.hiddenSand,false);
  hidden.p.visible=hidden.p.engaged=true;hidden.step();assert.equal(hidden.m.ai.hiddenSand,false);
  for(const [cycle,move] of [[0,'sting'],[1,'claw'],[2,'arc'],[3,'sting'],[4,'sting']]) {
    const a=scene('scorpion',cycle,32);a.until(()=>a.m.warning);assert.equal(a.m.ai.venomMove,move);
    const target=a.m.ai.targetX,start=a.m.x;a.until(()=>a.m.attacking);
    assert.equal(a.m.ai.targetX,target);
    if(cycle===3) assert.ok(a.m.x<start-15);
    if(cycle===2) {assert.equal(a.shots.length,1);assert.deepEqual(a.shots[0].slice(2),['venomArc',target,192]);}
    a.g.h.x=a.m.x-20;assert.equal(venomContact(a.g,a.m),false);
    a.g.h.x=a.m.x+32;assert.equal(venomContact(a.g,a.m),move!=='arc');
    a.until(()=>a.m.ai.state==='recover');
    if(move==='claw') {a.step(119);assert.equal(a.m.ai.state,'recover');a.step();assert.equal(a.m.ai.state,'idle');}
    if(cycle===4) {assert.equal(a.m.ai.stuck,true);a.step(155);assert.equal(a.m.ai.state,'recover');a.step();assert.equal(a.m.ai.state,'idle');}
  }
});
test('wounded scorpion and cobra repeat once with a separate signal and leave a retaliation window',()=>{
  for(const id of ['scorpion','cobra']) {
    const a=scene(id);a.m.hp=1;a.until(()=>a.m.attacking);
    a.until(()=>a.m.ai.state==='recover');a.g.h.x=a.m.x+32;
    a.step(71);assert.equal(a.m.attacking,false);assert.equal(a.m.warning,false);
    a.step();assert.equal(a.m.warning,true);assert.equal(a.m.ai.follow,true);
    a.until(()=>a.m.attacking);a.until(()=>a.m.ai.state==='recover');
    assert.equal(a.m.ai.comboPending,false);a.step(100);assert.equal(a.m.attacking,false);
  }
});
test('cobra lunges four blocks, feints without a primary hit and spits at an observed position',()=>{
  for(const cycle of [0,2,3]) {
    const a=scene('cobra',cycle);a.until(()=>a.m.warning);const target=a.m.ai.targetX;
    a.until(()=>a.m.attacking);const start=a.m.x;
    a.g.h.x=a.m.x+16;
    assert.equal(venomContact(a.g,a.m),cycle===0);
    a.until(()=>a.m.ai.state==='recover');
    if(cycle===0) assert.ok(Math.abs(a.m.x-start-4*CELL)<1e-8);
    if(cycle===2) assert.ok(a.m.x-start<CELL);
    if(cycle===3) assert.deepEqual(a.shots[0].slice(2),['venom',target,192]);
  }
});
test('concealment and group reservations cancel tells; return clears hiding and dead/stunned signals vanish',()=>{
  for(const id of ['scorpion','cobra']) {
    const a=scene(id);a.until(()=>a.m.warning);a.p.visible=false;a.step();assert.equal(a.m.ai.state,'recover');
    const b=scene(id);b.m.pack={canAttack:false,x:450,y:208};b.step(240);assert.equal(b.m.warning,undefined);
    b.m.ai.hiddenSand=true;b.p.returning=true;assert.equal(venomStep(b.g,b.m,b.s,dt,b.p,{},b.ops),false);assert.equal(b.m.ai.hiddenSand,false);
    let draws=0;const paint={oval:()=>draws++,line:()=>draws++,r:()=>draws++};
    a.m.warning=true;a.m.stun=.5;drawVenom(paint,a.m,500,208,0,a.g);assert.equal(draws,0);
    a.m.stun=0;a.m.hp=0;drawVenom(paint,a.m,500,208,0,a.g);assert.equal(draws,0);
  }
});
function world(id='scorpion',cycle=0,gap=48) {
  const g=createGame();g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
  const m=creature(id,500,208,'desert');g.slimes=[m];m.ai={state:'idle',time:0,venomCycle:cycle};
  Object.assign(g.h,{x:500+gap,y:208,face:-1,grounded:true});
  const run=(n=1,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};
  const until=(predicate,max=1500)=>{for(let i=0;i<max;i++){run();if(predicate())return;}assert.fail(`${id}: ${m.ai?.state} ${m.ai?.venomMove} hp=${g.h.hp}`);};
  return {g,m,h:g.h,run,until};
}
test('real movement approaches a poisonous sting; real dash answers it and sword can punish recovery',()=>{
  const hit=world();hit.run(8,{left:true});hit.until(()=>hit.h.hp<100);
  assert.equal(hit.h.hp,80);assert.equal(hit.h.conditions?.poison?.remaining,4);
  const a=world();a.until(()=>a.m.warning);a.run(1,{dash:true,right:true});a.run(30,{right:true});a.run(70);
  assert.equal(a.h.hp,100);assert.equal(a.h.conditions,null);assert.equal(a.h.stamina,4);
  // Move back into sword range during the long recovery of the heavy sting.
  const counter=world('scorpion',4);counter.until(()=>counter.m.ai.state==='recover');
  counter.until(()=>counter.h.hurt<=0);counter.run(25,{left:true});const hp=counter.m.hp;
  counter.run(30,{slash:true});assert.ok(counter.m.hp<hp);
});
test('real cobra feint has no primary damage and repeated sword input provokes retreat then counter',()=>{
  const fake=world('cobra',2,48);fake.until(()=>fake.m.attacking);fake.until(()=>fake.m.ai.state==='recover');
  assert.equal(fake.h.hp,100);assert.equal(fake.h.conditions,null);
  const a=world('cobra',0,58);
  let evade=false,retreated=false;
  const start=a.m.x;
  for(let frame=0;frame<650;frame++) {
    a.run(1,frame<65?{slash:true}:{});
    if(a.m.ai?.state==='evade') evade=true;
    if(evade && a.m.x<start-20) retreated=true;
  }
  assert.equal(evade,true);assert.equal(retreated,true);assert.ok(a.m.hp>0);
  assert.ok(a.h.hp<100,'a surviving cobra counters after the repeated sword input stops');
});
test('real venom projectiles survive source death, cannot be reflected by sword and save poison',()=>{
  for(const [id,cycle,kind] of [['scorpion',2,'venomArc'],['cobra',3,'venom']]) {
    const a=world(id,cycle,88);a.until(()=>a.g.enemyShots.length>0);
    const shot=a.g.enemyShots[0],vx=shot.vx;assert.equal(shot.kind,kind);
    if(kind==='venomArc') assert.ok(shot.gravity>0 && shot.vy<0);
    else {assert.equal(shot.gravity,0);assert.ok(Math.abs(Math.hypot(shot.vx,shot.vy)-120)<1e-8);}
    a.m.hp=0;
    for(let i=0;i<180 && !a.h.conditions?.poison;i++)a.run(1,{slash:true});
    assert.equal(a.h.hp,80);assert.ok(a.h.conditions?.poison);assert.ok(vx>0);
    const saved=JSON.parse(JSON.stringify(snapshot(a.g))),loaded=createGame(saved);
    assert.equal(loaded.h.hp,80);assert.deepEqual(loaded.h.conditions,a.h.conditions);
    a.run(480,{right:true});assert.equal(a.h.hp,68);assert.equal(a.h.conditions,null);
  }
});

test('movement input reaches every attack from the ordinary first cycle without preselecting a move',()=>{
  for(const id of ['scorpion','cobra']) {
    const a=world(id),seen=new Set();
    const expected=id==='scorpion'?['sting','claw','arc','backstep','heavy']:['lunge','feint','spit'];
    for(let frame=0;frame<6000 && expected.some(move=>!seen.has(move));frame++) {
      const gap=a.h.x-a.m.x;
      a.run(1,a.m.warning?{dash:!a.h.dash,right:true}:{left:gap>38,right:gap<30});
      if(a.m.warning) {
        seen.add(a.m.ai.venomMove);
        if(a.m.ai.backstep) seen.add('backstep');
        if(a.m.ai.venomHeavy) seen.add('heavy');
      }
      assert.ok(a.h.hp>0,`${id}: movement route must survive until every move is seen`);
    }
    for(const move of expected) assert.ok(seen.has(move),`${id}: natural ${move}`);
  }
});

test('actual dash and movement inputs answer every melee and projectile warning',()=>{
  for(const [id,cycles] of [['scorpion',[0,1,2,3,4]],['cobra',[0,2,3]]]) for(const cycle of cycles) {
    const a=world(id,cycle,48);a.until(()=>a.m.warning);
    a.run(1,{dash:true,right:true});a.run(150,{right:true});
    assert.equal(a.h.hp,100,`${id} cycle ${cycle}`);assert.equal(a.h.conditions,null);
  }
});
test('false cobra warning has a different neck and tongue signal before either attack launches',()=>{
  const commands=[];
  const b=Object.fromEntries(['oval','line','r'].map(method=>[method,(...args)=>commands.push([method,...args])]));
  const normal=scene('cobra',0),fake=scene('cobra',2);
  normal.step();fake.step();drawVenom(b,normal.m,500,208,0,normal.g);
  const real=JSON.stringify(commands);commands.length=0;
  drawVenom(b,fake.m,500,208,0,fake.g);
  assert.notEqual(JSON.stringify(commands),real);
  assert.equal(normal.m.attacking,false);assert.equal(fake.m.attacking,false);
});

test('the generated v7 desert surface supports the sand ambush without adding a sand resource',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:302082});
  let m;
  for(let x=g.map.west+32;x<g.map.east-32;x+=CELL) {
    const y=g.map.ground(x);
    if(g.map.biomeAt(x,y-1)==='desert') {m=creature('scorpion',x,y,'desert');break;}
  }
  assert.ok(m,'seed 302082 contains a desert surface');
  g.slimes=[m];Object.assign(g.h,{x:m.x-1000,y:m.y,shadow:0});
  tickMob(g,m,dt);assert.equal(m.ai.hiddenSand,true);
});

test('a heavy sting deals 150 percent damage with stronger knockback, never on contact',()=>{
  for(const heavy of [false,true]) {
    const a=world('scorpion',heavy?4:0);
    a.until(()=>a.h.hp<100);
    assert.equal(a.h.hp,heavy?70:80);
    assert.ok(a.h.conditions.poison);
    a.run(70);
    const distance=a.h.x-548;
    assert.ok(heavy?distance>=32 && distance<=48:distance>=12 && distance<=21);
    const touch=world('scorpion',heavy?4:0,12);
    touch.run();
    assert.equal(touch.h.hp,90);
    assert.equal(touch.h.conditions,null);
  }
});
