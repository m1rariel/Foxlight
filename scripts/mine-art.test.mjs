import test from 'node:test';
import assert from 'node:assert/strict';
import { RAMP } from 'pixelfx';
import { c, surface } from '../game/art.js';
import { drawMine, drawMineFront } from '../game/mine-art.js';

for(const [w,h] of [[512,288],[720,405]]) {
  const center=Math.floor(w/2), floor=Math.floor(h/2)+64;
  const at=(b,x,y)=>b.data[(floor+y)*w+center+x];
  const frame=(cart,speed=0,t=0,riding=false)=>{
    const b=surface(w,h), s=Object.freeze({cart,speed,riding});
    drawMine(b,s,t);
    drawMineFront(b,s,t);
    return b;
  };
  const size=w+'×'+h;
  test(size+' mine fills the screen, has continuous rails and a recessed right adit',()=>{
    // Inspect the rail before the wheels cover the contact pixels.
    const b=surface(w,h), state={cart:-120,speed:0,riding:true};
    drawMine(b,state,0);
    assert.ok(b.data.every(pixel=>(pixel>>>24)===255));
    for(let x=-120;x<=168;x++) assert.equal(at(b,x,8),RAMP.metal[5]>>>0);
    assert.equal(at(b,176,-30),c('080c19'));
    assert.notEqual(at(b,176,-30),at(b,214,-30));
    drawMineFront(b,state,0);
    assert.deepEqual(frame(-120).data,b.data);
  });

  test(size+' front covers the bottom 12 pixels only when riding',()=>{
    for(const cart of [-120,0,168]) for(const riding of [true,false]) {
      const b=surface(w,h), s={cart,riding,speed:0};
      drawMine(b,s,0);
      const mark=c('ff00ff');
      b.r(center+cart-5,floor-32,11,32,mark);
      drawMineFront(b,s,0);
      for(let x=cart-5;x<=cart+5;x++) for(let y=-32;y<0;y++)
        assert.equal(at(b,x,y)===mark,!riding || y< -12);
      assert.deepEqual(frame(cart,0,0,true).data,frame(cart).data);
    }
  });

  test(size+' lanterns flicker at rest while wheels stay still, roll and reverse',()=>{
    const a=frame(0), b=frame(0,0,.31), moved=frame(7);
    for(const [x,y] of [[-106,-76],[34,-67],[133,-55]])
      assert.notEqual(at(a,x+9,y),at(b,x+9,y));
    for(const x of [-10,10]) {
      assert.equal(at(a,x+3,3),at(b,x+3,3));
      assert.notEqual(at(a,x+3,3),at(moved,x+7+3,3));
    }
    for(const dir of [-1,1]) {
      let sparks=0;
      for(let i=0;i<8;i++) {
        const t=i/30, idle=frame(0,0,t), moving=frame(0,dir*72,t);
        for(let x=-42;x<=42;x++) for(let y=-4;y<=9;y++) {
          if(at(idle,x,y)===at(moving,x,y)) continue;
          assert.ok(x*dir<0);
          sparks++;
        }
      }
      assert.ok(sparks>0);
    }
  });
}
