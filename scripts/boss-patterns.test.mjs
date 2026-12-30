import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,STEP} from '../game/world.js';
import {bossNames} from '../game/gates.js';
import {attackFrame,arenaFloor,bossPosition,bossX,period,restoreFight,tickArena,warningLength,impactLength} from '../game/boss-fight.js';

const kinds=['native','melee','rush','wave','rain','split','bolt','burst'];
function battle(biome,phase=1,enhanced=false) {
  const g=createGame();
  if(enhanced)g.bossWins.add(biome);
  const x=106,s=g.expedition={portal:{biome},x,y:arenaFloor(biome,x,phase),grounded:true,vy:0};
  restoreFight(s,{hp:1,enhanced},g);
  restoreFight(s,{hp:phase===1?s.boss.maxHp:1,phase,enhanced,target:x},g);
  return {g,s};
}
for(const biome of Object.keys(bossNames)) {
  test('#562 '+biome+' · eight different attacks, reload and wrap in both phases and rematches',()=>{
    for(const phase of [1,2])for(const enhanced of [false,true]) {
      const {g,s}=battle(biome,phase,enhanced);
      const names=new Set(),seen=new Set();
      for(let i=0;i<8;i++){
        const m=s.boss;
        m.time=period(m)-warningLength;
        const frame=attackFrame(m);
        assert.equal(frame.kind,kinds[m.pattern]);
        assert.equal(frame.active,false);
        assert.ok(frame.zones.length);
        names.add(frame.name);
        seen.add(frame.kind);
        for(const t of [0,.28,.69,.97]){
          m.time=period(m)-impactLength+impactLength*t;
          const active=attackFrame(m);
          assert.equal(active.active,true);
          assert.ok(Math.abs(active.progress-t)<1e-8);
          for(const z of active.zones)assert.ok(frame.zones.some(w=>w.left<=z.left && w.right>=z.right && w.low<=z.low && w.high>=z.high));
          restoreFight(s,JSON.parse(JSON.stringify(m)),g);
          assert.deepEqual(attackFrame(s.boss),active);
          assert.equal(bossPosition(s.boss),bossPosition(m));
        }
        s.boss.time=period(m)-STEP;
        tickArena(g,s,{},STEP);
        assert.equal(s.boss.time,0);
      }
      assert.equal(names.size,8);
      assert.deepEqual(seen,new Set(kinds));
      assert.equal(s.boss.pattern,0);
    }
  });

  test('#562 '+biome+' · charge stays on the platform and inside its warning at both walls',()=>{
    for(const phase of [1,2])for(const target of [-218,218]){
      const m={arena:biome,target,phase,pattern:2};
      m.time=period(m)-warningLength;
      const [path]=attackFrame(m).zones;
      let far=0,last=bossX;
      for(let i=0;i<=96;i++) {
        m.time=period(m)-warningLength+i*STEP;
        const x=bossPosition(m);
        assert.equal(arenaFloor(biome,x,phase),arenaFloor(biome,bossX,phase));
        assert.ok(Math.abs(x)<=218 && Math.abs(last-x)<20);
        for(const z of attackFrame(m).zones)assert.ok(z.left>=path.left && z.right<=path.right);
        far=Math.max(far,Math.abs(x-bossX));
        last=x;
      }
      assert.ok(far>=50);
      assert.ok(Math.abs(last-bossX)<1e-8);
    }
  });

  test('#562 '+biome+' · hit boxes cause one hit and the matching defense avoids it',()=>{
    const {g,s}=battle(biome);
    for(let pattern=0;pattern<8;pattern++)for(const dodge of [false,true]){
      const m=s.boss;
      Object.assign(m,{pattern,hit:false,inv:0,target:106,time:period(m)-warningLength});
      const {signature}=attackFrame(m);
      const x=pattern===5 && !signature && !dodge?attackFrameAtSplit(m):106;
      Object.assign(s,{x,grounded:true,y:arenaFloor(biome,x,1),vy:0});
      g.h.hp=100;
      g.h.face=1;
      let hits=0;
      for(let step=0;step<96;step++){
        const before=g.h.hp;
        const sidestep=pattern===4 || pattern===0 && biome==='desert';
        const input={jump:dodge && !sidestep && pattern!==5 && step===31,
          right:dodge && sidestep && step<(pattern===4?25:50)};
        const opening={
          tremor:{jump:!dodge && step===31},iceCeiling:{jump:!dodge && step===31},
          gaze:{left:dodge && step===0},umbra:{right:dodge && s.x<136},
          sinkingSand:{right:dodge && s.x<159},furnace:{right:dodge && s.x<166},
          thornLink:{right:dodge && s.x<148},skyMirror:{right:dodge && s.x<125},
        };
        tickArena(g,s,opening[signature]??input,STEP);
        if(g.h.hp<before){
          hits++;
          const frame=attackFrame(m);
          const height=arenaFloor(biome,s.x,1)-s.y;
          assert.ok(frame.active && frame.zones.some(z=>s.x>z.left && s.x<z.right && z.low<height+32 && z.high>height));
        }
      }
      assert.equal(hits,dodge?0:1,kinds[pattern]+' dodge='+dodge);
    }
  });
}
function attackFrameAtSplit(m) {
  const zones=attackFrame({...m,pattern:5,time:period(m)-warningLength,target:106}).zones;
  const z=zones.find(z=>z.left>106);
  return (z.left+z.right)/2;
}

test('#562 · phase change during a charge keeps the move and returns smoothly after reload',()=>{
  const {g,s}=battle('depths');
  const m=s.boss;
  Object.assign(m,{pattern:2,hp:m.maxHp/2+1,target:-150,time:period(m)-.16});
  const before=bossPosition(m);
  g.h.action={t:.18,face:-1,tool:0,power:1};
  tickArena(g,s,{},STEP);
  assert.equal(m.phase,2);
  assert.equal(m.pattern,2);
  assert.ok(Math.abs(bossPosition(m)-before)<1);
  restoreFight(s,{...m},g);
  assert.equal(bossPosition(s.boss),bossPosition(m));
  for(let i=1;i<45;i++)tickArena(g,s,{},STEP);
  assert.equal(bossPosition(s.boss),bossX);
  for(const pattern of [undefined,-1,8,2.1,'rush']) {
    restoreFight(s,{hp:1,pattern},g);
    assert.equal(s.boss.pattern,0);
  }
});
