import { RAMP } from 'pixelfx';
import { CELL } from './grid.js';

// PixelFX ramps use the native surface's packed RGBA byte order.
const {metal:m, wood:w, gold:a}=RAMP;

function roller(b,x,y,phase) {
  b.r(x-2,y-2,5,5,m[0]);
  b.r(x-1,y-1,3,3,m[4]);
  b.p(x,y,m[1]);
  const angle=Math.floor(phase/2)%4;
  b.p(x+[0,1,0,-1][angle],y+[-1,0,1,0][angle],m[7]);
}

function track(b,x,y,n) {
  if (n.kind==='lift') {
    for (const u of [x+1,x+12]) {
      b.r(u,y,3,16,m[1]);
      b.r(u+1,y,1,16,m[4]);
      b.r(u,y+6,3,3,m[2]);
      b.p(u+1,y+6,m[6]);
    }
  } else if (n.kind==='cart') {
    for (const u of [x+2,x+10]) {
      b.r(u,y+11,5,5,w[1]);
      b.r(u+1,y+13,3,2,w[5]);
    }
    b.r(x,y+10,16,3,m[1]);
    b.r(x,y+10,16,1,m[6]);
  } else {
    b.r(x,y+9,16,7,m[1]);
    b.r(x,y+10,16,1,m[5]);
    for (const u of [x+4,x+12]) roller(b,u,y+13,n.phase);
    for (let i=0;i<16;i++)
      if ((i-n.dir*Math.floor(n.phase))%8===0) b.r(x+i,y+9,1,2,a[5]);
  }
}

export function paint(b,g,cam,n) {
  const x=Math.round(n.x-cam), y=n.y, lift=n.kind==='lift';
  const dx=lift?0:n.dir, dy=lift?n.dir:0;
  const end=x+dx*n.length*CELL;
  if (Math.min(x,end)>=b.w || Math.max(x,end)+CELL<=0) return;
  for (let i=0;i<=n.length;i++) track(b,x+dx*i*CELL,y+dy*i*CELL,n);
  const u=x+dx*Math.round(n.travel), v=y+dy*Math.round(n.travel);
  if (n.kind==='belt') {
    if (n.cargo) {
      b.r(u+3,v-1,10,10,w[1]);
      b.r(u+4,v,8,8,w[5]);
      b.r(u+4,v,8,1,w[6]);
      b.line(u+4,v+7,u+11,v,w[3],2);
      b.r(u+7,v+2,3,3,a[5]);
    }
  } else {
    if (!lift) {
      b.r(u+2,v+2,12,6,w[2]);
      b.r(u+3,v+3,10,3,w[5]);
      for (const k of [4,11]) roller(b,u+k,v+8,n.travel);
    }
    const top=lift?v+11:v;
    b.r(u,top,16,5,m[1]);
    b.r(u+1,top+1,14,1,m[6]);
    for (let k=1;k<14;k+=4) b.r(u+k,top+2,2,2,a[4]);
  }
  b.r(x+5,y+5,6,6,m[1]);
  b.r(x+6,y+6,4,4,n.on?'91ffc0':a[3]);
  b.p(x+7,y+6,a[6]);
}
