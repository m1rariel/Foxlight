import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { tickMob } from '../game/mob-ai.js';
import { hunterDamage, hunterContact, drawHunter } from '../game/frost-hunters.js';
import { blocked } from '../game/terrain.js';
import { renderer } from '../game/render.js';

function scene(id='leopard',gap=40,cycle=0,ceiling=false) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,biomeAt:()=> 'frost',baseAt:(_,y)=>y>=208 || ceiling && y<144?'stone':null};
  const m=creature(id,620,ceiling?161:208,'frost');m.dir=1;g.slimes=[m];
  m.ai={state:'idle',time:0,hunterCycle:cycle};
  Object.assign(g.h,{x:620+gap,y:208,grounded:true,face:-1});
  const step=()=>{g.t+=STEP;return tickMob(g,m,STEP);};
  function until(fn,limit=3000) {
    for(let i=0;i<limit;i++){const hit=step();assert.ok(!blocked(g,m.x,m.y,12,17),`${id} embedded`);if(fn(hit))return;}
    assert.fail(`${id}: ${m.ai?.state}/${m.ai?.hunterMove}; ${m.x},${m.y}`);
  }
  return {g,m,h:g.h,step,until};
}
const ink={line(){},r(){},p(){},oval(){}};

test('leopard opens its tails, locks an ambush leap and hits only on descent; a late reversal escapes',()=>{
  for(const evade of [false,true]) {
    const {g,m,h,until,step}=scene();
    until(()=>m.warning);assert.equal(m.ai.hunterMove,'leap');
    let lines=0;drawHunter({...ink,line(){lines++;}},m,m.x,m.y,0,g);assert.ok(lines>=3);
    const target=m.ai.hunterLandingX;
    until(()=>m.attacking);assert.ok(m.vy<0);assert.equal(step(),false);
    if(evade)h.x=m.x-60;
    let hit=false;until(value=>{hit||=value;return m.ai.state==='recover';});
    assert.equal(hit,!evade);assert.equal(m.ai.hunterLandingX,target);
  }
});

test('leopard has two separately warned claw strikes, three in rage, then an opening',()=>{
  for(const fraction of [1,.1]) {
    const {m,until,step}=scene('leopard',34,1);m.hp=m.maxHp*fraction;
    const seen=[];let old=false;
    for(let i=0;i<1500 && m.ai.state!=='recover';i++) {
      step();if(m.warning && !old)seen.push(m.ai.hunterMove);old=m.warning;
    }
    assert.deepEqual(seen,Array(fraction===.1?3:2).fill('claws'));
    assert.equal(m.ai.state,'recover');assert.ok(!m.attacking);
  }
});

test('vault crosses the hero, lands before a separately signalled turn and tail sweep',()=>{
  const {g,m,h,until}=scene('leopard',40,2);
  until(()=>m.warning);assert.equal(m.ai.hunterMove,'vault');
  until(()=>m.warning && m.ai.hunterMove==='tail');
  assert.ok(m.grounded);assert.ok(m.x>h.x+20);assert.equal(m.ai.dir,-1);
  until(()=>m.attacking);assert.equal(hunterContact(g,m),true);
  h.x=m.x+60;assert.equal(hunterContact(g,m),false);
});

test('low ceiling cancels the leap choice without passing through terrain',()=>{
  const {g,m,until}=scene();
  g.map.baseAt=(_,y)=>y>=208 || y<176?'stone':null;
  until(()=>m.warning);assert.equal(m.ai.hunterMove,'claws');
  until(()=>m.ai.state==='recover');assert.equal(m.y,208);
});

test('repeated swings trigger a bounded evasive move; a single swing does not',()=>{
  for(const repeated of [false,true]) {
    const {g,m,h}=scene('leopard',38,1);
    for(let i=0;i<50;i++) {h.action=repeated&&i===20?{tool:0}:h.action??{tool:0};g.t+=STEP;tickMob(g,m,STEP);}
    assert.equal(m.ai.defenseDelay>0,repeated);
    assert.ok(!blocked(g,m.x,m.y,12,17));
  }
});

