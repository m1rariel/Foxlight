import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, STEP, tick, snapshot} from '../game/world.js';
import {creature} from '../game/encounters.js';
import {place} from '../game/grid.js';

function scene(species='fox') {
  const g=createGame(undefined,species);
  g.map={...g.map,ground:()=>208,baseAt:(_,y)=>y>=208?'stone':null};
  Object.assign(g.h,{x:500,y:208,face:1,grounded:true});
  g.slimes=[];
  return g;
}
const run=(g,n)=>{for(let i=0;i<n;i++)tick(g,STEP);};
const reload=g=>createGame(JSON.parse(JSON.stringify(snapshot(g))));
function victory(g) {
  const m=creature('boar',540,208,'valley');
  m.hp=1;m.freeze=4;
  g.slimes=[m];
  tick(g,STEP,{press:true,slash:true});
  run(g,95);
  assert.equal(m.hp,0);
}
test('single victories grant one light each only to the fox, cap at five, and persist',()=>{
  for(const species of ['fox','cat','rabbit','wolf','raccoon']) {
    const g=scene(species);
    for(let i=1;i<=6;i++) {
      victory(g);
      assert.equal(g.wisps,species==='fox'?Math.min(i,5):0);
    }
    assert.equal(reload(g).wisps,g.wisps);
    assert.equal(createGame({...snapshot(g),wisps:6}).wisps,0);
  }
});
test('false trail leaves a double at takeoff, changes enemy target, then bursts after two seconds',()=>{
  for (const id of ['slime','boar']) {
    const g=scene();
    const m=creature(id,452,208,'valley');
    g.slimes=[m];
    tick(g,STEP,{dash:true});
    run(g,23);
    assert.equal(g.decoys.length,1);
    assert.equal(g.decoys[0].x,500);
    assert.ok(g.h.x>563);
    assert.equal(m.perception.lastX,500);
    run(g,215);
    assert.equal(g.decoys.length,1);
    tick(g,STEP);
    assert.equal(g.decoys.length,0);
    assert.equal(g.effects.filter(f=>f.id==='falseTrail' && f.x===500).length,1);
    run(g,1);
    assert.equal(g.effects.filter(f=>f.id==='falseTrail').length,1);
  }
});
test('blocked view, other species and exhausted stamina cannot create a false sighting',()=>{
  const g=scene();
  const m=creature('slime',440,208,'valley');
  g.slimes=[m];
  for(const y of [176,192]) place(g.grid,464,y,'stone','front',g.map.baseAt);
  tick(g,STEP,{dash:true});
  assert.equal(m.perception.engaged,false);
  for(const species of ['fox','cat','wolf','rabbit','raccoon']) {
    const world=scene(species);
    if(species==='fox') world.h.stamina=0;
    tick(world,STEP,{dash:true});
    assert.equal(world.decoys.length,0);
  }
});
test('four lights do not revive; five are consumed once for half health on lethal damage',()=>{
  for(const n of [4,5]) {
    const g=scene();
    for(let i=0;i<n;i++)victory(g);
    g.slimes=[];
    g.h.hp=1;
    g.h.conditions={poison:{remaining:2,next:STEP}};
    tick(g,STEP);
    assert.equal(g.wisps,n===5?0:4);
    assert.equal(g.h.hp,n===5?50:0);
    assert.equal(g.respawn>0,n===4);
    if(n===5) {
      assert.equal(reload(g).wisps,0);
      g.h.hp=1;g.h.conditions.poison.next=STEP;
      tick(g,STEP);
      assert.ok(g.respawn>0);
    }
  }
});

test('reserves form around the decoy when the fox runs away',()=>{
  const g=scene();
  g.slimes=[452,425,395,365].map(x=>creature('boar',x,208,'valley'));
  tick(g,STEP,{dash:true});
  for(let i=0;i<200;i++) tick(g,STEP,{right:true});
  assert.ok(g.h.x>740);
  const reserves=g.slimes.filter(m=>m.pack && !m.pack.canAttack);
  assert.equal(reserves.length,2);
  for(const m of reserves){
    assert.equal(m.perception.lastX,g.decoys[0].x);
    assert.ok(Math.abs(m.pack.x-g.decoys[0].x)<=122);
  }
});
