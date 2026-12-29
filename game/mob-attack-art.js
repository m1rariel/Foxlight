import { eliteSize } from './elite.js';

// A curved, tapering silhouette. Short overlapping sections keep the lit ridge
// inside its contour even when a claw swings from horizontal to vertical.
export function blade(b,x,y,u,v,bow,width,shade,mid,light) {
  const dx=u-x,dy=v-y,length=Math.hypot(dx,dy)||1;
  const nx=-dy/length,ny=dx/length;
  const n=Math.max(3,Math.ceil((length+Math.abs(bow)*2)/4));
  for(let layer=0;layer<3;layer++) {
    const color=layer===0?shade:layer===1?mid:light;
    let px=x,py=y;
    for(let i=1;i<=n;i++) {
      const t=i/n,curve=4*bow*t*(1-t);
      const w=Math.round(width*(1-t*t));
      const sx=x+dx*t+nx*curve,sy=y+dy*t+ny*curve;
      const size=layer===0?w+1:layer===1?w-1:1;
      const lift=layer===2 && w>=4?1:0;
      if(size>0 && (layer!==2 || i>1)) b.line(px,py-lift,sx,sy-lift,color,size);
      px=sx;py=sy;
    }
  }
}

const clawInk='291c32';
export function pincer(b,x,y,d,gap,far=false) {
  const shade=far?'73344a':'9b4040',mid=far?'bc5543':'de6944';
  b.oval(x,y,6,5,clawInk);
  b.oval(x,y,5,4,shade);
  b.oval(x,y-1,4,3,mid);
  b.r(x-2,y-3,4,1,'ffbc69');
  for(const s of [-1,1]) {
    blade(b,x+d*2,y+s*2,x+d*12,y+s*gap,d*s*3,5,clawInk,mid,'ffd276');
    b.r(x+d*8-1,y+s*(gap+1),2,1,'fff2ab');
  }
}

export function venomDrop(b,x,y,r) {
  if(r<1)return;
  b.oval(x,y,r,r,'26352a');
  b.oval(x,y,r-1,r-1,'65982e');
  b.oval(x,y-1,Math.max(0,r-2),Math.max(0,r-2),'b4ea39');
  if(r>2) {
    b.r(x-1,y-r+2,2,1,'ffffb2');
    b.r(x+1,y+1,1,1,'ccef66');
  }
}

function grabOrigin(m,feet) {
  if(m.id!=='mimic') return feet-10;
  // The mimic's lid closes over the tongue while it holds the hero. During
  // the cast, match the lower jaw's compression in the 12-frame attack clip.
  if(!m.attacking) return feet-14*eliteSize(m);
  const i=Math.min(11,Math.floor(12*m.ai.time/m.ai.duration));
  const compression=[1,3,0,0,0,0,0,0,0,3,2,0][i];
  return feet+Math.ceil((compression-15)*eliteSize(m));
}

// The same muscle contracts visibly during a pull and unrolls during a cast.
export function drawGrab(b,x,feet,u,v,t,m) {
  const d=Math.sign(u-x)||1;
  const start=grabOrigin(m,feet);
  const n=Math.max(2,Math.ceil(Math.hypot(u-x,v-start)/4));
  const crab=m.id==='crab',leech=m.id==='leech';
  const amplitude=Math.min(5,n*.45);
  for(let layer=0;layer<2;layer++) {
    let px=x,py=start;
    for(let i=1;i<=n;i++) {
      const f=i/n;
      const bow=crab?-5:amplitude*Math.sin(t*12-f*5);
      const sx=x+(u-x)*f,sy=start+(v-start)*f+bow*4*f*(1-f);
      const base=crab?'c56142':leech?'407c78':'cf526e';
      b.line(px,py,sx,sy,layer?base:'391e39',layer?4:7);
      if(layer) b.line(px,py-1,sx,sy-1,crab?'ffb867':leech?'73dfc8':'ff9b92');
      if(layer && i%3===0 && (crab || leech)) b.oval(sx,sy,2,2,crab?'884334':'305361');
      px=sx;py=sy;
    }
  }
  if(crab) pincer(b,u-d*6,v,d,1);
  else {
    b.oval(u,v,5,4,'391e39');
    b.oval(u,v,4,3,leech?'57bbaa':'eb7887');
    b.oval(u,v,2,2,'8e3856');
    b.r(u-2,v-2,3,1,'ffd6ac');
  }
}

export function drawHowl(b,x,feet,t,until) {
  const age=.8-(until-t);
  for(const delay of [0,.21,.42]) {
    const f=(age-delay)/.38;
    if(f<0 || f>=1) continue;
    const r=Math.round(6+f*16),h=Math.round(3+f*6);
    for(const d of [-1,1]) {
      const u=x+d*r,v=feet-29;
      blade(b,u,v-h,u,v+h,-d*4,f<.7?3:1,'835349','f4b970',f<.7?'fff1b5':'dc9959');
    }
  }
}
