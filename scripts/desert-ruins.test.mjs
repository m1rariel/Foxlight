import {addStock} from '../game/inventory.js';
import {editPack} from '../game/pack-controls.js';
import {series} from '../game/series.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP, snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { tickMob, mobStats } from '../game/mob-ai.js';
import { drawRuins, ruinsContact } from '../game/desert-ruins.js';
import { blocked } from '../game/terrain.js';
import { slimePose } from '../game/slime-motion.js';
import { renderer } from '../game/render.js';
import { updateMobPerception } from '../game/mob-perception.js';

function stageEquipment(g,weapon,metal) {
  const items={mainHand:weapon,...Object.fromEntries(Object.entries(series)
    .filter(([,part])=>part.metal===metal && ['head','body','gloves','legs','feet','cloak'].includes(part.kind))
    .map(([item,part])=>[part.kind,item]))};
  for(const [slot,item] of Object.entries(items)) {
    assert.equal(addStock(g,item,1),1);
    const app={};
    editPack(g,app,'cell:'+g.pack.cells.findIndex(c=>c?.item===item));
    assert.ok(editPack(g,app,'wear:'+slot));
  }
}

function scene(id='vulture',gap=45,y=id==='vulture'?144:208) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  const m=creature(id,620,y,'desert');g.slimes=[m];
  Object.assign(g.h,{x:620+gap,y:208,grounded:true,face:-1});
  return {g,m,h:g.h};
}
function until(g,m,fn,input=()=>({}),limit=2500) {
  for(let i=0;i<limit;i++) {
    tick(g,STEP,input());
    assert.ok(!blocked(g,m.x,m.y,12,17),`${m.id} at ${m.x},${m.y}`);
    if(fn())return;
  }
  assert.fail(`${m.id} ${m.ai?.state}/${m.ai?.ruinsMove}; mob=${m.x},${m.y}; hero=${g.h.x},${g.h.y}`);
}
const follow=(h,m)=>({left:h.x>m.x+34,right:h.x<m.x+26});

test('vulture waits for a busy moment, warns by mask and shadow, then commits a diagonal led dive',()=>{
  const {g,m,h}=scene();
  for(let i=0;i<30;i++)tick(g,STEP);
  assert.equal(m.warning,false);
  until(g,m,()=>m.warning,()=>({slash:true,right:true}));
  assert.equal(m.ai.ruinsMove,'dive');assert.ok(m.ai.targetX>h.x);
  let lines=0;drawRuins({line:()=>lines++},m,m.x,m.y,0,g);assert.ok(lines>=3);
  const target=[m.ai.targetX,m.ai.targetY];
  until(g,m,()=>m.attacking,()=>({left:true}));
  assert.deepEqual([m.ai.targetX,m.ai.targetY],target);
  assert.ok(m.ai.vx && m.ai.vy>0);
});

test('actual movement avoids a locked dive that damages a stationary hero',()=>{
  for(const evade of [false,true]) {
    const {g,m,h}=scene();until(g,m,()=>m.warning);const hp=h.hp;
    until(g,m,()=>m.ai.state==='recover',()=>({right:evade}));
    assert.equal(h.hp===hp,evade);
  }
});

test('vulture alternates dive and low claw sweep with distinct warnings and dust',()=>{
  const {g,m,h}=scene(),moves=[],render=renderer();let warned=false;
  for(let i=0;i<1500 && moves.length<2;i++) {
    tick(g,STEP,follow(h,m));
    if(m.warning && !warned) {moves.push(m.ai.ruinsMove);render(g,{mode:'play',px:-1,py:-1});}
    warned=m.warning;
  }
  assert.deepEqual(moves,['dive','sweep']);
  until(g,m,()=>m.attacking);
  assert.equal(m.ai.vy,0);assert.ok(Math.abs(m.y-h.y)<24);
  let lines=0;drawRuins({line:()=>lines++},m,m.x,m.y,0,g);assert.ok(lines>=4);
});

