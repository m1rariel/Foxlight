import assert from 'node:assert/strict';
import { run } from './material-route.mjs';

// Cross hostile biomes with the starting sword, then line up for E.
export function approach(g,x) {
  for(let i=0;i<9500 && Math.abs(g.h.x-x)>12;i++) {
    run(g,1,{left:g.h.x>x,right:g.h.x<x,jump:g.h.grounded,slash:true});
  }
  for(let i=0;i<1200;i++) {
    const dx=x-g.h.x;
    if(Math.abs(dx)<2 && g.h.grounded && !g.h.action && Math.abs(g.h.vx)<8)return;
    const move=Math.abs(dx)>1 && (Math.abs(dx)>16 || Math.abs(g.h.vx)<20);
    run(g,1,{left:move&&dx<0,right:move&&dx>0,jump:Math.abs(dx)>16&&g.h.grounded,
      slash:Math.abs(dx)>20});
  }
  assert.fail(JSON.stringify({x,at:g.h.x,y:g.h.y}));
}