test('centipede compresses segments before poisonous jaws; a side change escapes its committed direction',()=>{
  for(const evade of [false,true]) {
    const {g,m,h,until}=scene('centipede',40);
    until(()=>m.warning);assert.equal(m.ai.hunterMove,'jaws');
    let marks=0;drawHunter({...ink,r(){marks++;}},m,m.x,m.y,0,g);assert.ok(marks);
    if(evade)h.x=m.x-55;
    let hit=false;until(value=>{hit||=value;return m.ai.state==='recover';});assert.equal(hit,!evade);
  }
});

test('centipede drops from a supported ceiling with falling particles and loses grip on removal',()=>{
  for(const mode of ['stay','evade','remove']) {
    const {g,m,h,until,step}=scene('centipede',0,0,true);
    until(()=>m.warning);assert.equal(m.ai.hunterMove,'drop');
    let marks=0;drawHunter({...ink,r(){marks++;}},m,m.x,m.y,0,g);assert.ok(marks);
    if(mode==='evade')h.x+=44;
    if(mode==='remove')g.map.baseAt=(_,y)=>y>=208?'stone':null;
    let hit=false;until(value=>{hit||=value;return m.ai.state==='recover';});
    if(mode!=='remove')assert.equal(hit,mode==='stay');
    for(let i=0;i<90 && !m.grounded;i++)step();assert.equal(m.y,208);
  }
});

test('a coiled centipede protects its body and then opens without a damaging ring',()=>{
  const {g,m,until,step}=scene('centipede',34,2);
  until(()=>m.ai.state==='shell');assert.equal(hunterContact(g,m),false);
  assert.equal(hunterDamage(m,4,m.x+40),2);
  let shapes=0;drawHunter({...ink,oval(){shapes++;}},m,m.x,m.y,0,g);assert.equal(shapes,2);
  until(()=>m.ai.state==='opening');assert.equal(hunterDamage(m,2,m.x),2);
  for(let i=0;i<20;i++)assert.equal(step(),false);
});

test('head and tail are more vulnerable than middle, with integer fractional carry',()=>{
  for(const side of [-1,1]) {
    const {m}=scene('centipede');assert.equal(hunterDamage(m,2,m.x),2);
    assert.equal(hunterDamage(m,2,m.x+side*20),3);
    assert.deepEqual([hunterDamage(m,1,m.x+side*20),hunterDamage(m,1,m.x+side*20)],[1,2]);
  }
});

test('lost plates are visibly different and a wounded centipede pursues faster',()=>{
  const distances=[],patterns=[];
  for(const fraction of [1,5/11]) {
    const {g,m,step}=scene('centipede',145);m.hp=m.maxHp*fraction;
    const calls=[];drawHunter({line(...a){calls.push(['line',...a]);},r(...a){calls.push(['r',...a]);},p(...a){calls.push(['p',...a]);},oval(){}},m,m.x,m.y,0,g);
    patterns.push(calls);
    const x=m.x;for(let i=0;i<60;i++)step();distances.push(m.x-x);
  }
  assert.notDeepEqual(patterns[0],patterns[1]);assert.ok(distances[1]>distances[0]*1.2);
});

test('hunter tells respect pack reservations, loss of sight, freeze and stun',()=>{
  for(const id of ['leopard','centipede']) {
    const {g,m,h,until,step}=scene(id);
    m.pack={canAttack:false,x:m.x,y:m.y};for(let i=0;i<90;i++)step();assert.ok(!m.warning && !m.attacking);
    m.pack=null;until(()=>m.warning);const time=m.ai.time;
    m.freeze=.2;step();assert.equal(m.ai.time,time);assert.ok(!m.warning && !m.attacking);
    m.freeze=0;h.shadow=3;step();assert.ok(!m.warning && !m.attacking);
    m.stun=.2;assert.equal(step(),false);
  }
});