test('naturally reached low sweep damages a stationary hero while reversal escapes',()=>{
  for(const evade of [false,true]) {
    const {g,m,h}=scene();
    until(g,m,()=>m.warning && m.ai.ruinsMove==='sweep',()=>follow(h,m));
    const hp=h.hp;
    until(g,m,()=>m.ai.state==='recover',()=>({right:evade}));
    assert.equal(h.hp===hp,evade);
  }
});

test('a sword strike during the low approach breaks the vulture warning before its claws activate',()=>{
  const {g,m,h}=scene();
  until(g,m,()=>m.warning && m.ai.ruinsMove==='sweep',()=>follow(h,m));
  const hp=m.hp;
  until(g,m,()=>m.hp<hp,()=>({...follow(h,m),slash:true}));
  assert.equal(m.ai.state,'recover');assert.equal(m.attacking,false);
});

test('new cover stops a committed dive and concealment cancels its approach',()=>{
  for(const mode of ['wall','shadow']) {
    const {g,m,h}=scene();until(g,m,()=>m.warning);
    if(mode==='shadow')h.shadow=3;
    else {
      until(g,m,()=>m.attacking);
      const edge=Math.ceil((m.x+14)/16)*16;
      g.map.baseAt=(x,y)=>y>=208 || x>=edge && x<edge+16?'stone':null;
    }
    const before=JSON.stringify(snapshot(g).grid);
    for(let i=0;i<90;i++)tick(g,STEP);
    assert.equal(h.hp,100,mode);assert.equal(m.attacking,false);
    assert.equal(JSON.stringify(snapshot(g).grid),before);
  }
});

test('wounded vulture abandons a warning and flies away; freezing and stun suppress tells',()=>{
  const {g,m,h}=scene();until(g,m,()=>m.warning);const time=m.ai.time;
  m.freeze=.3;for(let i=0;i<12;i++)tick(g,STEP);assert.equal(m.ai.time,time);
  m.freeze=0;m.stun=.3;tick(g,STEP);assert.equal(m.warning,false);assert.equal(m.attacking,false);
  m.stun=0;m.hp=1;const x=m.x,y=m.y;
  for(let i=0;i<20;i++)tick(g,STEP);
  assert.equal(m.ai.ruinsMove,'retreat');assert.equal(m.attacking,false);
  assert.ok(Math.abs(m.x-h.x)>Math.abs(x-h.x));assert.ok(m.y<y);
});

test('scarab creation warns before a real ball appears and alternates pushing and releasing',()=>{
  const {g,m,h}=scene('scarab',80),render=renderer();
  until(g,m,()=>m.warning);assert.equal(m.ai.ruinsMove,'ball');
  assert.equal(g.balls?.length||0,0);
  let shapes=0;drawRuins({oval:()=>shapes++,line:()=>shapes++},m,m.x,m.y,0,g);assert.ok(shapes>=2);
  render(g,{mode:'play',px:-1,py:-1});
  until(g,m,()=>m.attacking);assert.equal(m.ai.ruinsBalls,1);assert.equal(g.balls.length,1);
  assert.ok(m.ai.vx>0);assert.equal(ruinsContact(g,m),false);
  until(g,m,()=>m.warning && m.ai.ruinsMove==='ball',()=>({right:h.x<m.x+80,left:h.x>m.x+90}));
  until(g,m,()=>m.attacking);assert.equal(m.ai.ruinsBalls,2);assert.equal(m.ai.vx,0);
});

test('sword input interrupts creation before release and no invisible ball remains',()=>{
  const {g,m,h}=scene('scarab',56);until(g,m,()=>m.warning);assert.equal(m.ai.ruinsMove,'ball');
  const hp=m.hp;
  until(g,m,()=>m.hp<hp,()=>({left:h.x>m.x+26,slash:true}));
  assert.equal(m.ai.state,'recover');assert.equal(m.attacking,false);
  assert.equal(g.balls?.length||0,0);
});

