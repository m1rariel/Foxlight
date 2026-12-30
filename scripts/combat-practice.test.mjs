import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, snapshot, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { levelFor, MAX_XP } from '../game/professions.js';
import { presets } from '../game/difficulty.js';
import { addStock } from '../game/inventory.js';
import { session } from '../game/session.js';

function scene(xp=0,mode=1){
  const g=createGame(undefined,'fox',undefined,presets[mode]);
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.slimes=[];
  g.professions.combat.xp=xp;
  g.combatSeed=1;
  return g;
}
function spawn(g,x=540){
  const m=creature('slime',x,208,'valley',g);
  g.slimes.push(m);
  return m;
}
function run(g,n,input={}){
  for(let i=0;i<n;i++)tick(g,STEP,input);
}
function parry(g){
  const m=spawn(g,508);
  m.phase=.9;
  tick(g,STEP,{guard:true});
  assert.ok(g.sounds.includes('parry'));
  return m;
}

test('practice crosses level five once, survives reload and unlocks a real counter in the next fight',()=>{
  const g=scene(39);
  spawn(g);
  tick(g,STEP,{slash:true});run(g,58);
  assert.equal(g.professions.combat.xp,40);
  const saved=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(levelFor(saved.professions.combat.xp),5);
  saved.slimes=[];
  const m=parry(saved);
  tick(saved,STEP,{special:true});
  assert.equal(saved.h.action.counter,true);
  run(saved,22);
  assert.equal(m.hp,10);
  assert.equal(saved.professions.combat.xp,41);
});

test('one point per struck target, zero for a miss and never above level ten',()=>{
  for(const [xp,count,result] of [[0,0,0],[0,2,2],[MAX_XP-1,2,MAX_XP],[MAX_XP,1,MAX_XP]]){
    const g=scene(xp);
    for(let i=0;i<count;i++)spawn(g,530+15*i);
    tick(g,STEP,{slash:true});run(g,60);
    assert.equal(g.professions.combat.xp,result);
    if(xp>0)assert.equal(levelFor(result),10);
  }
});

test('an arrow grants practice on impact, poison ticks do not count again',()=>{
  const g=scene();
  addStock(g,'bow',1);addStock(g,'poisonArrow',1);
  const m=spawn(g,580);
  tick(g,STEP,{cast:{kind:'poisonArrow',x:580,y:195}});
  assert.equal(g.professions.combat.xp,0);
  run(g,185);
  assert.equal(m.hp,10);
  assert.equal(g.professions.combat.xp,1);
});

test('F requires a successful parry with level five and accepts exactly one second',()=>{
  for(const [xp,delay,ok] of [[39,0,false],[40,119,true],[40,120,false]]){
    const g=scene(xp);
    parry(g);run(g,delay);
    tick(g,STEP,{special:true});
    assert.equal(!!g.h.action?.counter,ok);
  }
  const g=scene(40);
  run(g,30,{guard:true});
  spawn(g,508).phase=.9;
  tick(g,STEP,{guard:true});
  tick(g,STEP,{special:true});
  assert.ok(!g.h.action && g.h.hp<100);
});

test('F at level one finishes a weakened ordinary enemy only, respecting walls',()=>{
  for(const [hp,elite,wall,kill] of [[9,false,false,true],[10,false,false,false],[45,false,false,false],[9,true,false,false],[9,false,true,false]]){
    const g=scene(0,2),m=spawn(g);
    assert.equal(m.maxHp,45);
    Object.assign(m,{hp,elite});
    if(wall)g.map.baseAt=(x,y)=>y>=208 || x===512?'stone':null;
    tick(g,STEP,{special:true});
    assert.equal(!!g.h.action?.finish,kill);
    run(g,23);
    assert.equal(m.hp,kill?0:hp);
    assert.equal(g.professions.combat.xp,Number(kill));
  }
});

test('S+X reaches below a ledge while the normal airborne attack keeps its forward arc',()=>{
  for(const down of [false,true]){
    const g=scene();
    Object.assign(g.h,{y:130,grounded:false,vy:80});
    const below=spawn(g,504);
    tick(g,STEP,{slash:true,down});
    assert.equal(!!g.h.action.down,down);
    run(g,21);
    assert.equal(below.hp,down?20:30);
  }
});

test('F is an in-game command and Option changes walking speed through the session',()=>{
  const move=sneak=>{
    const key='foxlight.valley.v1',data=new Map([[key,JSON.stringify(snapshot(createGame()))]]);
    const play=session({storage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),probe(){}},
      sound:{enable(){},play(){}},fullscreen(){assert.fail('F toggled fullscreen')}});
    play.frame(1,512,288);
    play.keyDown('KeyF');play.release('KeyF');
    if(sneak)play.keyDown('AltLeft');
    play.keyDown('KeyD');
    for(let i=1;i<=9;i++)play.frame(1+i*50,512,288);
    play.release('KeyD');play.release('AltLeft');play.save();
    return JSON.parse(data.get(key)).x;
  };
  assert.ok(move(true)<move(false)-10);
});

test('F can follow parry without releasing Shift and cannot renew the guard window',()=>{
  const g=scene(40);
  parry(g);
  tick(g,STEP,{guard:true,special:true});
  assert.ok(g.h.action.counter && !g.h.guarding && g.h.guardHeld);
  run(g,80,{guard:true});
  assert.ok(g.h.parryTime<0 && !g.h.counterUntil);
});
