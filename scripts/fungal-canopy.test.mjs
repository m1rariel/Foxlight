import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame,tick,STEP,snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { tickMob } from '../game/mob-ai.js';
import { snailDamage,drawCanopy,tickTrail } from '../game/fungal-canopy.js';
import { tickSpores } from '../game/spores.js';
import { renderer } from '../game/render.js';

function scene(id,dy=0,gap=0,ceiling=false) {
  const g=createGame();
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208 || (ceiling && y<144)?'stone':null};
  const m=creature(id,620,208-dy,'mushroom');
  g.slimes=[m];Object.assign(g.h,{x:620+gap,y:208,grounded:true,face:-1});
  const step=()=>{g.t+=STEP;return tickMob(g,m,STEP);};
  function until(fn,limit=900) {
    for(let i=0;i<limit;i++) if(fn(step()))return;
    assert.fail(JSON.stringify(m.ai));
  }
  return {g,m,h:g.h,step,until};
}
test('snail warns, falls off a real ceiling and lands, with an escape sideways',()=>{
  for(const escape of [false,true]) {
    const {g,m,h,until}=scene('snail',47,0,true);
    until(()=>m.warning);assert.equal(m.ai.canopyMove,'drop');
    let bits=0;drawCanopy({r(){bits++;}},m,0,0);assert.ok(bits);
    assert.equal(m.y,161);
    if(escape)h.x+=42;
    let contact=false;
    until(hit=>{contact||=hit;return m.ai.state==='recover';});
    assert.equal(m.y,208);assert.equal(contact,!escape);
    assert.equal(g.map.baseAt(m.x,143),'stone');
  }
});
test('shell reduces damage by 80%, opening adds 40%, critical snail emits defensive spores',()=>{
  const {m,g,until}=scene('snail',0,30);
  m.hp=1;
  until(()=>m.ai.state==='shell');
  assert.equal(g.spores.length,1);
  assert.equal(g.spores[0].kind,'poison');
  assert.equal(Array.from({length:5},()=>snailDamage(m,1)).reduce((a,b)=>a+b),1);
  until(()=>m.ai.state==='opening');
  assert.equal(snailDamage(m,5),7);
});
test('snail leaves a finite trail on the floor that slows a grounded hero but not a jumper',()=>{
  const {g,m,h,until}=scene('snail',0,100);
  until(()=>m.x>636);
  assert.ok(g.slimeTrail.length>=2);
  h.x=620;h.grounded=false;tickTrail(g,STEP);assert.ok(!h.conditions?.slow);
  h.grounded=true;tickTrail(g,STEP);assert.ok(h.conditions.slow);
  tickTrail(g,2.1);assert.equal(g.slimeTrail.length,0);
});
test('snail armour carries fractional damage across a v7 save without restoring an attack',()=>{
  const g=createGame(undefined,'fox',{generatorVersion:7,size:'small',seed:198210});
  const m=creature('snail',-3040,128,'mushroom');g.slimes=[m];
  m.ai={state:'shell'};snailDamage(m,2);
  const next=createGame(JSON.parse(JSON.stringify(snapshot(g)))).slimes.find(m=>m.id==='snail');
  assert.equal(next.shellRemainder,40);assert.equal(next.ai,undefined);
});
test('threads commit to 3–5 cells, fan spreads laterally, no hit beyond their tips',()=>{
  for(const cells of [3,4,5]) for(const fan of [false,true]) {
    const {m,h,until,step}=scene('jelly',cells*16);
    m.ai={state:'idle',time:0,canopyCycle:fan?1:0};
    until(()=>m.warning);assert.equal(m.ai.threadLength,cells*16);
    h.x+=22;until(hit=>{if(!m.attacking)return false;assert.equal(hit,fan);return true;});
    h.x=m.x;assert.ok(step());h.y=m.y+cells*16+33;assert.ok(!step());
  }
});
test('jelly cycles through four distinct warnings, rises after spores and sinks after discharge',()=>{
  const {g,m,until,step}=scene('jelly',48);
  const draw=renderer();
  for(const kind of ['threads','fan','seeds','pulse']) {
    until(()=>m.warning);assert.equal(m.ai.canopyMove,kind);
    draw(g,{mode:'play',px:-1,py:-1});
    const y=m.y;
    until(()=>m.attacking);
    assert.equal(step(),kind!=='seeds');
    until(()=>m.ai.state==='recover');
    if(kind==='seeds') {
      assert.ok(m.y<y);tickSpores(g,1);assert.equal(g.spores[0].kind,'poison');
    }
    if(kind==='pulse') {
      for(let i=0;i<80;i++)assert.ok(!step());
      assert.ok(m.y>y+20);assert.equal(m.ai.state,'recover');
    }
  }
});
test('a pack member cannot launch an unscheduled attack and a stun interrupts the tell',()=>{
  const {m,step,until}=scene('jelly',48);
  m.pack={canAttack:false,x:m.x,y:m.y};
  for(let i=0;i<180;i++){assert.ok(!step());assert.ok(!m.warning);}
  m.pack=null;until(()=>m.warning);m.stun=.4;step();assert.ok(!m.warning && !m.attacking);
});
test('movement after the cue evades discharge and the hero can return during recovery',()=>{
  const {m,g,h}=scene('jelly',32);
  m.ai={state:'idle',time:0,canopyCycle:3};
  for(let i=0;i<240 && m.ai.state!=='recover';i++)tick(g,STEP,{right:i>8 && h.x<m.x+52});
  assert.equal(h.hp,100);assert.equal(m.ai.state,'recover');
  for(let i=0;i<90;i++)tick(g,STEP,{left:h.x>m.x+28,attack:true});
  assert.ok(m.hp<m.maxHp);
});
