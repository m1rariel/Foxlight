import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,STEP,snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {swing,swordDamage} from '../game/sword.js';
import {drawHero} from '../game/hero.js';
import {surface} from '../game/art.js';
import {session} from '../game/session.js';
import {shoot} from '../game/jungle-shots.js';

function scene(gap=40) {
  const g=createGame(),h=g.h;
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(h,{x:500,y:208,face:1,grounded:true});
  const m=creature('boar',500+gap,208,'valley');m.freeze=5;
  g.slimes=[m];g.combatSeed=1;
  return {m,h,g};
}
function run(g,n,input={}) {for(let i=0;i<n;i++)tick(g,STEP,input);}

test('one tap hits only once and only ahead, a jump can connect before landing',()=>{
  for(const gap of [40,-40]) {
    const {g,m}=scene(gap);
    tick(g,STEP,{press:true,slash:true});run(g,120);
    assert.equal(m.hp,gap>0?60:70);
  }
  const {g,m,h}=scene();m.y-=32;
  tick(g,STEP,{jump:true,slash:true});run(g,23);
  assert.ok(!h.grounded && h.y<208);assert.equal(m.hp,60);
});
test('held sword cycles three poses, one hit per swing, then a longer recovery',()=>{
  const {g,h,m}=scene();const swings=[],poses=new Set(),starts=[];
  for(let i=0;i<240;i++) {
    const prev=h.action;tick(g,STEP,{slash:true});
    if(h.action && h.action!==prev) {
      starts.push(i);swings.push(h.action.power);
      const b=surface(128,96);
      drawHero(b,{...h,action:{...h.action,t:.14}},64,80,0);
      poses.add(b.data.join(','));
    }
  }
  assert.deepEqual(swings,[1,1.1,1.5,1]);assert.equal(poses.size,3);
  assert.ok(starts[3]-starts[2]>starts[1]-starts[0]+18);
  assert.equal(m.hp,24);assert.equal(h.stamina,5);
});
test('a gap over 0.8s resets the chain',()=>{
  for(const n of [80,98]) {
    const {g,h}=scene();g.slimes=[];
    tick(g,STEP,{slash:true});run(g,54+n);tick(g,STEP,{slash:true});
    assert.equal(h.action.index,n===80?2:1);
  }
});
test('charge requires 0.7 s, consumes two on release and triples poise loss',()=>{
  for(const frames of [83,84,160]) {
    const {g,h,m}=scene();run(g,frames,{charge:true});
    assert.equal(h.stamina,5);assert.ok(!h.action);
    tick(g,STEP);
    if(frames<84) {assert.ok(!h.action);continue;}
    assert.equal(h.action.power,2.2);assert.equal(h.stamina,3);
    run(g,22);assert.equal(m.poiseDamage,3);assert.equal(m.hp,48);
    run(g,100);assert.equal(m.hp,48);
  }
});
test('a delivered projectile interrupts a charge and holding the key cannot silently rearm it',()=>{
  const {g,h,m}=scene();
  run(g,30,{charge:true});shoot(g,m,'bubble',h.x,h.y-16);
  run(g,200,{charge:true});tick(g,STEP);
  assert.ok(h.hp<100);assert.equal(h.stamina,5);assert.ok(!h.action);
});
test('dash cancels only the startup or recovery of an ordinary swing',()=>{
  for(const [frame,allowed] of [[8,true],[16,false],[24,false],[36,true]]) {
    const {g,h}=scene();g.slimes=[];run(g,frame,{slash:true});tick(g,STEP,{dash:true});
    assert.equal(!!h.dash,allowed);assert.equal(!!h.action,!allowed);
  }
  const {g,h}=scene();run(g,84,{charge:true});tick(g,STEP);
  run(g,36);tick(g,STEP,{dash:true});assert.ok(!h.dash && h.action.heavy);
});
test('independent crit stream is saved, 5% threshold, +75% damage and extra poise, fractions retained',()=>{
  const {g}=scene();g.combatSeed=115;
  for(let i=0;i<4;i++)swing(g);
  const loaded=createGame(snapshot(g));
  const a=swing(g);assert.equal(a.critical,true);assert.equal(a.power,1.75);
  assert.equal(a.poise,2);assert.deepEqual(swing(loaded),a);
  let count=0;
  for(let i=0;i<100000;i++)if(swing(g).critical)count++;
  assert.ok(count>4700 && count<5300);
  const target={};
  assert.equal(Array.from({length:10},()=>swordDamage(target,1.1)).reduce((x,y)=>x+y),11);
});
test('G in the session spends only on release, losing focus cancels preparation',()=>{
  for(const blur of [true,false]) {
    const key='foxlight.valley.v1',data=new Map([[key,JSON.stringify(snapshot(createGame()))]]);
    const s=session({storage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),probe(){}},sound:{enable(){},play(){}}});
    s.frame(1,512,288);s.keyDown('KeyG');
    for(let i=1;i<=18;i++)s.frame(1+i*50,512,288);
    if(blur){s.blur();s.keyDown('Escape');}
    s.release('KeyG');s.frame(951,512,288);s.save();
    assert.equal(JSON.parse(data.get(key)).stamina,blur?5:3);
  }
});

test('breaking poise with a charged hit moves the stunned target but respects a wall',()=>{
  for(const wall of [false,true]) {
    const {g}=scene();
    const m=creature('mantis',540,208,'mushroom');
    g.slimes=[m];m.freeze=5;
    g.map.baseAt=(x,y)=>y>=208 || wall && x===560?'stone':null;
    run(g,84,{charge:true});run(g,22);
    assert.ok(m.stun>0 && m.knock>200);m.freeze=0;
    run(g,36);assert.ok(m.stun>0);
    if(wall)assert.equal(m.x,548);else assert.ok(m.x>565);
  }
});
