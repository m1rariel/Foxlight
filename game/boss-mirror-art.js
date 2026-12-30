import { mix } from './art.js';
import { effect, drawProjectile } from './effects.js';
import { mirrorLedge, mirrorMuzzle, mirrorPreparing, reflectedIce } from './boss-mirror.js';

export function serpent(p,a) {
  const {enter,open,wind,strike,change,recoil,wave}=a;
  const shade='272744',mid=a.phase===2?'6076bf':'3b7092',edge=a.phase===2?'bac3ff':'81dfeb';
  const {snap,progress}=a;
  const strikeHead=a.kind==='melee'?0:strike;
  const dart=a.kind==='rush'?snap-wind:0;
  const ripple=a.kind==='wave'?snap+wind:0;
  const crest=a.kind==='rain'?wind-snap:0;
  const mirror=a.kind==='split'?wind+snap:0;
  const beam=a.kind==='bolt'?wind-snap:0;
  const shatter=a.kind==='burst'?snap-wind:0;
  let x,y;
  const mouth=a.phase===2?5:0;
  for (let i=11;i>=0;i--) {
    const f=(11-i)/11,coil=Math.sin(f*Math.PI);
    const tail=(1-f)**2,phase=f*11-progress*6.28;
    // Pivot the tail independently. In flight the S bend straightens behind
    // the jaw, while the wave runs in the opposite direction down the spine.
    const previousX=x,previousY=y;
    x=38-50*f+(14-10*dart)*coil*Math.cos(f*9)+wind*24*f-strikeHead*21*f+
      (recoil*16-a.reach)*f-69*a.sweep*tail+9*mirror*coil*Math.sin(f*7)+8*shatter*tail;
    y=-8-(12*f+(45+mouth+11*change)*coil)*enter+3*wave(4,i*.7)*f*enter;
    y-=wind*22*f+strikeHead*12*coil-Math.min(6,a.lift)*f-7*a.stride*coil;
    y+=coil*(16*dart+8*ripple*Math.sin(phase)+8*shatter)+f*(8*beam-7*crest)-19*Math.abs(a.sweep)*tail;
    y=Math.min(-7-6*f,Math.max(-83,y));
    x=Math.min(53,Math.max(-40,x));
    const w=5+6*f, h=4+4*f;
    const dark=mix(shade,mid,f*.54),surface=mix(mid,edge,.1+f*.51);
    if(i<11) {
      p.line(shade,2*h+1,previousX,previousY,x,y);
      p.line(mid,2*h-2,previousX,previousY,x,y);
    }
    if(i>1 && i<10) {
      const fin=3+change*2+9*mirror+6*Math.abs(crest)+7*ripple*(.5+.5*Math.cos(phase));
      p.blade(x,y-2,x+4+5*dart,Math.max(-95,y-h-fin),4,shade,mid,edge);
    }
    if(i===11 && a.sweep)for(let j=-1;j<=1;j++)
      p.blade(x,y,x-17*a.sweep,y-6+j*7*Math.abs(a.sweep),4,shade,mid,edge);
    p.oval(dark,x,y,w+2,h+2);
    p.oval(surface,x,y-1,w,h);
    p.poly(mix(mid,edge,.42+f*.53),x-w,y-2,x,y-h-2,x+w,y-2,x+1,y+1);
    p.line(mix(edge,'f4fbff',f*.78),1,x-w*.5,y-2,x,y-h-1,x+w*.25,y-4);
  }
  const reach=x-3-6*strikeHead+8*wind+5*recoil;
  const head=y-6-4*wind;
  const gap=Math.min(-head,3+7*open+6*strikeHead+5*Math.abs(beam)-4*mirror);
  p.line(shade,9,x,y,reach+5,head+1);
  p.poly(shade,reach-16,head+1,reach-8,head-9,reach+7,head-11,reach+16,head-2,reach+9,head+5);
  p.poly(mid,reach-15,head,reach-7,head-7,reach+7,head-9,reach+13,head-3,reach+4,head+2);
  p.poly(edge,reach-7,head-7,reach+3,head-8,reach-2,head-3,reach-12,head);
  p.poly(shade,reach-12,head+gap,reach+8,head+3,reach+7,head+gap+3);
  p.line(edge,2,reach-13,head+gap,reach+5,head+gap+1,reach+9,head+4);
  p.poly('f2f8ff',reach-11,head,reach-6,head,reach-9,head+Math.min(gap,6));
  p.rect(a.phase===2?'ffd49d':'fff4c5',reach-1,head-4,4,2);
  if(Math.abs(beam)>.03) {
    p.blade(reach-6,head+gap/2,reach-17,head+gap/2,5,shade,edge,'ffffff');
    p.oval('fffde9',reach-11,head+gap/2,2,2);
  }
  if(Math.abs(shatter)>.03)for(let j=0;j<3;j++)
    p.blade(reach+j*4,head-6,reach+j*7+4,head-11-9*Math.abs(shatter),4,shade,edge,'f5ffff');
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

export function drawMirrorMagic(b,s,cx,floor,bossX,t,feet=0) {
  const state=s.boss.mirror,copy=state.copy;
  const x=cx+bossX+mirrorMuzzle.x,y=floor+feet+mirrorMuzzle.y;
  if (state.barrier>0) effect(b,'barrier',cx+bossX,floor+feet,5-state.barrier);
  if (mirrorPreparing(copy)) {
    const ice=copy.kind==='ice', color=ice?'a6f7ff':'d9b8ff';
    b.glow(x,y,39,color,.44);
    b.star(x,y,7+3*Math.sin(t*16),color);
    if (ice) b.line(x,y,cx+copy.x,floor+copy.y,'a1b9d9');
  } else if (copy?.kind==='ice') {
    const shot=reflectedIce(copy,bossX,0,feet);
    drawProjectile(b,{...shot,x:cx+shot.x,y:floor+shot.y},0);
  }
  for (const shot of s.boss.iceLances??[]) {
    drawProjectile(b,{...shot,x:cx+shot.x,y:floor+shot.y},0);
  }
}
