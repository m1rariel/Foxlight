import {restoreFight} from '../game/boss-fight.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { renderer } from '../game/render.js';
import { Screen, c } from '../game/art.js';
import { drawMimic } from '../game/desert-mimic.js';
import { drawTail } from '../game/scorpion-tail.js';import { mobBarOffset, drawImpact } from '../game/combat-feedback.js';
import { viewport } from '../game/viewport.js';

const minimum={numbers:false,bars:false,elite:false,flashes:false,trails:false,edges:false,shake:0,particles:'off'};
function scene() {
  const g=createGame(),draw=renderer(),app={mode:'play',px:-1,py:-1};
  const m=creature('boar',g.h.x+70,g.h.y,'valley',g);
  g.slimes=[m];
  return {g,m,app,frame:combatOptions=>draw(g,Object.assign(app,{combatOptions})).data.slice()};
}
const count=(pixels,color)=>pixels.reduce((n,p)=>n+(p===c(color)),0);

test('enemy HP appears on damage, lasts through pursuit and expires three seconds after combat',()=>{
  const {g,m,frame}=scene();
  m.hp--;
  const plain=()=>count(frame({bars:false}),'ff646f');
  const shown=()=>count(frame(),'ff646f')>plain();
  assert.equal(shown(),false);
  m.damagedAt=g.t=0;
  assert.ok(shown());
  g.t=3;
  assert.equal(shown(),false);
  g.t=7;m.perception={engaged:true};
  assert.ok(shown());
  m.lastCombatAt=g.t;m.perception.engaged=false;
  g.t=9.999;
  assert.ok(shown());
  g.t=10;
  assert.equal(shown(),false);
});

test('elite frame uses both modifiers, minimum effects retain the warning and giant body',()=>{
  const {g,m,frame}=scene();
  m.hp--;m.damagedAt=g.t;
  Object.assign(m,{modifiers:['giant','armored'],warning:true,ai:{dir:1,state:'warning',move:'charge',time:.1,windup:.3}});
  const normal=frame(),plain=frame({elite:false}),min=frame(minimum);
  for(const color of ['ffae42','b6d4e8'])assert.ok(count(normal,color)>count(plain,color));
  const tell=Math.sin(g.t*18)>0?'fff0a0':'f3b357';
  assert.ok(count(min,tell)>8);
  m.modifiers=[];
  assert.notDeepEqual(min,frame(minimum));
});

test('Mimic health, coins and motion streaks toggle independently of tongue warning',()=>{
  const m={hp:13,maxHp:15,modifiers:['armored'],warning:true,ai:{dir:1,mimicMove:'tongue',time:.1,windup:.3}};
  function paint(options) {
    const b=new Screen(192,128);
    drawMimic(b,m,45,100,0,options);
    return b.data;
  }
  const visible=paint(),hidden=paint(minimum);
  assert.equal(count(visible,'ffdf82'),8);
  assert.equal(count(visible,'b6d4e8'),104);
  assert.equal(count(hidden,'ffdf82'),0);
  assert.equal(count(hidden,'ff8b84'),7);
  m.warning=false;m.attacking=true;m.ai.mimicMove='rush';m.ai.vx=240;
  const coins=paint({...minimum,particles:'high'}),lines=paint({...minimum,trails:true});
  assert.ok(count(coins,'ffb842')>0 && !count(coins,'dd8246'));
  assert.ok(count(lines,'dd8246')>0 && !count(lines,'ffb842'));
});

test('flashes, edges, dash streaks, numbers and camera change the frame independently',()=>{
  const {g,m,app,frame}=scene();
  g.heroHitAt=m.impactAt=g.t=Math.PI/254;
  g.h.dash=.1;
  g.shake=.125;
  g.texts=[{x:m.x,y:m.y-80,str:'23',col:'ffffff',combat:true},{x:m.x,y:m.y-62,str:'+1',col:'12ffff'}];
  const min=frame(minimum),left=app.cam;
  assert.ok(count(min,'12ffff')>0);
  for(const key of ['flashes','edges','trails','numbers'])assert.notDeepEqual(frame({...minimum,[key]:true}),min,key);
  frame();assert.equal(app.cam,left+1);
  frame({shake:1});assert.equal(app.cam,left+2);
  assert.equal(viewport(g).x,left+1);
});

test('particle density reduces armor and critical sprays without changing the simulation',()=>{
  const impact={x:50,y:50,dir:1,t:.12,armor:true,critical:true};
  const [high,low,off]=['high','low','off'].map(quality=>{
    const b=new Screen(100,100);
    drawImpact(b,impact,0,quality);
    return b.data.filter(Boolean).length;
  });
  assert.ok(high>low && low>off);
  assert.equal(off,0);
});

test('the health strip stays above the scorpion tail throughout both windups',()=>{
  const b=new Screen(192,96);
  for(const venomMove of ['sting','arc'])for(const venomHeavy of [false,true]) {
    const m={id:'scorpion',hp:1,warning:true,ai:{state:'warning',windup:100,venomMove,venomHeavy}};
    const top=88-mobBarOffset(m);
    for(let time=0;time<=100;time++) {
      m.ai.time=time;
      b.data.fill(0);
      drawTail(b,m,96,88);
      for(let y=top;y<top+5;y++)
        assert.ok(!b.data.subarray(y*b.w+84,y*b.w+109).some(Boolean),venomMove+' '+time);
    }
  }
});

test('arena dash, boss flash and local damage text respond independently',()=>{
  const {g,frame}=scene();
  g.greenPortal={claimed:false};
  g.t=.012;
  const s=g.expedition={portal:{biome:'valley',color:'red'},shakeUntil:g.t+.11,
    criticalHit:{at:g.t,x:80,y:-24,dir:1},x:-40,y:0,grounded:true,vy:0};
  restoreFight(s,{hp:10},g);
  s.boss.hurt=.16;
  g.h.dash=.17;
  s.combatTexts=[{str:'-5',col:'ff665f',x:0,y:-60,life:.8}];
  const plain=frame(minimum);
  for(const [key,value] of Object.entries({trails:true,flashes:true,numbers:true,particles:'high',shake:1})) {
    assert.ok(frame({...minimum,[key]:value}).some((v,i)=>v!==plain[i]),key);
  }
});
