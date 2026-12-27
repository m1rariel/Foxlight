import test from 'node:test';
import assert from 'node:assert/strict';
import { RAMP } from 'pixelfx';
import { surface, c } from '../game/art.js';
import { drawFang } from '../game/fang-art.js';

const x=150, y=240, offset=-160, axis=y+offset-17;
const attack=(fangMove,t,face=1)=>({
  fangBlade:true,fangTier:fangMove==='pull'?6:5,face:-face,
  action:Object.freeze({fangMove,face,t}),
});
function render(h,time=1) {
  const b=surface(301,128);
  b.offsetY=offset;
  drawFang(b,Object.freeze(h),x,y,time);
  assert.equal(b.offsetY,offset);
  return b;
}
const at=(b,u,v)=>b.data[(axis+v)*b.w+x+u];
function extent(b) {
  let right=0, height=0;
  for(let i=0;i<b.data.length;i++) if(b.data[i]) {
    right=Math.max(right,i%b.w-x);
    height=Math.max(height,Math.abs(Math.floor(i/b.w)-axis));
  }
  return {right,height};
}

test('no effect for unrelated equipment, inactive jaws, expired moves or wrong tier',()=>{
  for(const h of [{},{fangTier:6,maw:0},{fangTier:5,maw:2},{fangTier:6,maw:1,fangBlade:false},
    {...attack('pull',.18),fangTier:5},{...attack('bite',.18),fangTier:6},
    {...attack('bite',.18),fangTier:4},attack('bite',.35),attack('pull',-.01),
    {...attack('pull',.18),fangBlade:false}]) {
    assert.ok(!render(h).data.some(Boolean));
  }
});

test('living maw breathes on the two-second timer and shows the rainbow around an open gap',()=>{
  const h={fangTier:6,fangBlade:true,face:1,maw:2};
  const open=render(h);
  for(const color of RAMP.candy) assert.ok(open.data.includes(color>>>0));
  assert.equal(at(open,37,0),0);
  assert.notDeepEqual(open.data,render({...h,maw:1.875}).data);
  assert.notDeepEqual(open.data,render(h,1.25).data);
  assert.ok(render({...h,maw:.001}).data.some(Boolean));
  assert.deepEqual(render(h).data,open.data);
});

for(const [move,limit] of [['pull',59],['bite',118]]) {
  test(move+' reaches its limit at 0.18s, closes and retracts',()=>{
    const windup=render(attack(move,.10)), hit=render(attack(move,.18));
    assert.equal(extent(hit).right,limit);
    assert.ok(extent(windup).height>extent(hit).height);
    assert.ok(extent(render(attack(move,.17))).right<limit);
    assert.ok(extent(render(attack(move,.27))).right<limit);
    assert.equal(at(hit,limit-5,0),c('ffffff'));
    if(move==='pull') {
      assert.equal(at(hit,46,0),c('d52e67'));
      assert.ok(hit.data.includes(RAMP.candy[4]>>>0));
    } else {
      assert.ok(hit.data.includes(RAMP.blood[4]>>>0));
      assert.ok(!hit.data.includes(c('d52e67')));
    }
    for(let i=0;i<=35;i++) assert.ok(extent(render(attack(move,i/100))).right<=limit);
  });

  test(move+' mirrors on the action face and applies the camera offset once',()=>{
    for(const time of [.09,.18,.31]) {
      const right=render(attack(move,time)), left=render(attack(move,time,-1));
      assert.ok(right.data.some(Boolean));
      for(let v=0;v<right.h;v++) for(let u=0;u<right.w;u++) {
        const pixel=right.data[v*right.w+u];
        assert.equal(pixel,left.data[v*left.w+2*x-u]);
        if(pixel) assert.ok(u>x && Math.abs(v-axis)<=32);
      }
    }
  });
}
