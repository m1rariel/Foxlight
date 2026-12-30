import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen } from '../game/art.js';
import { bossNames } from '../game/gates.js';
import { drawBoss, bossPose } from '../game/boss-portrait.js';
import { stageEntrance, rushTrail, impactKick } from '../game/boss-stage.js';
import { drawArena } from '../game/boss-arena.js';
import { attackFrame, period, arenaFloor, bossX, bossPosition } from '../game/boss-fight.js';
import { drawWild } from '../game/boss-wild-fx.js';
import { drawMyth } from '../game/boss-myth-fx.js';

const ids=Object.keys(bossNames);
const state=(arena,pattern,left,phase=1)=>{
  const m={arena,phase,intro:0,target:42,pattern,change:1,hp:100};
  return Object.freeze({...m,time:period(m)-left});
};
const mask=b=>Buffer.from(b.data.map(v=>Number(!!v))).toString('base64');

test('#564 · each rig has its own phrasing but makes contact on the same simulation step',()=>{
  const curves=new Set();
  for(const id of ids){
    const pose=left=>bossPose(.2,1,1,false,state(id,1,left));
    curves.add([.61,.39,.35,.15,.07].map(t=>[pose(t).wind,pose(t).snap]).flat().join());
    assert.equal(pose(.3).snap,1,id);
    assert.ok(pose(.001).snap<.001,id);
    assert.equal(pose(.81).wind,0,id);
    assert.equal(pose(.35).kind,'melee');
  }
  assert.equal(curves.size,ids.length);
});

test('#564 · entrance scenery is distinct without colour, stays above the floor and fades away',()=>{
  const shapes=new Set();
  for(const id of ids){
    const b=new Screen(),x=256+bossX,y=208+arenaFloor(id,bossX,1);
    // Compare against a plain backdrop subjected to the exact same dimming.
    b.r(0,0,b.w,b.h,'161235');
    const before=b.data.slice();
    stageEntrance(b,id,x,y,{intro:.7,phase:1});
    const dim=b.data[0];
    assert.deepEqual(b.data.subarray(y*b.w),before.subarray(y*b.w));
    for(let i=0;i<b.data.length;i++)if(i>=y*b.w || b.data[i]===dim)b.data[i]=0;
    assert.ok(b.data.filter(Boolean).length>300,id);
    shapes.add(mask(b));
    const after=b.data.slice();
    stageEntrance(b,id,x,y,{phase:2,change:1});
    assert.deepEqual(b.data,after);
  }
  assert.equal(shapes.size,ids.length);
});

test('#564 · rush echoes respect settings, reload, floor, HUD and the reflection pause',()=>{
  for(const id of ids){
    const m=state(id,2,.17,2),y=208+arenaFloor(id,bossX,2);
    const layer=new Screen();
    rushTrail(layer,m,256,y,6);
    assert.ok(layer.data.some(Boolean),id);
    assert.ok(!layer.data.subarray(0,68*layer.w).some(Boolean));
    const scene=(boss,trails)=>{
      const b=new Screen();
      drawArena(b,{t:6,bossWins:new Set()},{portal:{biome:id},boss},true,false,256,{trails,particles:'off'});
      return b.data;
    };
    const active=scene(m,true);
    assert.deepEqual(active,scene(JSON.parse(JSON.stringify(m)),true));
    assert.notDeepEqual(active,scene(m,false));
    const paused={...m,mirror:{copy:{kind:'ice'}}};
    layer.data.fill(0);
    rushTrail(layer,paused,256,y,6);
    assert.ok(!layer.data.some(Boolean));
    assert.equal(impactKick(paused),0);
    for(let pattern=0;pattern<8;pattern++){
      const tell=state(id,pattern,.31);
      assert.equal(impactKick(tell),0);
      assert.ok(Math.abs(impactKick(state(id,pattern,.26)))<4);
    }
    assert.ok(attackFrame(m).active);
  }
});

// Give all eight artists identical dimensions and no terrain. A tint swap,
// a wider damage zone or an arena-dependent border cannot pass this test.
test('#564 · each move has eight different animated sprites without palette or hitbox outlines',()=>{
  const sizes={melee:[82,32],rush:[44,30],wave:[36,22],rain:[30,24],split:[36,100],bolt:[22,24],burst:[36,24]};
  for(const [kind,[w,h]] of Object.entries(sizes))for(const phase of [1,2])for(const active of [false,true]){
    const sprites=new Set();
    for(const id of ids){
      const paint=['valley','mushroom','jungle','crystal'].includes(id)?drawWild:drawMyth;
      const b=new Screen(w+1,active?h:kind==='rain'?120:h);
      const frames=[.19,.47,.81].map(progress=>{
        b.data.fill(0);
        paint(b,id,w,b.h,1,{kind,active,progress},phase);
        assert.ok(b.data.some(Boolean),[id,kind,phase,active,progress].join());
        return mask(b);
      });
      assert.ok(new Set(frames).size>=2,'static '+[id,kind,phase,active]);
      sprites.add(frames.join());
    }
    assert.equal(sprites.size,8,[kind,phase,active].join());
  }
});

test('#564 · raised arms, wings and horns clear the attack caption in both directions',()=>{
  const b=new Screen(224,176);
  for(const id of ids)for(const phase of [1,2])for(const target of [-120,180])
    for(let pattern=0;pattern<8;pattern++)for(const tick of [0,24,49,60,74,89]){
      const m={...state(id,pattern,.8-tick/120,phase),target};
      const x=Math.round(bossPosition(m)),floor=208+arenaFloor(id,x,phase);
      b.data.fill(0);
      drawBoss(b,id,112,170,1+tick/120,phase,1,false,false,m);
      for(let y=47;y<68;y++){
        const row=(170+y-floor)*b.w;
        const left=Math.max(0,112-x-100),right=Math.min(b.w,112-x+101);
        if(b.data.subarray(row+left,row+right).some(Boolean))
          assert.fail(JSON.stringify({id,phase,target,pattern,tick,x,y}));
      }
    }
});
