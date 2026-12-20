import assert from 'node:assert/strict';
import {stride, stridePixels} from './stride.mjs';

export function checkStride(manifest) {
  assert.equal(manifest.stridePixels,stridePixels);
  const count=manifest.count;
  assert.equal(count,12);
  for(const direction of [1,-1]) for(let offset=0;offset<count;offset++){
    const stance=[];
    for(let i=0;i<=count;i++){
      const tick=count-offset+i;
      const root=Math.round(tick*stridePixels/count);
      const {dx,up}=stride({walk:1,i:tick%count},offset,4);
      const x=direction*(root+dx);
      if(i<=6){
        assert.equal(up,0);
        assert.equal(x,stance[0]??x,'foot slipped on ground');
      }else{
        assert.ok(i===count?up===0:up>0);
        assert.ok(direction*(x-stance.at(-1))>0,'foot swung backwards');
      }
      stance.push(x);
    }
    assert.equal(stance[12]-stance[0],direction*stridePixels);
  }
  assert.deepEqual(stride({walk:0,i:3},0,3),{dx:0,up:0});
}