test('scarab creation pauses while frozen and cancels on concealment or stun without release',()=>{
  for(const mode of ['shadow','stun']) {
    const {g,m,h}=scene('scarab',80);until(g,m,()=>m.warning);
    const time=m.ai.time;m.freeze=.3;
    for(let i=0;i<12;i++)tick(g,STEP);assert.equal(m.ai.time,time);
    m.freeze=0;
    if(mode==='shadow')h.shadow=3;else m.stun=.5;
    for(let i=0;i<24;i++)tick(g,STEP);
    assert.equal(m.attacking,false);assert.equal(g.balls?.length||0,0);
  }
});

test('scarab head and legs each warn, hit and can be answered with movement',()=>{
  for(const kind of ['head','legs']) for(const evade of [false,true]) {
    const {g,m,h}=scene('scarab',34);
    until(g,m,()=>m.warning && m.ai.ruinsMove===kind,()=>follow(h,m));
    const hp=h.hp;
    until(g,m,()=>m.ai.state==='recover',()=>({right:evade}));
    assert.equal(h.hp===hp,evade,`${kind}, evade=${evade}`);
  }
});

test('scarab shell has a timed opening and repeated sword hits still wear it down',()=>{
  const {g,m,h}=scene('scarab',26);m.hp=m.maxHp/2;
  until(g,m,()=>m.ai.state==='shell');const at=[m.x,m.y];
  for(let i=0;i<12;i++)tick(g,STEP);
  assert.deepEqual([m.x,m.y],at);
  const hp=m.hp;
  until(g,m,()=>m.shellRemainder>0,()=>({slash:true}));
  assert.equal(m.ai.state,'shell');assert.equal(m.hp,hp-1);
  until(g,m,()=>m.ai.state==='opening');
  assert.equal(m.attacking,false);
  until(g,m,()=>m.hp<hp,()=>({slash:true}));
  assert.ok(h.hp>0);
});

test('sword input stuns both ruins creatures and death ends the hit and decorative tell',()=>{
  for(const id of ['vulture','scarab']) {
    const {g,m,h}=scene(id,26,208);
    stageEquipment(g,'gearR047','copper');
    // Leave room for the vulture to retreat between sword swings.
    const chase=()=>({...(id==='vulture'?{left:h.x>m.x+44,right:h.x<m.x+36}:follow(h,m)),slash:true});
    until(g,m,()=>m.stun>0,chase);assert.equal(m.attacking,false);
    until(g,m,()=>m.respawn>0,chase,4000);
    assert.equal(slimePose(m,g.t)?.state,'death');const hp=h.hp;
    for(let i=0;i<110;i++)tick(g,STEP);
    assert.equal(slimePose(m,g.t),null);assert.equal(h.hp,hp);
    let marks=0;drawRuins({line:()=>marks++,oval:()=>marks++},m,m.x,m.y,0,g);assert.equal(marks,0);
  }
});

test('ruins pack reservation prevents attacks and one stalled frame cannot skip warning',()=>{
  const {g,m}=scene('scarab',80);
  updateMobPerception(g,m,1/120);
  m.pack={canAttack:false,x:620,y:208};
  m.packSense={visible:true,engaged:true,reaction:1};tickMob(g,m,1/120);
  assert.equal(m.warning,false);assert.equal(g.balls?.length||0,0);
  m.pack.canAttack=true;m.packSense={visible:true,engaged:true,reaction:1};
  tickMob(g,m,.5);assert.equal(m.warning,true);assert.equal(g.balls?.length||0,0);
});

test('a sword hit on a closed scarab shell keeps its fractional damage after loading v7',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:302082});
  const m=creature('scarab',3424,320,'desert');
  m.hp=20;g.slimes=[m];
  Object.assign(g.h,{x:3392,y:320,grounded:true,face:1});
  until(g,m,()=>m.shellRemainder>0,()=>({slash:true}));
  assert.equal(m.ai.state,'shell');
  assert.equal(m.shellRemainder,50);
  const loaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  const beetle=loaded.slimes.find(v=>v.id==='scarab');
  assert.equal(beetle.shellRemainder,50);
  assert.equal(beetle.ai,undefined);
  const remaining=beetle.hp;
  until(loaded,beetle,()=>beetle.hp<remaining,()=>({slash:true}));
  assert.equal(beetle.hp,remaining-2);
  assert.equal(beetle.shellRemainder,0);
});
