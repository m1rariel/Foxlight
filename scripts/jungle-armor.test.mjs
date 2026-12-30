import test from 'node:test';
import assert from 'node:assert/strict';
import { armorStep,armorContact,armorDamage,drawArmor } from '../game/jungle-armor.js';
import { tickMob,mobStats } from '../game/mob-ai.js';
import { createGame,tick,STEP,snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { createGrid } from '../game/grid.js';

const dt=1/120;
function scene(id='crab',gap=32) {
  const g={t:0,lit:false,grid:createGrid(),map:{west:-1000,east:2000,top:0,bottom:512,
    ground:()=>208,baseAt:(x,y)=>y>=208?'stone':null},h:{x:500+gap,y:208,hp:100,shadow:0,face:-1,grounded:true}};
  const s=mobStats[id],m=creature(id,500,208,'jungle');g.slimes=[m];
  m.ai={state:'idle',time:0};
  const p={visible:true,engaged:true,reaction:1};
  const shots=[];
  const ops={
    stage:(m,state)=>{Object.assign(m.ai,{state,time:0});m.warning=state==='warning';m.attacking=state==='attack';},
    finish:m=>ops.stage(m,'recover'),
    launch:m=>{m.didHit=false;ops.stage(m,'attack');},
    shoot:(...args)=>shots.push(args),
    move:(g,m,dx,dy)=>{m.x+=dx;m.y+=dy;return false;},
    travel:(g,m,s,dt,x)=>{const dx=Math.sign(x-m.x);m.x+=dx*140*(m.hp<=s.hp*.5&&id==='doll'?1.08:s.heavy?.55:.85)*dt;m.dir=dx||m.dir;},
  };
  function step(n=1) {for(let i=0;i<n;i++){g.t+=dt;m.ai.time+=dt;armorStep(g,m,s,dt,p,{vx:0,vy:0},ops);}}
  function until(predicate,max=2000) {for(let i=0;i<max;i++){step();if(predicate())return;}assert.fail(`${id} ${m.ai.state} ${m.ai.move}`);}
  return {g,m,s,p,ops,shots,step,until};
}

test('hermit front armour, exposed back and shell preserve integer HP and exact long-run ratios',()=>{
  for(const [x,expected] of [[520,7],[480,15]]) {
    const m={id:'crab',x:500,dir:1,ai:{state:'idle'}};let damage=0;
    for(let i=0;i<10;i++) {const loss=armorDamage(m,1,x);assert.ok(Number.isInteger(loss));damage+=loss;assert.ok(m.armorRemainder>=-50&&m.armorRemainder<=49);}
    assert.equal(damage,expected);
  }
  const m={id:'crab',x:500,dir:1,ai:{state:'shell'}};
  let damage=0;for(let i=0;i<20;i++)damage+=armorDamage(m,1,480);
  assert.equal(damage,3);m.ai.state='opening';assert.equal(armorDamage(m,1,520),1);
  assert.equal(armorDamage({id:'doll'},3,520),3);
});
test('hermit shell opens for retaliation before a separately signalled counter',()=>{
  const a=scene();a.m.ai.state='shell';
  a.step(65);assert.equal(a.m.ai.state,'shell');a.step();assert.equal(a.m.ai.state,'opening');
  a.step(77);assert.equal(a.m.ai.state,'opening');a.step();
  assert.equal(a.m.ai.move,'counter');assert.equal(a.m.warning,true);
  a.until(()=>a.m.attacking);assert.equal(armorContact(a.g,a.m),true);
  a.g.h.x=a.m.x-20;assert.equal(armorContact(a.g,a.m),false);
});
test('hermit grab has an interruptible tell, committed rush and escape space behind',()=>{
  const a=scene();a.m.ai.armorCycle=1;
  a.step();assert.equal(a.m.ai.move,'grab');const target=a.m.ai.targetX;
  a.m.hurt=.2;a.step();assert.equal(a.m.ai.state,'recover');assert.equal(a.m.attacking,false);
  a.m.hurt=0;a.until(()=>a.m.warning);a.until(()=>a.m.attacking);
  const start=a.m.x;a.g.h.x=450;a.step(10);
  assert.ok(a.m.x>start);assert.equal(a.m.ai.targetX,target);assert.equal(armorContact(a.g,a.m),false);
});
test('doll signals all three attacks and shoots one arc toward the observed centre',()=>{
  const a=scene('doll');
  for(const move of ['overhead','sweep','mud']) {
    a.until(()=>a.m.warning);assert.equal(a.m.ai.move,move);
    if(move==='sweep')assert.equal(a.m.ai.windup,.7);
    const tx=a.m.ai.targetX,ty=a.m.ai.targetY;
    a.until(()=>a.m.attacking);
    if(move==='mud') {
      assert.equal(a.shots.length,1);assert.deepEqual(a.shots[0].slice(2),['mud',tx,ty]);
      assert.equal(ty,a.g.h.y-16);assert.equal(armorContact(a.g,a.m),false);
    } else {
      if(move==='overhead') {assert.equal(armorContact(a.g,a.m),false);a.step(18);}
      a.g.h.x=a.m.x+32;assert.equal(armorContact(a.g,a.m),true);
      a.g.h.x=a.m.x-24;assert.equal(armorContact(a.g,a.m),false);
      a.g.h.x=a.m.x+32;
    }
    a.until(()=>a.m.ai.state==='recover');a.until(()=>a.m.ai.state==='idle');
  }
});
test('doll slowly turns, hides while quiet and chains overhead into two-handed sweep when wounded',()=>{
  const a=scene('doll',-32);a.m.dir=1;
  a.step(53);assert.equal(a.m.dir,1);assert.equal(a.m.ai.state,'idle');a.step();assert.equal(a.m.dir,-1);
  const hidden=scene('doll');hidden.p.visible=hidden.p.engaged=false;const start=hidden.m.x;
  hidden.step(120);assert.equal(hidden.m.ai.camouflaged,true);assert.equal(hidden.m.x,start);
  const wounded=scene('doll');wounded.m.hp=2;
  wounded.until(()=>wounded.m.attacking);assert.equal(wounded.m.ai.move,'overhead');
  wounded.until(()=>wounded.m.ai.state==='recover');wounded.step(71);assert.equal(wounded.m.ai.state,'recover');
  wounded.step();assert.equal(wounded.m.warning,true);assert.equal(wounded.m.ai.move,'sweep');
});
test('concealment, reservation and return prevent attacks; signals disappear on death and stun',()=>{
  for(const id of ['crab','doll']) {
    const a=scene(id);a.until(()=>a.m.warning);a.p.visible=false;a.step();assert.equal(a.m.ai.state,'recover');
    a.p.visible=true;a.until(()=>a.m.ai.state==='idle');a.m.pack={canAttack:false,x:450,y:208};
    a.step(120);assert.equal(a.m.warning,false);
    a.p.returning=true;assert.equal(armorStep(a.g,a.m,a.s,dt,a.p,{},a.ops),false);
    a.m.pack=null;a.p.returning=false;a.until(()=>a.m.warning);
    let lines=0;const b={line:()=>lines++};drawArmor(b,a.m,a.m.x,a.m.y,0,a.g);assert.ok(lines>0);
    lines=0;a.m.stun=.5;drawArmor(b,a.m,a.m.x,a.m.y,0,a.g);assert.equal(lines,0);
    a.m.stun=0;a.m.hp=0;drawArmor(b,a.m,a.m.x,a.m.y,0,a.g);assert.equal(lines,0);
  }
});

function world(id='crab',gap=32,cycle=0) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_x,y)=>y>=208?'stone':null};
  const m=creature(id,500,208,'jungle');g.slimes=[m];
  m.ai={state:'idle',time:0,armorCycle:cycle};
  Object.assign(g.h,{x:500+gap,y:208,face:-1,grounded:true});
  const run=(n=1,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};
  const until=(predicate,max=1500)=>{for(let i=0;i<max;i++){run();if(predicate())return;}assert.fail(`${id}: ${m.ai?.state} ${m.ai?.move} hero=${g.h.hp}`);};
  return {g,m,h:g.h,run,until};
}
test('real sword input interrupts grab preparation and a dash answers both heavy melee tells',()=>{
  const grab=world('crab',32,1);grab.until(()=>grab.m.warning);assert.equal(grab.m.ai.move,'grab');
  grab.run(24,{slash:true});assert.equal(grab.m.ai.state,'recover');assert.ok(!grab.h.grab);
  for(const [id,cycle] of [['crab',0],['doll',0],['doll',1]]) {
    const a=world(id,32,cycle);a.until(()=>a.m.warning);
    a.run(1,{dash:true,right:true});assert.equal(a.h.stamina,4);a.run(24,{right:true});a.run(100);
    assert.equal(a.h.hp,100,`${id} ${cycle}`);
  }
});
test('real grabbing rush releases after two completed jump inputs and grants control protection',()=>{
  const a=world('crab',40,1);a.until(()=>!!a.h.grab);
  assert.equal(a.h.hp,72);assert.equal(a.h.grab.mob,a.m);
  for(let i=0;i<100 && !a.h.grab?.jumps;i++)a.run(1,{jump:true});assert.equal(a.h.grab?.jumps,1);
  a.until(()=>a.h.grounded);
  a.run(1,{jump:true});assert.equal(a.h.grab,null);assert.ok(a.h.grabGuard>2.9);
});
test('real mud arc survives source death, slows movement input and expires after two seconds',()=>{
  const a=world('doll',80,2);a.until(()=>a.g.enemyShots.length>0);
  const shot=a.g.enemyShots[0];assert.equal(shot.kind,'mud');assert.ok(shot.vy<0 && shot.gravity>0);
  a.m.hp=0;a.until(()=>!!a.h.conditions?.slow);
  assert.equal(a.h.hp,86);assert.equal(a.h.stun,0);
  a.until(()=>a.h.hurt<=0 && a.h.grounded);a.h.knock=0;a.h.vx=0;a.run(30,{right:true});assert.equal(a.h.vx,98);
  a.run(240);assert.equal(a.h.conditions?.slow,undefined);
  a.h.knock=0;a.h.vx=0;a.run(30,{right:true});assert.equal(a.h.vx,140);
});
test('real save keeps signed armour remainder and drops the pending attack',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:302082});
  const m=creature('crab',1664,176,'jungle');g.slimes=[m];
  m.armorRemainder=-30;m.shellRemainder=15;
  const save=JSON.parse(JSON.stringify(snapshot(g))),next=createGame(save).slimes.find(m=>m.id==='crab');
  assert.ok(next);assert.equal(next.armorRemainder,-30);assert.equal(next.shellRemainder,15);assert.equal(next.ai,undefined);
});

