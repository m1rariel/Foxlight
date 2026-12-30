import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame,STEP,tick,snapshot } from '../game/world.js';
import { creature } from '../game/encounters.js';
import { sample } from '../game/audio.js';
import { blocked } from '../game/terrain.js';

function scene(zone='valley') {
  const g=createGame();
  g.map={...g.map,biomeAt:()=>zone,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:640,y:208,grounded:true});
  g.slimes=[];
  const add=(id,dx,y=208)=>{
    const m=creature(id,640+dx,y,zone);
    g.slimes.push(m);
    return m;
  };
  const run=(steps,input={})=>{for(let i=0;i<steps;i++)tick(g,STEP,input);};
  return {g,h:g.h,add,run};
}
const active=g=>g.slimes.filter(m=>m.attacking).length;

for(const [zone,cap] of Object.entries({valley:2,jungle:3,mushroom:3,desert:4,frost:4})) {
  test('A larger pack can reach but never exceed the attack limit in '+zone,()=>{
    const {g,h,add,run}=scene(zone);
    for(const x of [-24,24,-48,48,-74,74,-108,108])add('cobra',x);
    h.inv=10;
    let peak=0;
    for(let i=0;i<600;i++){
      run(1);
      peak=Math.max(peak,active(g));
      assert.ok(active(g)<=cap);
      for(const m of g.slimes)assert.ok(!blocked(g,m.x,m.y,12,17));
    }
    assert.equal(peak,cap);
    assert.equal(g.slimes.length,8);
    assert.ok(g.slimes.every(m=>m.hp===m.maxHp));
  });
}

test('A lower biome limit immediately applies to live attacks; slimes share the budget',()=>{
  const {g,add,run}=scene('desert');
  for(const x of [-24,24,-48,48,72])add('slime',x).phase=.88;
  run(4);assert.equal(active(g),4);
  g.map.biomeAt=()=> 'valley';
  run(1);assert.equal(active(g),2);
  assert.ok(g.slimes.every(m=>!m.attacking || m.pack.canAttack));
});

test('New leaders replace stunned and dead participants and reserves take their turns',()=>{
  const {g,add,run}=scene();
  const a=add('cobra',-24),b=add('cobra',28),c=add('cobra',-54),d=add('cobra',60);
  run(1);assert.equal(a.pack.role,'leader');
  assert.equal(b.pack.role,'pursue');
  a.stun=2;a.ai=null;
  run(1);assert.equal(a.pack,null);assert.equal(b.pack.role,'leader');assert.ok(!c.pack.canAttack);
  run(Math.round(.3/STEP));assert.ok(c.pack.canAttack);
  b.hp=0;b.respawn=24;
  run(1);assert.equal(b.pack,null);assert.equal(c.pack.role,'leader');assert.ok(!d.pack.canAttack);
  run(Math.round(.3/STEP));assert.ok(d.pack.canAttack);
  assert.equal(g.slimes.length,4);
});

test('Rear line holds back while a flyer climbs and crosses over the hero',()=>{
  const {g,add,run}=scene();
  const front=add('boar',30);add('boar',-34);
  const rear=add('scarab',62),fly=add('wasp',90,185);
  run(1);
  assert.equal(rear.pack.role,'support');
  assert.equal(fly.pack.role,'flank');
  run(88);
  assert.ok(rear.x>front.x+24);
  assert.ok(fly.y<150 && fly.x<730);
  assert.ok(g.slimes.every(m=>!m.didHit));
});

test('A real jump clears the side left for escape with no damage or dash',()=>{
  const {h,add,run}=scene();
  const lead=add('boar',28);
  add('boar',-32);add('hedgehog',58);add('scarab',94);
  run(1);assert.equal(lead.pack.exit,-1);
  run(1,{jump:true,left:true});
  run(98,{left:true});
  assert.ok(h.x<542 && h.hp===100 && !h.dash);
});

test('Howl recruits a hidden existing hound only, never summons or targets another species',()=>{
  const {g,add,run}=scene('desert');
  const caller=add('hound',135),ally=add('hound',380),other=add('hedgehog',415);
  run(2);
  assert.ok(caller.howlUntil>g.t);
  assert.equal(g.sounds.filter(x=>x==='howl').length,1);
  assert.ok(sample('howl').some(x=>x!==0));
  assert.ok(ally.perception.searching && !ally.perception.visible);
  assert.equal(other.perception.engaged,false);
  run(110);
  assert.ok(ally.x<1020 && ally.perception.visible);
  assert.equal(g.slimes.length,3);
  const alone=scene();alone.add('hound',70);alone.run(3);
  assert.ok(!alone.g.sounds.includes('howl'));
  assert.equal(alone.g.slimes.length,1);
});

test('Spacing preserves solid walls, hero-only targeting and transient roles',()=>{
  const {g,add,run}=scene();
  const a=add('cobra',-30),b=add('hedgehog',-36);
  run(1);
  assert.ok(Math.abs(a.x-b.x)>=24);
  assert.equal(a.ai.targetX,g.h.x);
  assert.equal(b.ai.targetX,g.h.x);
  assert.ok(!JSON.stringify(snapshot(g)).includes('"pack":'));
  assert.ok(a.hp===a.maxHp && b.hp===b.maxHp);
});

test('Crowds spread outwards on both sides; solid rock cannot be crossed',()=>{
  for(const dir of [-1,1]){
    const {g,add,run}=scene();
    for(let i=0;i<4;i++)add('hedgehog',dir*35);
    run(1);
    const xs=g.slimes.map(m=>m.x).sort((a,b)=>a-b);
    for(let i=1;i<xs.length;i++)assert.ok(xs[i]-xs[i-1]>=24);
  }
  const {g,add,run}=scene();
  g.map.baseAt=(x,y)=>x>=704||y>=208?'stone':null;
  const a=add('cobra',36),b=add('cobra',46);
  run(1);
  assert.ok(b.x<=692 && b.x-a.x>=24 && !blocked(g,b.x,b.y,12,17));
});

test('Airborne reserve takes the open flank while a feint draws out the hero',()=>{
  const {add,run}=scene();
  add('golem',35);add('golem',-40);
  const feint=add('hedgehog',70),fly=add('wasp',85,175);
  run(1);
  assert.equal(feint.pack.role,'feint');
  const start=feint.x;
  run(55);
  const near=feint.x;
  run(63);
  assert.ok(near<start && feint.x>near && !feint.attacking);
  assert.ok(fly.x<640 && fly.y<150);
});

test('Pressure from rock propagates through the whole row on either side',()=>{
  for(const dir of [-1,1]){
    const {g,h,add,run}=scene();
    g.map.baseAt=(x,y)=>y>=208 || (dir===1?x>=704:x<576)?'stone':null;
    h.inv=10;
    for(let i=0;i<6;i++)add('cobra',dir*40);
    for(let step=0;step<120;step++){
      run(1);
      const xs=g.slimes.map(m=>m.x).sort((a,b)=>a-b);
      for(let i=1;i<xs.length;i++)assert.ok(xs[i]-xs[i-1]>=24-1e-8,xs.join());
      assert.ok(g.slimes.every(m=>!blocked(g,m.x,m.y,12,17)));
    }
  }
});

test('A point-blank scarab yields to an approaching boar before attacking',()=>{
  for(const dir of [-1,1]){
    const {add,run}=scene();
    const rear=add('scarab',25*dir),front=add('boar',70*dir);
    add('boar',-90*dir);
    run(60);
    assert.ok((rear.x-front.x)*dir>=24-1e-8,[front.x,rear.x].join());
    assert.notEqual(rear.pack.role,'leader');
  }
});
