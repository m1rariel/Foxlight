import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, STEP } from '../game/world.js';
import { attackFrame, arenaFloor, bossX, period, restoreFight, tickArena, warningLength } from '../game/boss-fight.js';
import { duel } from '../game/boss-duels.js';

const rotation={desert:[3,5,7],frost:[3,4,7],jungle:[3,5,7],crystal:[3,5,6]};
test('#566 · twelve distinct second-phase moves stay inside their tells, including wall targets',()=>{
  const signatures=new Set();
  for(const [arena,patterns] of Object.entries(rotation))for(const pattern of patterns) {
    const m={arena,pattern,phase:1,target:106};
    m.time=period(m)-warningLength;
    const opening={desert:7,frost:4,jungle:3,crystal:6};
    assert.equal(!!attackFrame(m).signature,opening[arena]===pattern);
    m.phase=2;
    m.time=period(m)-warningLength;
    const frame=attackFrame(m);
    assert.ok(frame.signature && frame.hint && frame.zones.length);
    signatures.add(frame.signature);
    for(const plant of arena==='jungle'?[true,false]:[false])for(let target=-224;target<=224;target+=2) {
      Object.assign(m,{target,plant});
      const tell=duel(m,bossX,false,0).zones;
      assert.ok(tell.length);
      for(const z of tell)assert.ok(z.right>z.left && z.right-z.left<=480 && z.low>=0 && z.high<=140);
      for(let step=0;step<=36;step++)for(const z of duel(m,bossX,true,step/36).zones) {
        assert.ok(z.left<z.right && z.low<z.high);
        assert.ok(tell.some(w=>w.left<=z.left && w.right>=z.right && w.low<=z.low && w.high>=z.high));
      }
    }
  }
  assert.equal(signatures.size,12);
});

// Begin on the first frame of the warning. Only normal player inputs are
// applied until the attack has ended, including the full 36-step impact.
function play(arena,pattern,x,controls=()=>({}),iceVx=0) {
  const g=createGame(),s=g.expedition={portal:{biome:arena},x,y:arenaFloor(arena,x,2),vy:0,grounded:true,iceVx};
  restoreFight(s,{hp:100,phase:2,pattern,target:x,change:1,plant:arena==='jungle'},g);
  const m=s.boss,hp=g.h.hp;
  m.time=period(m)-warningLength;
  for(let i=0;i<96;i++)tickArena(g,s,controls(i,s),STEP);
  assert.equal(m.time,0);
  return {hit:g.h.hp<hp,plant:m.plant};
}
const jump=i=>({jump:i===31});
const walk=goal=>(i,s)=>({left:s.x>goal+1,right:s.x<goal-1});

test('#566 · the King makes the player follow shelter, then flee the marked sinkhole',()=>{
  for(const x of [-218,106,218]){
    const dir=x>bossX?-1:1;
    assert.ok(play('desert',3,x,jump).hit);
    assert.ok(!play('desert',3,x,walk(x+dir*40)).hit);
    assert.ok(play('desert',7,x,jump).hit);
    assert.ok(!play('desert',7,x,walk(x+dir*56)).hit);
    assert.equal(play('desert',5,x).hit,x!==106);
    assert.ok(!play('desert',5,x,walk(bossX)).hit);
  }
});

test('#566 · the Devourer senses sliding after key release and punishes jumping under the ice',()=>{
  assert.ok(play('frost',3,90,jump).hit);
  assert.ok(!play('frost',3,90,()=>({left:true})).hit);
  assert.ok(play('frost',7,20,undefined,140).hit);
  assert.ok(!play('frost',7,20,i=>({left:i<55}),140).hit);
  assert.ok(play('frost',4,90,jump).hit);
  assert.ok(!play('frost',4,90).hit);
});

test('#566 · a sword cut breaks both flower attacks, while running feeds the closing jaws',()=>{
  for(const pattern of [3,7]){
    assert.deepEqual(play('jungle',pattern,72,jump),{hit:true,plant:true});
    assert.deepEqual(play('jungle',pattern,72,i=>({left:i===0,slash:i===1})),{hit:false,plant:false});
  }
  assert.ok(!play('jungle',5,72).hit);
  assert.ok(play('jungle',5,72,walk(130)).hit);
});

test('#566 · the Serpent reflects shots at two heights and splits the target about the arena centre',()=>{
  const relay={arena:'crystal',target:100,pattern:3};
  const wave=t=>duel(relay,bossX,true,t).zones[0];
  assert.ok(wave(.25).left>wave(.5).left && wave(.5).left<wave(.75).left);
  assert.ok(play('crystal',3,100).hit);
  assert.ok(!play('crystal',3,100,jump).hit);
  assert.ok(play('crystal',5,18,walk(-18)).hit);
  assert.ok(!play('crystal',5,18,walk(-48)).hit);
  for(const [x,goal] of [[-218,-190],[21,0],[22,42],[100,bossX],[130,150],[218,190]]){
    assert.ok(play('crystal',6,x).hit);
    assert.ok(!play('crystal',6,x,walk(goal)).hit);
  }
});
