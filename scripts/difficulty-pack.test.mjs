import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,snapshot,tick,STEP} from '../game/world.js';
import {presets} from '../game/difficulty.js';
import {creature,health} from '../game/encounters.js';
import {coordinatePack} from '../game/mob-pack.js';
import {perceptionSettings,updateMobPerception} from '../game/mob-perception.js';
import {observeHero} from '../game/mob-observation.js';
import {defensiveMove} from '../game/mob-tactics.js';

function scene(rules){
  const g=createGame(JSON.parse(JSON.stringify(snapshot(createGame(undefined,'fox',undefined,rules)))));
  assert.deepEqual(g.rules,rules);
  g.map={...g.map,ground:()=>208,biomeAt:()=> 'valley',baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:640,y:208,grounded:true,face:1});
  g.slimes=[];
  const add=(id,dx)=>{
    const m=creature(id,640+dx,208,'valley',g);
    g.slimes.push(m);
    return m;
  };
  return {g,add};
}
for(const [i,rules] of presets.entries()){
  const rate=[.8,1,1.15,1.25][i];
  test('mode '+i+' same hound after reload: health, damage and time to first bite',()=>{
    const {g,add}=scene(rules),m=add('hound',20);
    assert.equal(m.hp,Math.round(health('hound')*rules.hp/100));
    tick(g,STEP);
    assert.ok(m.warning);
    assert.ok(Math.abs(m.ai.windup-.4/rate)<1e-9);
    assert.ok(Math.abs(perceptionSettings(g,m,true).reaction-.85/rate)<1e-9);
    let n=0;
    while(g.h.hp===100 && n<100){tick(g,STEP);n++;}
    assert.ok(Math.abs(n*STEP-.4/rate)<=STEP+1e-8);
    assert.equal(g.h.hp,100-[10,20,30,40][i]);
  });
  test('mode '+i+' reserve replaces a disabled front exactly on time',()=>{
    for(const cause of [{stun:1},{hp:0,respawn:24}]){
      const {g,add}=scene(rules),a=add('cobra',-24),b=add('cobra',28),c=add('cobra',-54);
      coordinatePack(g,false,STEP);
      assert.equal(c.pack.canAttack,false);
      Object.assign(a,cause);
      const steps=Math.round([.6,.3,.15,0][i]/STEP);
      for(let frame=0;frame<=steps;frame++){
        g.t=frame*STEP;
        coordinatePack(g,false,STEP);
        assert.equal(b.pack.role,'leader');
        assert.equal(c.pack.canAttack,frame===steps);
        assert.equal(c.pack.exit,b.pack.exit);
      }
    }
  });
  test('mode '+i+' adaptation changes visible flurry recognition, not motion',()=>{
    for(const gap of [1,1.3,1.44]){
      const {g,add}=scene(rules),m=add('cobra',30);
      const see=dt=>observeHero(m,g.h,updateMobPerception(g,m,dt),dt);
      g.h.action={tool:0};see(.01);
      g.h.action=null;
      for(let n=0;n<9;n++)see(gap/10);
      g.h.action={tool:0};
      const seen=see(gap/10);
      assert.equal(seen.vx,0);
      assert.equal(defensiveMove(m,seen,{hp:3})==='evade',gap<1.2*rate);
    }
  });
  test('mode '+i+' real jump escapes a mixed pack within the valley attack cap',()=>{
    const {g,add}=scene(rules),lead=add('boar',28);
    add('boar',-32);add('hedgehog',58);add('scarab',94);
    tick(g,STEP);assert.equal(lead.pack.exit,-1);
    for(let n=0;n<99;n++){
      tick(g,STEP,{jump:n===0,left:true});
      assert.ok(g.slimes.filter(m=>m.attacking).length<=2);
    }
    assert.ok(g.h.x<542 && g.h.hp===100 && !g.h.dash);
  });
}
test('independent combat overrides keep hardcore decision speed',()=>{
  const {g,add}=scene({...presets[3],hp:75,damage:50,wear:100});
  const m=add('hound',20);
  tick(g,STEP);
  assert.equal(m.hp,Math.round(health('hound')*.75));
  assert.equal(m.ai.windup,.4*(1/1.25));
  for(let n=0;n<40;n++)tick(g,STEP);
  assert.equal(g.h.hp,90);
});
