import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, tick, STEP } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { beginGrab, tickGrab, jumpGrab, hitGrab, releaseGrab } from '../game/mob-grab.js';
import { blocked } from '../game/terrain.js';

function scene(gap=14) {
  const g = createGame();
  g.map = {...g.map, ground:()=>208, baseAt:(_x,y)=>y>=208?'stone':null};
  const m = creature('leech', 500, 208, 'jungle');
  g.slimes = [m];
  Object.assign(g.h, {x:500-gap,y:208,face:1,grounded:true});
  return {g,h:g.h,m};
}

function caught() {
  const result=scene(40);
  for(let i=0;i<300 && !result.h.grab;i++) tick(result.g,STEP);
  assert.ok(result.h.grab,'real lunge establishes a grab');
  return result;
}

test('Only the approved living holder can grab; two enemies cannot replace each other',()=>{
  const {g,h,m}=scene();
  const second=creature('leech',520,208,'jungle');
  g.slimes.push(second);
  assert.equal(beginGrab(g,{...m,id:'crab'}),false);
  assert.equal(beginGrab(g,{...m}),false);
  assert.equal(beginGrab(g,m),true);
  assert.equal(h.knock,0);
  assert.equal(beginGrab(g,second),false);
  assert.equal(h.grab.mob,m);
  assert.equal(hitGrab(g,second),false);
  assert.equal(h.grab.hits,0);
  jumpGrab(g);
  assert.equal(h.grab.jumps,1);
  assert.equal(jumpGrab(g),true);
  assert.equal(h.grab,null);
  assert.equal(h.grabGuard,3);
  assert.equal(releaseGrab(g),false);
  for(const hz of [60,120]) {
    h.grabGuard=3;
    for(let i=1;i<3*hz;i++) {
      tickGrab(g,1/hz);
      assert.equal(beginGrab(g,second),false,`${hz}Hz step ${i}`);
    }
    tickGrab(g,1/hz);
    assert.equal(h.grabGuard,0);
    assert.equal(beginGrab(g,second),true);
    releaseGrab(g);
  }
});

test('Two successful hits escape; death or stun releases immediately',()=>{
  for(const reason of ['hits','death','stun','freeze']) {
    const {g,h,m}=scene();
    beginGrab(g,m);
    if(reason==='death') m.hp=0;
    if(reason==='stun') m.stun=.5;
    if(reason==='freeze') m.freeze=.5;
    const first=hitGrab(g,m);
    if(reason==='hits') {
      assert.equal(first,false);
      assert.equal(h.grab.hits,1);
      assert.equal(hitGrab(g,m),true);
    } else assert.equal(first,true);
    assert.equal(h.grab,null);
    assert.equal(h.grabGuard,3);
  }
});

test('Grab lasts at most three seconds and the guard begins at the release instant',()=>{
  for(const hz of [60,120]) {
    const {g,h,m}=scene();
    beginGrab(g,m);
    for(let i=1;i<3*hz;i++) {tickGrab(g,1/hz);assert.ok(h.grab);}
    tickGrab(g,1/hz);
    assert.equal(h.grab,null);
    assert.equal(h.grabGuard,3);
  }
  const {g,h,m}=scene();beginGrab(g,m);tickGrab(g,3.5);
  assert.equal(h.grab,null);assert.equal(h.grabGuard,2.5);
});

test('Lost connection, protection, death and incapacitation break the hold',()=>{
  for(const reason of ['removed','distance','wall','home','beacon','heroDeath','mobDeath','stun','freeze','noclip']) {
    const {g,h,m}=scene();
    beginGrab(g,m);
    if(reason==='removed') g.slimes=[];
    if(reason==='distance') m.x+=129;
    if(reason==='wall') {
      h.x=520;m.x=560;
      g.map.baseAt=(x,y)=>y>=208||(x>=528&&x<544)?'stone':null;
    }
    if(reason==='home') h.x=260;
    if(reason==='beacon') {g.lit=true;h.x=823;m.x=830;}
    if(reason==='heroDeath') h.hp=0;
    if(reason==='mobDeath') m.hp=0;
    if(reason==='stun') m.stun=.5;
    if(reason==='freeze') m.freeze=.5;
    if(reason==='noclip') g.noclip={x:h.x,y:h.y};
    const oldX=h.x;
    tickGrab(g,STEP);
    assert.equal(h.grab,null,reason);
    assert.equal(h.grabGuard,3,reason);
    assert.equal(h.x,oldX,reason);
  }
});

test('Pull moves the hero without tunneling through a wall',()=>{
  const {g,h,m}=scene(40);
  beginGrab(g,m);const x=h.x;tickGrab(g,.1);
  assert.ok(h.x>x && h.x<=m.x-12);
  assert.equal(blocked(g,h.x,h.y),false);
  // A wall in the hero headroom need not intersect the centre-to-centre ray.
  h.x=500;m.x=550;
  g.map.baseAt=(x,y)=>y>=208||(x>=512&&x<528&&y<192)?'stone':null;
  tickGrab(g,1);
  assert.ok(h.x<=506);
  assert.equal(blocked(g,h.x,h.y),false);
  assert.equal(h.grab,null);
});