test('real input escapes leap, claws, vault-tail and jaws after their signals',()=>{
  for(const [id,cycle,kind] of [['leopard',0,'leap'],['leopard',1,'claws'],['leopard',2,'vault'],['centipede',0,'jaws']]) {
    const {g,m,h}=scene(id,40,cycle);
    for(let i=0;i<240 && !m.warning;i++)tick(g,STEP);
    assert.equal(m.ai.hunterMove,kind);
    for(let i=0;i<300 && m.ai.state!=='recover';i++)tick(g,STEP,{right:true});
    assert.equal(h.hp,100,kind);assert.equal(m.ai.state,'recover');
  }
});

test('actual jaws apply poison; falling body and leopard claws do not',()=>{
  for(const [id,cycle,ceiling,kind] of [['centipede',0,false,'jaws'],['centipede',0,true,'drop'],['leopard',1,false,'claws']]) {
    const {g,m,h}=scene(id,ceiling?0:40,cycle,ceiling);
    for(let i=0;i<500 && h.hp===100;i++)tick(g,STEP);
    assert.ok(h.hp<100,kind);assert.equal(!!h.conditions?.poison,kind==='jaws',kind);
  }
});

test('reload carries centipede armour fractions, but drops pending attacks and transient rage poses',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  const x=-6000,m=creature('centipede',x,g.map.ground(x),'frost');g.slimes=[m];
  hunterDamage(m,1,x+20);m.hp=2;m.ai={state:'warning',hunterMove:'jaws'};
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g)))).slimes.find(m=>m.id==='centipede');
  assert.ok(next);assert.equal(next.shellRemainder,50);assert.equal(next.hp,2);assert.equal(next.ai,undefined);
});

test('shared renderer supports hunter signals, shedding and death without drawing residual overlays',()=>{
  const {g,m,until}=scene('centipede');delete g.map.biomeAt;const draw=renderer();until(()=>m.warning);
  assert.doesNotThrow(()=>draw(g,{mode:'play'}));m.hp=2;assert.doesNotThrow(()=>draw(g,{mode:'play'}));
  m.hp=0;m.respawn=24;let marks=0;drawHunter({line(){marks++;},r(){marks++;},p(){marks++;},oval(){marks++;}},m,m.x,m.y,0,g);
  assert.equal(marks,0);
});

test('a running reversal and ordinary jump evade the locked ambush instead of changing its landing',()=>{
  const {g,m,h}=scene('leopard',40);
  for(let i=0;i<10;i++)tick(g,STEP,{right:true});
  assert.ok(m.warning);const landing=m.ai.hunterLandingX;
  for(let i=0;i<220 && m.ai.state!=='recover';i++)tick(g,STEP,{left:h.x>m.x-60,jump:i>=25 && i<85});
  assert.equal(m.ai.state,'recover');assert.equal(h.hp,100);assert.equal(m.ai.hunterLandingX,landing);
});

test('wounded leopard reloads its HP but starts without a committed vault, observed flurry or pending tail strike',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:42});
  const x=-6000,m=creature('leopard',x,g.map.ground(x),'frost');g.slimes=[m];
  m.hp=1;m.ai={state:'warning',hunterMove:'vault',hunterLandingX:x+50};m.observation={flurry:true};
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g)))).slimes.find(m=>m.id==='leopard');
  assert.ok(next);assert.equal(next.hp,1);assert.equal(next.ai,undefined);assert.equal(next.observation,undefined);
});


test('a real hit emits finite plate fragments instead of leaving an everlasting shedding effect',()=>{
  const {g,m}=scene('centipede');m.hp=2;m.hitAt=g.t;
  const count=()=>{let lines=0;drawHunter({...ink,line(){lines++;}},m,m.x,m.y,0,g);return lines;};
  const fresh=count();g.t+=.6;assert.ok(fresh>count());
});


test('cover turns the leopard approach into a slower stalk toward the last seen point without attacking through rock',()=>{
  const {g,m,h,step}=scene('leopard',145);
  step();const x=m.x;
  g.map.baseAt=(u,y)=>y>=208 || u>=660 && u<676 && y>=160?'stone':null;
  for(let i=0;i<30;i++)step();
  assert.ok(m.ai.hunterStalk);assert.ok(m.x>x && m.x<648);
  assert.ok(!m.warning && !m.attacking);
  assert.equal(h.hp,100);
});