test('hidden sound pursuit waits for the full turn and follows the remembered sound',()=>{
  const a=world('doll',-50);a.m.dir=1;a.h.shadow=5;
  a.m.heard={x:450,y:208,until:1.8};
  tickMob(a.g,a.m,dt);assert.equal(a.m.dir,1);assert.equal(a.m.x,500);
  for(let i=1;i<53;i++)tickMob(a.g,a.m,dt);
  assert.equal(a.m.dir,1);assert.equal(a.m.x,500);
  a.h.x=560;tickMob(a.g,a.m,dt);
  assert.equal(a.m.dir,-1);assert.ok(a.m.x<500);assert.equal(a.m.perception.lastX,450);
});
test('an actual footstep behind a wall wakes the doll but cannot skip its .45 second turn',()=>{
  const a=world('doll',-56);a.m.dir=1;
  a.g.map.baseAt=(x,y)=>y>=208 || (x>=464 && x<480)?'stone':null;
  Object.assign(a.h,{vx:140,stride:.49});
  a.run(1,{right:true});
  assert.ok(a.m.heard,'a completed walking stride supplies the sound');
  assert.equal(a.m.perception.visible,false);assert.equal(a.m.perception.engaged,true);
  const heardX=a.m.heard.x;assert.equal(a.m.dir,1);assert.equal(a.m.x,500);
  // Changing an unseen hero position must not redirect the remembered sound.
  a.h.shadow=5;a.h.x=560;a.h.vx=0;
  a.run(52);assert.equal(a.m.dir,1);assert.equal(a.m.x,500);
  a.run();assert.equal(a.m.dir,-1);assert.ok(a.m.x<500);
  assert.equal(a.m.perception.lastX,heardX);assert.equal(a.m.warning,false);
});
