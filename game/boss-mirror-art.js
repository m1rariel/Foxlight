import { mix } from './art.js';
import { effect, drawProjectile } from './effects.js';
import { mirrorLedge, mirrorMuzzle, mirrorPreparing, reflectedIce } from './boss-mirror.js';

export function serpent(p,a) {
  const {enter,open,wind,strike,change,recoil,wave}=a;
  const shade='272744',mid=a.phase===2?'6076bf':'3b7092',edge=a.phase===2?'bac3ff':'81dfeb';
  let x,y;
  const mouth=a.phase===2?5:0;
  for (let i=11;i>=0;i--) {
    const f=(11-i)/11,coil=Math.sin(f*Math.PI);
    x=38-50*f+14*coil*Math.cos(f*9)+wind*24*f-strike*28*f+recoil*16*f;
    y=-8-(12*f+(45+mouth+11*change)*coil)*enter+3*wave(4,i*.7)*f;
    y-=wind*22*f+strike*12*coil;
    const w=5+6*f, h=4+4*f;
    const dark=mix(shade,mid,f*.54),surface=mix(mid,edge,.1+f*.51);
    p.oval(dark,x,y,w+2,h+2);
    p.oval(surface,x,y-1,w,h);
    p.poly(mix(mid,edge,.42+f*.53),x-w,y-2,x,y-h-2,x+w,y-2,x+1,y+1);
    p.line(mix(edge,'f4fbff',f*.78),1,x-w*.5,y-2,x,y-h-1,x+w*.25,y-4);
  }
  const reach=x-3-6*strike+8*wind+5*recoil;
  const head=y-6-4*wind;
  const gap=3+7*open+6*strike;
  p.line(shade,9,x,y,reach+5,head+1);
  p.poly(shade,reach-16,head+1,reach-8,head-9,reach+7,head-11,reach+16,head-2,reach+9,head+5);
  p.poly(mid,reach-15,head,reach-7,head-7,reach+7,head-9,reach+13,head-3,reach+4,head+2);
  p.poly(edge,reach-7,head-7,reach+3,head-8,reach-2,head-3,reach-12,head);
  p.poly(shade,reach-12,head+gap,reach+8,head+3,reach+7,head+gap+3);
  p.line(edge,2,reach-13,head+gap,reach+5,head+gap+1,reach+9,head+4);
  p.poly('f2f8ff',reach-11,head,reach-6,head,reach-9,head+Math.min(gap,6));
  p.rect(a.phase===2?'ffd49d':'fff4c5',reach-1,head-4,4,2);
}

export function drawMirrorLedge(b,cx,floor) {
  const x=cx+mirrorLedge.left,y=floor+mirrorLedge.y,w=mirrorLedge.right-mirrorLedge.left+1;
  b.r(x,y,w,-mirrorLedge.y,'383254');
  for (let i=0;i<w;i+=8){
    b.poly('615698',x+i,y+20,x+i,y,x+i+6,y+2,x+i+7,y+12);
    b.line(x+i+1,y+1,x+i+4,y+16,'a390dc');
  }
  b.r(x,y,w,2,'d2bdff');
}

export function drawMirrorMagic(b,s,cx,floor,bossX,t) {
  const state=s.boss.mirror,copy=state.copy;
  const x=cx+bossX+mirrorMuzzle.x,y=floor+mirrorMuzzle.y;
  if (state.barrier>0) effect(b,'barrier',cx+bossX,floor,5-state.barrier);
  if (mirrorPreparing(copy)) {
    const ice=copy.kind==='ice', color=ice?'a6f7ff':'d9b8ff';
    b.glow(x,y,39,color,.44);
    b.star(x,y,7+3*Math.sin(t*16),color);
    if (ice) b.line(x,y,cx+copy.x,floor+copy.y,'a1b9d9');
  } else if (copy?.kind==='ice') {
    const shot=reflectedIce(copy,bossX);
    drawProjectile(b,{...shot,x:cx+shot.x,y:floor+shot.y},0);
  }
  for (const shot of s.boss.iceLances??[]) {
    drawProjectile(b,{...shot,x:cx+shot.x,y:floor+shot.y},0);
  }
}
