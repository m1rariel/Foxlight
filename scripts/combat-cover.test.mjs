import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,tick,snapshot,STEP} from '../game/world.js';
import {creature,health} from '../game/encounters.js';
import {shoot} from '../game/jungle-shots.js';
import {cloud} from '../game/spores.js';
import {BEACON} from '../game/valley.js';

function scene(x=500,wall=0) {
  const g=createGame(undefined,'cat');
  g.map={...g.map,ground:()=>208,baseAt:(x,y)=>y>=208 || (wall && x===512 && y>=208-wall)?'stone':null};
  Object.assign(g.h,{x,y:208,grounded:true,face:1});
  g.knowsSpark=g.lit=true;
  const m=creature('snail',x+48,208,'mushroom');
  m.freeze=2;g.slimes=[m];
  return {g,m,h:g.h};
}
function run(g,n,first={}) {
  for(let i=0;i<n;i++)tick(g,STEP,i?{}:first);
}
for(const weapon of ['sword','spark']) {
  const fire=(m)=>weapon==='sword'?{slash:true}:{cast:{x:m.x,y:191}};
  test(weapon+' cannot attack from the protected edge of home or beacon, even after leaving it',()=>{
    for(const x of [282,BEACON+93,283,BEACON+94]) {
      const {m,g,h}=scene(x);
      tick(g,STEP,fire(m));
      if(weapon==='spark')h.x+=14;
      run(g,50);
      assert.equal(m.hp,x===282||x===BEACON+93?m.maxHp:m.maxHp-14,String(x));
    }
  });
  test(weapon+' and an incoming shot respect a full wall and pass through an open gap',()=>{
    for(const height of [32,0]) {
      const {m,g,h}=scene(500,height);
      shoot(g,m,'venom',h.x,h.y-16);
      run(g,60,fire(m));
      assert.equal(m.hp,height?m.maxHp:m.maxHp-14);
      assert.equal(h.hp,height?100:80);
      assert.equal(g.enemyShots.length,0);
    }
  });
}
test('a launched shot and lingering ground spores hurt a hidden Cat, R cannot refresh it',()=>{
  const {g,h,m}=scene();
  shoot(g,m,'venom',h.x,h.y-16);g.slimes=[];
  run(g,54,{ability:true});
  assert.equal(h.hp,80);assert.ok(h.shadow>0);
  cloud(g,h.x,h.y-16,'slow');tick(g,STEP);
  assert.ok(h.conditions.slow);
  run(g,427);assert.equal(h.shadow,0);
  tick(g,STEP,{ability:true});assert.equal(h.shadow,0);
  const reloaded=createGame(JSON.parse(JSON.stringify(snapshot(g))));
  assert.equal(reloaded.h.shadowCooldown,h.shadowCooldown);
  reloaded.slimes=[];
  run(reloaded,957);assert.ok(reloaded.h.shadowCooldown>0);
  tick(reloaded,STEP,{ability:true});assert.equal(reloaded.h.shadow,4);
});
test('a spell ends shadow on launch, only that cast triples, resource alone refuses a cast',()=>{
  const {g,h,m}=scene();
  g.knowsSpark=false;g.bag[3]=1;
  const cast={x:m.x,y:m.y-12};
  tick(g,STEP,{ability:true,cast});
  assert.equal(h.shadow,4);assert.equal(g.sparks.length,0);
  g.knowsSpark=true;
  tick(g,STEP,{cast});assert.equal(h.shadow,0);assert.equal(g.sparks[0].power,3);
  tick(g,STEP,{cast});assert.equal(g.sparks[1].power,1);
});
test('a shot stops at protected ground, an ordinary swing cannot turn it around',()=>{
  for(const x of [265,BEACON+79,500]) {
    const {g,h,m}=scene(x);
    shoot(g,m,'bubble',h.x,h.y-16);
    run(g,42,{slash:true});assert.ok(g.enemyShots[0].vx<0);
    run(g,55);assert.equal(g.enemyShots.length,0);assert.equal(h.hp,x===500?86:100);
  }
});

test('walking after casting a vertical Spark does not move the impact to a vulnerable segment',()=>{
  for(const right of [false,true]) {
    const {g,h,m}=scene(540);
    Object.assign(h,{y:96,grounded:false});
    Object.assign(m,creature('centipede',540,208,'frost'),{freeze:3});
    tick(g,STEP,{ability:true,cast:{x:540,y:192}});
    for(let i=0;i<48;i++)tick(g,STEP,{right});
    assert.equal(m.hp,m.maxHp-30);assert.equal(m.shellRemainder,0);
    if(right)assert.ok(h.x>555);
  }
});
