import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { session } from '../game/session.js';
import { creature } from '../game/encounters.js';
import { applyCondition } from '../game/conditions.js';
import { names } from '../game/biomes.js';
import { bossNames } from '../game/gates.js';
import { award } from '../game/progression.js';
import { choose } from '../game/talents.js';
import { restoreFight, tickArena } from '../game/boss-fight.js';
import { mobLineOfSight } from '../game/mob-perception.js';
import { Screen } from '../game/art.js';
import { drawWolves, wolfHit, wolfHurt } from '../game/wolf-pack.js';
import { RAGE_MAX } from '../game/rage.js';

const run=(g,n,input={})=>{for(let i=0;i<n;i++)tick(g,STEP,input);};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function scene(choices){
  const g=createGame(undefined,'wolf',{size:'small',seed:42,generatorVersion:8});
  g.used=true;
  award(g,'beacon');
  for(const id of Object.keys(names)){award(g,'biome',id);award(g,'mini',id);}
  for(let i=126;i<=137;i++)award(g,'room',i);
  for(const id of Object.keys(bossNames))award(g,'boss',id);
  for(const [rank,side] of Object.entries(choices))assert.ok(choose(g,+rank,side));
  Object.assign(g.h,{x:520,y:208,grounded:true,face:1});
  g.slimes=[];
  g.encounters.remaining=120;
  run(g,180);
  return g;
}
function enemy(g,dx,hp=400){
  const m=creature('slime',g.h.x+dx,g.h.y,'valley');
  Object.assign(m,{hp,maxHp:hp,freeze:30});
  g.slimes.push(m);
  return m;
}
function strike(g){
  tick(g,STEP,{slash:true});
  run(g,25);
}
test('10a · a sword hit protects rage for 3.5 seconds, including across reload',()=>{
  let g=scene({10:'a'});
  enemy(g,32);
  strike(g);
  assert.ok(g.wolves.rage.seriesRemaining>3.4);
  g=reload(g);
  assert.ok(g.wolves.rage.seriesRemaining>3.4);
  assert.equal(choose(g,10,'b'),false);
  run(g,380);
  assert.equal(g.wolves.rage.value,1);
  run(g,60);
  assert.ok(g.wolves.rage.value<1);
  assert.equal(g.wolves.rage.series,0);
});
test('10b · damage primes only the first hit in two seconds, capped at maximum rage',()=>{
  let g=scene({10:'b'});
  applyCondition(g.h,'poison');
  run(g,120);
  assert.equal(g.h.hp,97);
  assert.equal(g.wolves.reply,2);
  delete g.h.conditions.poison;
  g=reload(g);
  enemy(g,32);
  strike(g);
  assert.equal(g.wolves.rage.value,2);
  assert.equal(g.wolves.reply,0);
  run(g,55);
  strike(g);
  assert.equal(g.wolves.rage.value,3);
  applyCondition(g.h,'bleed');
  run(g,135);
  assert.ok(g.wolves.reply>0);
  g.wolves.rage.value=RAGE_MAX-1;
  strike(g);
  assert.equal(g.wolves.rage.value,RAGE_MAX);
  assert.equal(g.wolves.reply,0);
});
test('10b · a late hit gets only normal rage',()=>{
  const g=scene({10:'b'});
  applyCondition(g.h,'poison');
  run(g,480);
  run(g,240);
  assert.equal(g.wolves.reply,0);
  enemy(g,32);
  strike(g);
  assert.equal(g.wolves.rage.value,1);
});
test('20a · two ghosts last ten seconds, R still has a twenty-second interval',()=>{
  let g=scene({20:'a'});
  tick(g,STEP,{ability:true});
  g=reload(g);
  assert.equal(g.wolves.remaining,10);
  run(g,1199);
  assert.equal(g.wolves.ghosts.length,2);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,0);
  run(g,1199);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,2);
});
test('20b · both ghosts switch from the closer enemy to the last sword or Spark victim for three seconds',()=>{
  const g=scene({20:'b'});
  g.h.x=552; // Flat ground on both sides.
  const near=enemy(g,-26),far=enemy(g,45);
  assert.ok(mobLineOfSight(g,g.h.x,g.h.y-16,near.x,near.y-10));
  g.knowsSpark=true;
  strike(g);
  assert.equal(g.wolves.focusTarget,far);
  run(g,10); // Let the sword hit stop finish before pressing R.
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,2);
  run(g,80);
  assert.ok(g.wolves.ghosts.every(w=>Math.abs(w.x-far.x)<=13));
  assert.equal(near.hp,400);
  const before=near.hp;
  tick(g,STEP,{cast:{x:near.x,y:near.y-16}});
  run(g,16);
  assert.ok(near.hp<before);
  assert.equal(g.wolves.focusTarget,near);
  tick(g,STEP,{cast:{x:far.x,y:far.y-16}});
  run(g,32);
  assert.equal(g.wolves.focusTarget,far);
  run(g,300);
  assert.ok(g.wolves.focus>0);
  assert.equal(near.hp,before-10);
  run(g,170);
  assert.equal(g.wolves.focus,0);
  assert.ok(near.hp<before-10);
});
test('30a · Enter freezes decay for eight seconds and accelerates only ordinary swings',()=>{
  let g=scene({30:'a'});
  g.wolves.rage.value=4;
  tick(g,STEP,{ultimate:true,slash:true});
  assert.ok(Math.abs(g.h.action.t-STEP*1.2*1.2)<1e-9);
  assert.equal(g.ultimateCooldown,30);
  run(g,70);
  run(g,90,{charge:true});
  tick(g,STEP);
  assert.ok(g.h.action.heavy);
  assert.ok(Math.abs(g.h.action.t-STEP*1.2)<1e-9);
  g=reload(g);
  assert.equal(choose(g,30,'b'),false);
  run(g,798);
  assert.equal(g.wolves.ancient,0);
  assert.equal(g.wolves.rage.value,4);
  tick(g,STEP,{ultimate:true});
  assert.equal(g.wolves.ancient,0);
  assert.ok(g.wolves.rage.value<4);
});
test('30b · Enter then R, four ghosts deal 130 HP over 20 bites, preserve Alpha and reload',()=>{
  let g=scene({20:'a',30:'b'});
  Object.assign(g.wolves.companion,{level:4,xp:31});
  tick(g,STEP,{ultimate:true});
  g=reload(g);
  assert.ok(g.wolves.nextCall>9);
  const alpha=g.wolves.alpha;
  const m=enemy(g,36);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.nextCall,0);
  assert.equal(g.wolves.ghosts.length,4);
  assert.equal(g.wolves.remaining,10);
  run(g,485);
  assert.equal(m.hp,270);
  assert.equal(g.wolves.rage.value,0);
  assert.equal(g.wolves.alpha,alpha);
  const waits=g.wolves.ghosts.map(w=>w.wait);
  g=reload(g);
  assert.deepEqual(g.wolves.ghosts.map(w=>w.wait),waits);
  assert.equal(g.wolves.ghosts.length,4);
  run(g,720);
  assert.equal(g.wolves.ghosts.length,0);
  assert.deepEqual(g.wolves.companion,{level:4,xp:31});
  run(g,1200);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,2);
});
test('30b · after the ten-second deadline the next call is ordinary',()=>{
  const g=scene({30:'b'});
  tick(g,STEP,{ultimate:true});
  run(g,1199);
  assert.equal(g.wolves.nextCall,0);
  tick(g,STEP,{ability:true});
  assert.equal(g.wolves.ghosts.length,2);
  assert.equal(g.wolves.remaining,8);
});
test('keyboard Enter arms the call and R summons the large pack in a saved session',()=>{
  const key='foxlight.world.v2';
  const files=new Map([[key,JSON.stringify(snapshot(scene({30:'b'})))],['foxlight.active',key]]);
  const play=session({storage:{probe(){},getItem:k=>files.get(k),setItem:(k,v)=>files.set(k,v)},sound:{enable(){},play(){}}});
  play.frame(1,512,288);
  play.keyDown('Enter');play.frame(41,512,288);play.release('Enter');
  play.keyDown('KeyR');play.frame(81,512,288);play.release('KeyR');play.save();
  const g=createGame(JSON.parse(files.get(key)));
  assert.equal(g.wolves.ghosts.length,4);
  assert.ok(g.ultimateCooldown>29);
});
test('20b · reload keeps the remaining focus on a living encounter, not another slime',()=>{
  let g=scene({20:'b'});
  g.h.x=552;
  enemy(g,-26,30);
  const m=enemy(g,38,30);
  g.knowsSpark=true;
  tick(g,STEP,{cast:{x:m.x,y:m.y-16}});
  run(g,35);
  assert.equal(g.wolves.focusTarget,m);
  const left=g.wolves.focus;
  g=reload(g);
  assert.equal(g.wolves.focus,left);
  assert.equal(g.wolves.focusTarget,g.slimes.find(other=>other.home===m.home));
  assert.equal(choose(g,20,'a'),false);
});
test('20b · a mark cannot send the pack through cover',()=>{
  const g=scene({20:'b'});
  const m=enemy(g,36);
  strike(g);
  run(g,10);
  assert.equal(g.wolves.focusTarget,m);
  m.x=494;
  assert.equal(mobLineOfSight(g,g.h.x,g.h.y-16,m.x,m.y-10),false);
  const hp=m.hp;
  tick(g,STEP,{ability:true});
  run(g,150);
  assert.equal(g.wolves.ghosts.length,2);
  assert.equal(m.hp,hp);
});
test('30b · the same reduced damage applies in the boss arena',()=>{
  const g=scene({30:'b'});
  tick(g,STEP,{ultimate:true});
  const s=g.expedition={portal:{biome:'sky'},x:106,y:0,vy:0,grounded:true,arrows:[]};
  restoreFight(s,{hp:1440},g);
  for(let i=0;i<80;i++)tickArena(g,s,{ability:i===0},STEP);
  assert.equal(g.wolves.ghosts.length,4);
  assert.equal(s.boss.hp,1410);
  assert.equal(g.wolves.carry,-40);
  assert.equal(g.wolves.rage.value,0);
});
test('both ultimates paint distinct signals without advancing gameplay timers',()=>{
  const signals=[];
  for(const side of ['a','b']){
    const g=scene({30:side});
    tick(g,STEP,{ultimate:true});
    run(g,20);
    const screen=new Screen(256,240),before=JSON.stringify(g.wolves);
    drawWolves(screen,g,g.h.x-128);
    assert.equal(JSON.stringify(g.wolves),before);
    const row=screen.data.slice(156*256+118,156*256+138);
    assert.ok(row.some(pixel=>pixel!==0));
    signals.push(row);
  }
  assert.notDeepEqual(...signals);
});

test('#548 · Wolf damage bonus expires on the last simulation step, including across reload',()=>{
  for(const extended of [false,true])for(const ancient of [false,true])for(const restart of [false,true]){
    const steps=extended?420:360;
    let g=scene({...(extended && {10:'a'}),...(ancient && {30:'a'})});
    if(ancient)tick(g,STEP,{ultimate:true});
    wolfHit(g);
    run(g,steps-1);
    if(restart)g=reload(g);
    const before=reload(g);
    wolfHurt(before,4);
    assert.equal(before.wolves.rage.value,3);
    tick(g,STEP);
    assert.equal(g.wolves.rage.seriesRemaining,0);
    assert.equal(g.wolves.rage.series,0);
    wolfHurt(g,4);
    assert.equal(g.wolves.rage.value,1);
    assert.equal(g.wolves.ancient>0,ancient);
    tick(g,STEP);
    assert.equal(g.wolves.rage.value,ancient?1:1-STEP);
  }
});
