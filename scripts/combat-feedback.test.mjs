import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { renderer } from '../game/render.js';
import { Screen, c } from '../game/art.js';
import { sample } from '../game/audio.js';
import { drawGuard } from '../game/defense.js';
import { drawDamageEdges, drawImpact, impactCanvas, mobImpact } from '../game/combat-feedback.js';

function duel(id='boar',gap=40) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.cam=244;
  g.combatSeed=1;
  g.slimes=[creature(id,500+gap,208,'valley',g)];
  return g;
}
const app={mode:'play',px:-1,py:-1};
const count=(pixels,color)=>pixels.reduce((n,p)=>n+(p===c(color)),0);

test('ordinary hit flashes the actual sprite briefly, charged misses have no contact or shake',()=>{
  for(const miss of [false,true]){
    const g=duel(),m=g.slimes[0],draw=renderer();
    if(miss)g.h.face=-1;
    for(let i=0;i<(miss?106:22);i++)tick(g,STEP,miss?{charge:i<84}:{slash:true});
    assert.equal(g.shake,0);
    assert.equal(g.effects.some(a=>a.id==='hit'),!miss);
    assert.equal(g.effects.some(a=>a.id==='impact'),false);
    if(miss){
      assert.equal(m.impactAt,undefined);
      assert.ok(g.h.action.strong);
      continue;
    }
    assert.equal(m.impactAt,g.t);
    const bright=count(draw(g,app).data,0xffeffcff);
    assert.ok(bright>count(draw({...g,slimes:[{...m,impactAt:undefined}]},app).data,0xffeffcff)+20);
    const b=new Screen();
    assert.equal(impactCanvas(b,m,g.t+.06),b);
  }
});

test('critical charged hit on armor shows both sprays below the boar warning',()=>{
  const g=duel(),m=g.slimes[0],draw=renderer();
  g.combatSeed=1972;
  m.modifiers=['armored'];
  for(let i=0;i<106;i++)tick(g,STEP,{charge:i<84});
  assert.ok(g.shake>0 && m.warning && g.h.action.critical);
  const fx=g.effects.find(a=>a.id==='impact');
  assert.ok(fx.armor && fx.critical);
  const frame=draw(g,app).data.slice();
  const plain=draw({...g,effects:g.effects.filter(a=>a!==fx)},app).data;
  const warning=c(Math.sin(g.t*18)>0?'fff0a0':'f3b357');
  assert.ok(count(plain,warning)>8);
  assert.ok(plain.every((p,i)=>p!==warning || frame[i]===p));
  const b=new Screen(100,100);
  drawImpact(b,{...fx,x:50,y:50,t:.12},0);
  assert.ok(count(b.data,'ffb21f')>5 && count(b.data,'c0dde7')>2);
  b.data.fill(0);
  drawImpact(b,{...fx,x:50,y:50,t:.32},0);
  assert.ok(!b.data.some(Boolean));
});

test('crab armor accounts for impact direction even if damage rounds up',()=>{
  for(const [state,x,armor] of [['idle',110,true],['idle',90,false],['shell',90,true],['opening',110,false]]) {
    const g={effects:[],t:1},m={id:'crab',ai:{state},dir:1,x:100};
    mobImpact(g,m,208,1,1,1,null,x);
    assert.equal(!!g.effects[0]?.armor,armor);
  }
});

test('only lost HP lights all four edges, fading without covering the center',()=>{
  for(const [barrier,inv,hp] of [[0,0,94],[5,0,97],[0,1,100]]){
    const g=duel('slime',8);
    g.h.barrier=barrier;
    g.h.inv=inv;
    tick(g,STEP,{});
    assert.equal(g.h.hp,hp);
    const b=new Screen(120,80);
    drawDamageEdges(b,g);
    for(const i of [60,120*79+60,120*40,120*40+119])assert.equal(!!b.data[i],hp<100);
    assert.equal(b.data[120*40+60],0);
    b.data.fill(0);
    drawDamageEdges(b,{...g,t:g.t+.25});
    assert.ok(!b.data.some(Boolean));
  }
});

test('successful parry rings once and its arc stays on the original contact side',()=>{
  const g=duel('slime',8);
  g.slimes[0].phase=.9;
  tick(g,STEP,{guard:true});
  assert.equal(g.heroHitAt,undefined);
  assert.equal(g.slimes[0].impactAt,undefined);
  assert.deepEqual(g.sounds.filter(s=>s==='parry'),['parry']);
  const ring=sample('parry');
  assert.ok(ring.every(Number.isFinite) && ring.some(v=>Math.abs(v)>.1));
  assert.ok(ring.some((v,i)=>v!==sample('hit')[i]));
  const b=new Screen(96,64);
  drawGuard(b,{...g.h,face:-1},48,48);
  assert.ok(count(b.data,'fff7ac')>30);
  assert.ok(b.data.every((p,i)=>!p || i%96>48));
});

test('#441 · quiet ticks reuse empty lists and active effects expire in order',()=>{
  const g=createGame();
  g.slimes=[];
  const lists=['effects','particles','texts'];
  const quiet=()=>{
    const empty=lists.map(k=>g[k]);
    tick(g,STEP);
    lists.forEach((key,i)=>{
      assert.equal(g[key].length,0);
      assert.equal(g[key],empty[i],key);
    });
  };
  quiet();
  for(const [x,life] of [[1,STEP*1.5],[2,STEP/2],[3,STEP*1.5]]){
    g.effects.push({id:'hit',x,y:200,t:1.7-life});
    g.particles.push({x,y:200,vx:0,vy:1,life});
    g.texts.push({x,y:200,str:'-1',life});
  }
  tick(g,STEP);
  for(const key of lists)assert.deepEqual(g[key].map(item=>item.x),[1,3]);
  assert.equal(g.particles[0].y,200+STEP);
  assert.equal(g.texts[0].y,200-30*STEP);
  tick(g,STEP);
  quiet();
});