test('Real lunge hits, permits sword escape, and never repeats contact damage during holding',()=>{
  const {g,h,m}=caught();
  assert.equal(h.grab.mob,m);
  assert.equal(h.knock,0);
  const hp=h.hp;
  for(let i=0;i<100 && h.grab;i++)tick(g,STEP,{slash:true});
  assert.equal(h.grab,null);
  assert.equal(m.hp,m.maxHp-10);
  assert.equal(h.hp,hp);
  assert.ok(h.grabGuard>0);
});

test('Only actual jumps advance escape; airborne jump presses cannot count twice',()=>{
  const {g,h}=caught();
  for(let i=0;i<100 && h.grab?.jumps===0;i++)tick(g,STEP,{jump:true});
  assert.equal(h.grab?.jumps,1);
  for(let i=0;i<20;i++)tick(g,STEP,{jump:true});
  assert.equal(h.grab?.jumps,1);
  for(let i=0;i<130 && h.grab;i++)tick(g,STEP,{jump:true});
  assert.equal(h.grab,null);
  assert.ok(h.grabGuard>0);
});

test('An ordinary sword hit interrupts the visible preparation before any lunge',()=>{
  const {g,h,m}=scene(40);
  for(let i=0;i<100 && !m.warning;i++)tick(g,STEP);
  assert.equal(m.warning,true);
  let struck=false;
  for(let i=0;i<110;i++) {
    tick(g,STEP,struck?{}:{slash:true});
    assert.ok(!h.grab);
    assert.equal(h.hp,100);
    assert.equal(m.attacking,false,'the interrupted preparation never launches');
    if(!struck && m.hp<m.maxHp) {
      struck=true;
      assert.equal(m.hp,m.maxHp-10);
      assert.ok(m.stun>0,'ordinary sword breaks leech poise');
      assert.equal(m.warning,false);
    }
  }
  assert.equal(struck,true);
  assert.equal(m.stun,0,'verified through the end of the interruption');
});

test('A real jump after the lunge starts causes a miss through attack and recovery',()=>{
  const {g,h,m}=scene(40);
  for(let i=0;i<180 && !m.attacking;i++)tick(g,STEP);
  assert.equal(m.attacking,true);
  assert.equal(m.ai.state,'attack');
  const launchX=m.x;
  tick(g,STEP,{jump:true});
  assert.ok(h.vy<0 && !h.grounded,'jump is executed after launch');
  let recovered=false,finished=false;
  for(let i=0;i<240;i++) {
    tick(g,STEP);
    assert.ok(!h.grab);
    assert.equal(h.hp,100);
    assert.equal(m.didHit,false);
    if(m.ai.state==='recover') recovered=true;
    else if(recovered) {finished=true;break;}
  }
  assert.ok(m.x<launchX,'the committed lunge actually traveled');
  assert.equal(recovered,true);
  assert.equal(finished,true,'checked through the full attack and its cooldown');
});

test('Two living leeches cannot replace a holder or regrab during protection in the real world',()=>{
  const {g,h,m}=scene(40);
  const second=creature('leech',535,208,'jungle');
  g.slimes.push(second);
  let holder=null,releasedAt=null,protectedDamage=false,reacquired=false;
  let heldSteps=0,protectedSteps=0;
  for(let i=0;i<1300;i++) {
    const hp=h.hp;
    tick(g,STEP);
    assert.ok(m.hp>0 && second.hp>0,'both enemies remain alive');
    if(!holder && h.grab) holder=h.grab.mob;
    if(holder && releasedAt===null) {
      if(h.grab) {
        assert.equal(h.grab.mob,holder,'another live attacker cannot replace the holder');
        heldSteps++;
      } else {
        releasedAt=g.t;
        assert.equal(h.grabGuard,3);
      }
    } else if(releasedAt!==null) {
      const since=g.t-releasedAt;
      if(since<3-1e-8) {
        assert.ok(h.grabGuard>0);
        assert.ok(!h.grab,'successful attacks cannot bypass protection');
        protectedSteps++;
        if(h.hp<hp) protectedDamage=true;
      } else if(h.grab) {reacquired=true;break;}
    }
  }
  assert.ok(holder===m || holder===second);
  assert.ok(heldSteps>=359,'one holder survives until the three-second timeout');
  assert.ok(protectedSteps>=359,'verified the complete three-second guard');
  assert.equal(protectedDamage,true,'live enemies actually landed damage during the guard');
  assert.equal(reacquired,true,'a later real lunge can grab again after guard expiration');
});
