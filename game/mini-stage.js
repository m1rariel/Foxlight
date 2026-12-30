import {limit, mix, TAU, sin, cos, round, mod} from './art.js';

// Negative time is anticipation. Keep the visual cut and the simulation clock
// on the same side of the warning, even under chill or a time-slowing thread.
function releaseTime(m) {
  if(!m?.attack?.signature || m.disengaged || m.hp<=0)return Infinity;
  if(m.phase==='warning')return m.time-m.attack.warning;
  return m.phase==='attack'?m.time:Infinity;
}
export function miniTimeCost(m) {
  const time=releaseTime(m);
  const t=limit(time<0?-time/.09:time/.13);
  return 1+1.35*(1-t*t*(3-2*t));
}

const palette={
  valley:['461b36','ffae58'],mushroom:['34114e','ff91de'],
  desert:['692437','ffd477'],frost:['102755','8bffe5'],
  jungle:['092f36','bdff6d'],crystal:['2d1463','dcacff'],
  depths:['4c0c25','ff722d'],sky:['191345','b3dcff'],
};

export function miniCut(m) {
  const time=releaseTime(m);
  if(!Number.isFinite(time))return null;
  const rise=time<0?limit(1+time/m.attack.warning):1;
  const fade=time<0?1:1-limit(time/m.attack.active);
  const weight=rise*rise*(3-2*rise)*fade*fade;
  const pulse=Math.max(0,1-Math.abs(time)/.11)**2;
  const kick=time>0?m.dir*6*sin(time*48)*Math.max(0,1-time/.22)**2:0;
  return {weight,pulse,kick,age:time+m.attack.warning,biome:m.biome};
}

// The skyline is behind solid terrain. A cave still gets bounced light
// and debris, but the sun and the aurora cannot show through its ceiling.
export function miniSky(b,m,cam,cut,options) {
  if(!cut?.weight)return;
  const {biome,age,weight:w,pulse}=cut;
  const [ink,light]=palette[biome],top=-b.offsetY;
  const x=m.x-cam,y=top+66,r=round(w*37);
  b.shade(0,top,b.w,b.h,ink,.56*w);
  if(r<1)return;
  const color=mix(ink,light,.7);
  if(biome==='desert'||biome==='valley') {
    b.glow(x,y,r*2,light,w*.65);
    b.oval(x,y,r,r,color);
    if(biome==='desert')b.oval(x+(1-w)*r,y-3,r-1,r-1,ink);
    else for(let j=0;j<r;j+=5)b.r(x-r,y+j,r*2,2,ink);
  } else if(biome==='sky' && options.flashes) {
    let u=x-30,v=top;
    for(let i=0;i<9;i++){
      const end=x-30+4*i+sin(i*12.7+2)*16;
      b.line(u,v,end,v+12,mix(ink,light,w*.5+pulse*.5),1+2*pulse);
      if(i%3===1)b.line(end,v+12,end-21,v+18,color);
      u=end;v+=12;
    }
  } else if(biome==='frost') {
    for(let i=0;i<b.w;i+=4) {
      const h=round((44+22*sin(i*.032+age*3)+9*cos(i*.076))*w);
      b.shade(i,top,4,h,light,w*(.27+.16*sin(.26*i+age*5)));
    }
  } else if(biome==='mushroom'||biome==='crystal'){
    for(let i=0;i<9;i++){
      const a=i*TAU/9+age*.5,u=x+cos(a)*r*1.6,v=y+sin(a)*r;
      if(biome==='crystal')b.line(u,v,x+cos(a+TAU/3)*r*1.6,y+sin(a+TAU/3)*r,color);
      else b.glow(u,v,r*.67,light,.38*w);
    }
  } else if(biome==='jungle'||biome==='depths') {
    for(let i=0;i<12;i++){
      const u=x+(i-6)*48,h=r*(1+sin(i*4+age)*.5);
      if(biome==='jungle')b.poly(ink,u-41,top,u+25,top,u+28,top+h*2);
      else b.glow(u,m.y-h,h*2,light,w*.55);
    }
  }
}

// Keep the hero, warning paths and HUD at full contrast.
export function miniStage(b,m,cam,cut,options) {
  if(!cut?.weight)return;
  const {weight:w,pulse,age,biome}=cut;
  const [ink,light]=palette[biome],top=-b.offsetY;
  const x=m.x-cam,y=m.y-30;
  b.shade(0,top,b.w,b.h,ink,.38*w);
  for(let i=0;i<6;i++)b.shade(0,top+i*12,b.w,12,ink,w*(6-i)*.065);
  if(options.flashes && pulse>0)b.shade(0,top,b.w,b.h,light,pulse*.24);
  b.glow(x,y,round(16+78*w),light,.48*w);
  const color=mix(ink,light,.35+.65*w);
  const n=options.particles==='off'?0:options.particles==='low'?10:26;
  for(let i=0;i<n;i++) {
    const f=mod(i*.618+age*.72,1),angle=TAU*(i*.382+age*.07);
    const u=x+cos(angle)*(44+8*i)*w,v=y-sin(angle)*(32+3*i)*w;
    const r=round((1+i%3)*w);
    if(!r)continue;
    switch(biome) {
      case 'valley': { // Earth torn up in ballistic arcs.
        const px=x+(i%2?1:-1)*f*(54+5*i);
        b.r(px,m.y-6-4*f*(1-f)*(38+3*i),2*r,r,color);
        break;
      }
      case 'mushroom':
        b.oval(u,y-95*f+15,r+1,r+1,ink);
        b.oval(u,y-95*f+15,r,r,color);
        break;
      case 'jungle':
        b.poly(color,u-4*r,v,u,v-r,u+3*r,v-4*r,u+r,v+r);
        break;
      case 'desert':
        b.line(u-18*w,v+3,u+10*w,v,color);
        break;
      case 'frost':
        b.star(u,v,r+1,color);
        break;
      case 'crystal':
        b.poly(color,u-r,v,u,v-r*3,u+r,v,u,v+r*3);
        break;
      case 'depths':
        b.line(u,m.y-120*f,u+sin(angle)*5,m.y-120*f+5*r,color);
        break;
      case 'sky':
        b.line(u,v,u-5*r*m.dir,v+7*r,color);
        b.line(u-5*r*m.dir,v+7*r,u-4*r*m.dir,v+3*r,color);
        break;
    }
  }
  if(options.trails && pulse>0) {
    for(let i=0;i<18;i++) {
      const a=i*TAU/18,dist=38+13*(i%4);
      const ray=dist+32*pulse;
      b.line(x+cos(a)*dist,y+sin(a)*dist,x+cos(a)*ray,y+sin(a)*ray,color);
    }
  }
}
