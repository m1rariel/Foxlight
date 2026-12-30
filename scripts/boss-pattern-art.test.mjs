import test from 'node:test';
import assert from 'node:assert/strict';
import { Screen, c } from '../game/art.js';
import { bossNames } from '../game/gates.js';
import { attackFrame, arenaFloor, period } from '../game/boss-fight.js';
import { drawBossAttack } from '../game/boss-attack-art.js';
import { drawBoss } from '../game/boss-portrait.js';

const ids=Object.keys(bossNames);
const cx=256,floor=208;
function frame(arena,phase,pattern,left,target) {
  return Object.freeze({arena,phase,pattern,target,time:period({arena,phase})-left,intro:0,change:1});
}

for(const phase of [1,2])test('telegraphs and moving fronts match the combat volume on every platform, phase '+phase,()=>{
  const b=new Screen();
  for(const id of ids)for(let pattern=1;pattern<8;pattern++)
    for(const target of [-208,37,206])for(const left of [.8,.36,.3,.2,.08,.005]){
      const m=frame(id,phase,pattern,left,target);
      const {zones,active}=attackFrame(m);
      const edge=c(active?'ff684f':'ffd886');
      b.data.fill(0);
      drawBossAttack(b,id,m,cx,floor);
      const label=JSON.stringify(m);
      for(let x=-cx;x<cx;x++){
        const column=zones.filter(z=>x>=Math.round(z.left) && x<=Math.round(z.right));
        const bottom=floor+arenaFloor(id,x,phase);
        for(let y=0;y<b.h;y++){
          const pixel=b.data[y*b.w+x+cx];
          if(pixel && !column.some(z=>bottom-y<=Math.round(z.high) && bottom-y>Math.round(z.low)))
            assert.fail(label+' spill '+[x,y]);
        }
        for(const z of column) {
          const base=bottom-Math.round(z.low)-1;
          assert.equal(b.data[base*b.w+x+cx],edge,label+' base '+x);
        }
      }
    }
});

test('each attack changes the boss silhouette with the ambient clock frozen',()=>{
  const b=new Screen(256,210);
  for(const phase of [1,2])for(const id of ids)for(const left of [.4,.275]){
    const silhouettes=new Set();
    for(let i=0;i<8;i++){
      const m=frame(id,phase,i,left,0);
      b.data.fill(0);
      drawBoss(b,id,128,188,.27,phase,1,false,false,m);
      const shape=Buffer.from(b.data.map(pixel=>Number(!!pixel))).toString('base64');
      assert.ok(!silhouettes.has(shape),id+' '+left+' pattern '+i);
      silhouettes.add(shape);
    }
  }
});
