import { TAU, limit, mod } from './art.js';

const {abs,ceil,cos,max,min,sin}=Math;
const ink='292039',cream='fff6cb',ice='f3ffff',sides=[-1,1];

// The local x axis follows the moving front, including the return leg of a rush.
// Only the renderer that owns the combat rectangle projects these marks to terrain.
function brush(b,w,dir) {
  const X=x=>dir>0?x:w-x;
  function line(color,size,...path) {
    for(let i=2;i<path.length;i+=2)
      b.line(X(path[i-2]),path[i-1],X(path[i]),path[i+1],color,size);
  }
  function poly(color,...path) {
    for(let i=0;i<path.length;i+=2)path[i]=X(path[i]);
    b.poly(color,...path);
  }
  const oval=(color,x,y,rx,ry=rx)=>b.oval(X(x),y,rx,ry,color);
  const gleam=(color,x,y,r)=>b.star(X(x),y,r,color);
  return {line,poly,oval,gleam};
}

function leaf(p,x,y,d,c) {
  p.poly('254132',x,y,x+3*d,y-5,x+11*d,y-6,x+6*d,y);
  p.poly(c,x,y-1,x+4*d,y-5,x+10*d,y-6,x+5*d,y-1);
  p.line('fff193',1,x,y,x+d*6,y-4);
}

function oak(p,size,...path) {
  p.line(ink,size,...path);
  p.line('864331',size-2,...path);
  p.line('da8842',size-5,...path);
  for(let i=1;i<path.length;i+=2)path[i]-=2;
  p.line('ffd679',1,...path);
}

function acorn(p,x,y,tilt,moss) {
  p.oval(ink,x,y+1,7,8);
  p.oval('9a4930',x,y+1,6,7);
  p.oval('e48b39',x-1,y+1,5,6);
  p.line(cream,2,x-3,y+1,x-2,y+4);
  p.line('543131',3,x,y-4,x+tilt,y-11);
  p.poly('53312c',x-8,y,x-6,y-5,x+tilt,y-8,x+6,y-6,x+8,y-1);
  p.line(moss,3,x-6,y-2,x+tilt,y-5,x+6,y-3);
  for(let i=-1;i<=1;i++)p.oval('fbe285',4*i+x,y-3-abs(i),1);
}

function valley(p,w,h,{kind,active,progress:t},phase) {
  const moss=phase===2?'ffae42':'b1e54e',a=t*TAU,m=w/2;
  switch(kind) {
    case 'melee': {
      // A piston of old wood. The bark plates slide back to reveal the end grain.
      const x=active?w-13:17+(w-40)*t*t,y=active?16+4*sin(a*.5):20-8*sin(t*3);
      oak(p,14,0,9,x*.53,y+6,x,y);
      leaf(p,x*.48,y+1,-1,moss);
      for(let i=-1;i<=1;i++){
        const u=x+6-abs(i)*2,v=y+i*7;
        p.oval(ink,u,v,6,5);
        p.oval('ae5a34',u,v,5,4);
        p.line('ffc35a',2,u-2,v-2,u+3,v-1);
      }
      p.oval(ink,x-3,y,10,12);
      p.oval('d17b3a',x-3,y,9,10);
      p.oval('793730',x-3,y,6,7);
      p.oval('fec960',x-3,y,4,5);
      p.oval('87412d',x-2,y+1,2);
      if(active)for(const d of sides)p.line(cream,2,x+9,y,x+11,y+d*6,x+7,y+d*(8+9*t));
      break;
    }
    case 'rush': {
      // Root feet dig in, break away and throw a wake of sod behind the trunk.
      const steps=active?2:ceil(w/34);
      for(let i=0;i<steps;i++){
        const f=mod(t*(active?2:1)+i*.5,1),x=(i+.5)*w/steps,y=h-6-12*sin(f*3.14);
        oak(p,9,x-10,h-2,x-3,y,x+7,y+3,x+12,h-2);
        leaf(p,x-3,y,-1,moss);
        p.poly('924637',x-9,h-2,x-16-5*f,h-3-13*f,x-10,h-6-7*f);
        p.oval('ffcb66',x-7-10*f,h-5-16*f,2,1);
      }
      if(active)oak(p,11,0,4,23,11,39,23);
      break;
    }
    case 'wave': {
      // A root curls forward and back into the soil at each joint.
      const n=active?1:ceil(w/45);
      for(let i=0;i<n;i++) {
        const x=(i+.5)*w/n,y=active?7+3*sin(a):15-7*t+3*sin(i+a);
        oak(p,8,x-16,h,x-11,y+4,x+2,y,x+9,y+7,x+6,h-2);
        p.poly('ffc562',x+2,y-2,x+16,y-4,x+7,y+3);
        leaf(p,x-7,y+1,-1,moss);
        p.line('fff3a4',1,x-5,y-2,x+4,y-3,x+12,y-4);
      }
      break;
    }
    case 'rain': {
      const y=active?13:13+7*t*t;
      if(!active)for(let i=0;i<4;i++) {
        const v=31+mod(i*21+47*t,84);
        leaf(p,m+sin(i+a)*6,v,i%2?1:-1,moss);
      }
      for(const d of sides)p.line('ffd161',2,m+7*d,y-15,m+9*d,y-3);
      acorn(p,m+2*sin(a),y,4*cos(a),moss);
      if(active && t>.65)for(const d of sides)leaf(p,m+5*d,h-2-8*(t-.65),d,moss);
      break;
    }
    case 'split': {
      // The thorn fence grows at three different heights, over a lattice of briars.
      for(let i=-1;i<=1;i++){
        const x=m+i*10,top=active?4+abs(i)*h*.19:h-14-t*28+abs(i)*8;
        const bend=4*sin(a+i);
        oak(p,8,x,h,x+bend,(h+top)/2,x,top+6);
        p.poly('ffda70',x-3,top+7,x+bend,top-3,x+4,top+9);
        for(let v=top+12,d=1;v<h-3;v+=11,d=-d)
          p.poly(moss,x,v,x+d*10,v-8,x,v+5);
        if(!active)p.line('eeb354',1,x,top-8,x,top-16-10*t);
      }
      break;
    }
    case 'bolt': {
      const x=active?w-2:22+(w-25)*t*.55,y=12+2*sin(a);
      if(!active)p.line('ffc760',1,5,y,w-3,y);
      p.poly(ink,x-19,y-7,x,y,x-19,y+8,x-15,y);
      p.poly('b65c36',x-17,y-5,x,y,x-16,y+6,x-13,y);
      p.poly('ffdf7b',x-17,y-5,x,y,x-14,y);
      leaf(p,x-11,y,-1,moss);
      p.line(cream,1,x-11,y,x-2,y);
      break;
    }
    case 'burst': {
      // Broken earth tilts away from a bright irregular fissure.
      const n=active?3:ceil(w/17);
      for(let i=0;i<n;i++){
        const x=i*w/n,f=limit((active?1:t*1.35)-i/n*.55);
        const y=h-5-11*f-4*sin(i*3+a);
        p.poly(ink,x,h,x+1,y+5,x+9,y,x+14,y+3,x+9,h);
        p.poly('975035',x+2,h,x+3,y+6,x+11,y+2,x+8,h);
        p.line(moss,2,x+1,y+4,x+9,y,x+13,y+1);
        p.line('ffd65b',2,x+10,h,x+14,y+7,x+11,y+4);
        if(active)p.oval(cream,x+6,y-5,2,1);
      }
    }
  }
}

function spore(p,x,y,r,c) {
  p.oval('532757',x,y,r+1);
  p.oval(c,x,y,r);
  p.oval('a44888',x+1,y+1,r*.6);
  p.oval(cream,x-r*.35,y-r*.35,max(1,r*.31),max(1,r*.18));
}

function bell(p,x,y,r,c) {
  p.oval(ink,x,y,r,r*.64);
  p.oval(c,x,y-1,r-1,r*.58);
  p.oval('70326d',x,y+r*.25,r-1,r*.28);
  for(let j=-2;j<=2;j++)p.line('ffa7b5',1,x+j*r*.37,y+r*.2,x+j*r*.22,y+r*.48);
  p.oval(cream,x-r*.36,y-r*.29,r*.22,r*.12);
  p.oval('ffcebd',x+r*.34,y-r*.27,1);
}

function mushroom(p,w,h,{kind,active,progress:t},phase) {
  const cap=phase===2?'fb5485':'cd7aeb',a=t*TAU,m=w/2;
  switch(kind) {
    case 'melee': {
      // Three webbed fingers peel open one by one at the end of a supple arm.
      const x=active?w-17:21+23*t,y=active?16+5*sin(a):18-9*t;
      p.line('602b66',9,0,h-4,x*.55,9,x,y);
      p.line('f590bb',6,0,h-4,x*.55,9,x,y);
      p.oval(ink,x,y,9,8);
      p.oval(cap,x,y,8,7);
      for(let i=-1;i<=1;i++){
        const u=x+13-3*abs(i),v=y+i*(active?11:4+4*t)+3*sin(a+i);
        p.line(ink,6,x,y+i*4,u,v);
        p.line('ffacc3',4,x,y+i*4,u,v);
        p.oval(cream,u,v,2,3);
      }
      if(active)for(let i=0;i<5;i++)spore(p,x-7-21*t,y+sin(a+i)*12,2,cap);
      break;
    }
    case 'rush': {
      // Bounding cap. The gills flatten near the ground, the veil trails behind.
      const n=active?1:ceil(w/44);
      for(let i=0;i<n;i++){
        const f=mod(t*(active?2:1)+i*.33,1),lift=sin(f*Math.PI);
        const x=(i+.54)*w/n,y=19-10*lift;
        for(let j=-2;j<=2;j++)p.line(j%2?'f6abdb':cream,2,x+j*4,y,x+j*5-3,y+6,x+j*5-9,y+8+5*lift);
        bell(p,x,y,active?16-3*lift:9,cap);
        p.oval('f496c4',x-9,h-4,9-6*lift,1);
      }
      break;
    }
    case 'wave': {
      // Branching hyphae chase one another, then sprout fruiting bodies.
      const count=ceil(w/19);
      for(let i=0;i<count;i++){
        const x=i*w/count,y=14+sin(a+i*2)*4;
        p.line('703572',4,x,h,x+6,y,x+13,y+2,x+20,h-6);
        p.line('ffb1d0',2,x,h,x+6,y,x+13,y+2,x+20,h-6);
        p.line(cream,1,x+6,y,x+3,y-4,x-2,y-4,x-3,y-8);
        p.line(cream,1,x+10,y+1,x+14,y-5,x+19,y-6);
        if(active)bell(p,x+14,y-6,5,cap);
        else spore(p,x+14,y-5,2+sin(a+i),cap);
      }
      break;
    }
    case 'rain': {
      // Spores drift apart as they drop from a suspended umbrella.
      if(!active)bell(p,m,10+3*sin(a),13,cap);
      for(let i=0;i<(active?6:13);i++){
        const f=mod(t+i*.39,1),x=m+sin(i*4+a)*(5+5*f);
        const y=active?4+15*f:19+95*f;
        p.line('c980e6',1,x-3*sin(a+i),y-6,x,y);
        spore(p,x,y,active?3+i%3:1+i%3,cap);
      }
      break;
    }
    case 'split': {
      // Stacked impostors peer out of the side of a crooked stalk.
      const y=active?10:h-17-24*t;
      p.line('65336e',10,m,h,m-6,h*.68,m+4,(h+y)*.5,m,y);
      p.line('f3a5bd',6,m,h,m-6,h*.68,m+4,(h+y)*.5,m,y);
      for(let i=2;i>=0;i--){
        const v=y+i*(h-y)*.32,x=m+(i?i===1?7:-7:0)+sin(a+i)*2;
        p.oval(ink,x,v+6,6,8);
        for(const d of sides)p.oval(cream,x+3*d,v+7,1,2);
        bell(p,x,v,i===0?13:9,cap);
      }
      if(!active)for(let i=0;i<3;i++)spore(p,m+6*sin(i+a),y-13-i*12,2,cap);
      break;
    }
    case 'bolt': {
      const x=active?13:13+max(0,w-25)*t*.3,y=12+2*cos(a);
      if(!active)for(let i=0;i<ceil(w/14);i++){
        const u=mod(i*14+34*t,w);
        p.oval('ffd5c1',u,12+5*sin(.14*u-a),1+i%2);
      }
      for(let i=-1;i<=1;i++)p.line('f399cb',2,x,y,x-8,y+5*i,x-14,y+8*i+2*sin(a+i));
      spore(p,x,y,7,cap);
      for(let i=0;i<3;i++)spore(p,x+cos(a+i*TAU/3)*8,y+sin(a+i*TAU/3)*8,2,'ffd789');
      break;
    }
    case 'burst': {
      const n=active?1:ceil(w/32);
      for(let i=0;i<n;i++){
        const x=(i+.5)*w/n,y=h-6;
        bell(p,x,y,active?6:6+4*t,cap);
        for(let j=-3;j<=3;j++){
          const f=active?mod(t+.11*abs(j),1):t*.38;
          const u=x+j*5*f,v=y-4-(12-abs(j))*sin(f*2.7);
          p.line('ffb9cf',1,x+j,y-1,u,v);
          spore(p,u,v,active?3-f:1+sin(a+j)*.5,cap);
        }
      }
    }
  }
}

function vine(p,...path) {
  p.line('1e2931',7,...path);
  p.line('397044',5,...path);
  p.line('c6e94d',2,...path);
}

function fang(p,x,y,u,v,size,c) {
  const scale=size/(Math.hypot(u-x,v-y)||1),dx=(y-v)*scale,dy=(u-x)*scale;
  p.poly('4b243e',x+dx,y+dy,u,v,x-dx,y-dy);
  p.poly(c,x+dx*.7,y+dy*.7,u,v,x-dx*.7,y-dy*.7);
  p.line('fff691',1,x,y,u,v);
}

function jungle(p,w,h,{kind,active,progress:t},phase) {
  const lip=phase===2?'ff5295':'ff7452',a=TAU*t,m=w/2;
  switch(kind) {
    case 'melee': {
      // The loop straightens from the wrist to the hook, then folds back.
      const reach=active?w-7:17+(w-39)*t*t;
      let u=0,v=9;
      for(let i=1;i<=16;i++) {
        const f=i/16,x=f*reach,y=15+(active?6:10)*sin(7*f-a)+4*f;
        vine(p,u,v,x,y);
        if(i%4===2)fang(p,x,y,x+6,y+(i%8===2?8:-8),3,lip);
        u=x;v=y;
      }
      vine(p,u,v,u+4,v-6,u-1,v-12);
      fang(p,u,v-10,u-9,v-6,5,lip);
      break;
    }
    case 'rush': {
      // A grappling vine draws taut between paired hooked leaves.
      const x=active?w-10-4*sin(a):18+(w-30)*t;
      for(const d of sides){
        const y=15+d*(active?8+3*cos(a):4+4*cos(a));
        vine(p,1,15+d*9,x*.53,15+d*(active?2:10),x-5,y,x+4,15);
        fang(p,x-6,y,x+8,y-d*11,5,lip);
        leaf(p,x-12,y,-1,'83c434');
        if(!active)p.line('f6e768',1,x+8,15,w-5,15+6*d);
      }
      p.oval('fff181',x-3,15,3);
      break;
    }
    case 'wave': {
      const n=ceil(w/26);
      for(let i=0;i<n;i++){
        const x=i*w/n,y=10+sin(a+i*2)*4;
        vine(p,x,h-4,x+7,y,x+14,y-2,x+18,y+4,x+15,y+8,x+11,y+5);
        leaf(p,x+7,y,-1,'92d739');
        fang(p,x+14,y-1,x+23,y-8,4,lip);
      }
      break;
    }
    case 'rain': {
      for(let i=0;i<(active?3:6);i++){
        const f=mod(t+i*.37,1),x=m+sin(a+i*2.7)*8,y=active?8+9*f:12+100*f;
        const r=active?5-i:4-i%3;
        p.poly('31573b',x-r,y,x+2,y-8-r,x+r,y);
        p.oval('25412e',x,y,r+1,r+2);
        p.oval('a3d92e',x,y,r,r+1);
        p.line('f5ff8b',2,x,y-5,x-1,y);
        p.oval(lip,x+1,y+2,1);
      }
      if(active && t>.64)for(const d of sides)fang(p,m,h,m+14*d,13+7*cos(a),4,'c2ed48');
      break;
    }
    case 'split': {
      // A tall flytrap closes from either side. Each jaw carries its own teeth.
      const spread=active?10+5*cos(a):16-4*t;
      for(const d of sides){
        const x=m+d*spread,y=active?7:h-23-t*32;
        vine(p,m,h,x,h-7,x+d*3,(h+y)*.5,x,y,x-5*d,y-4);
        for(let i=0;i<5;i++){
          const v=y+(h-y)*(.06+i*.18);
          fang(p,x,v,m-d*2,v-5,4,lip);
        }
        if(!active)leaf(p,x,y-7,d,'c6e34e');
      }
      break;
    }
    case 'bolt': {
      const x=active?w-1:21+(w-24)*t*.37,y=12+2*sin(a);
      if(!active)for(let i=0;i<ceil(w/28);i++){
        const u=mod(i*28+41*t,w);
        fang(p,u-7,12,u+4,12,3,lip);
      }
      for(const d of sides)fang(p,x-11,y,x-19,y+d*(7+2*cos(a)),4,'aee633');
      fang(p,x-15,y,x,y,6,lip);
      p.oval('ddf944',x-12,y+4,2,3);
      break;
    }
    case 'burst': {
      const n=active?1:ceil(w/36);
      for(let i=0;i<n;i++){
        const x=(i+.5)*w/n,y=12;
        for(let j=0;j<8;j++){
          const angle=a*(active?.36:.12)+j*TAU/8,r=active?15:6+6*t;
          fang(p,x,y,x+r*cos(angle),y+r*.78*sin(angle),4,j%2?lip:'90bc38');
        }
        p.oval('7e2b43',x,y,5);
        p.oval('ffd05a',x,y,3);
        p.gleam(cream,x,y,2);
      }
    }
  }
}

function prism(p,x,y,u,v,size,c) {
  const scale=size/(Math.hypot(u-x,v-y)||1),dx=(y-v)*scale,dy=(u-x)*scale;
  const a=x+(u-x)*.37,b=y+(v-y)*.37;
  p.poly('37335e',x,y,a+dx,b+dy,u,v,a-dx,b-dy);
  p.poly(c,x,y,a+dx*.8,b+dy*.8,u,v,a-dx*.8,b-dy*.8);
  p.poly('6869c2',x,y,a+dx*.8,b+dy*.8,u,v);
  p.line(ice,1,a-dx*.75,b-dy*.75,u,v);
}

function crystal(p,w,h,{kind,active,progress:t},phase) {
  const facet=phase===2?'d4acff':'71e9fa',a=TAU*t,m=w/2;
  switch(kind) {
    case 'melee': {
      // The armoured tail turns edge-on and fans out into a three-point tip.
      const reach=active?w-15:14+(w-37)*t;
      for(let i=0;i<=8;i++) {
        const f=i/8,x=reach*f,y=16+sin(f*3.6-a)*7;
        p.oval('383b70',x,y,10-f*4,9-f*4);
        prism(p,x-8,y+3,x+6,y-3,8-3*f,facet);
        if(i===8)for(let j=-1;j<=1;j++)prism(p,x-2,y,x+13-3*abs(j),y+j*(active?10:4+4*t),5,facet);
      }
      break;
    }
    case 'rush': {
      // Scales laid back like vanes, with a bright wedge at the leading edge.
      const n=active?4:ceil(w/18);
      for(let i=0;i<n;i++){
        const x=(i+.5)*w/n,y=15+sin(a-i*1.1)*4;
        for(const d of sides)prism(p,x-11,y+10*d,x+9,y,5,facet);
      }
      if(active)p.gleam(ice,w-5,15+sin(a)*4,6);
      break;
    }
    case 'wave': {
      const n=active?3:ceil(w/19);
      for(let i=0;i<n;i++) {
        const x=(i+.5)*w/n,y=5+sin(a-i*1.3)*4;
        prism(p,x-6,h+5,x+6,y,9,facet);
        p.line(ice,1,x-5,h-3,x+6,y,x+10,h-6);
      }
      break;
    }
    case 'rain': {
      if(!active)for(let i=0;i<4;i++){
        const v=31+mod(i*20+52*t,83),x=m+8*sin(i*3+a);
        prism(p,x-2,v-6,x+2,v+6,3,facet);
      }
      for(let i=-1;i<=1;i++) {
        const x=m+i*8,y=active?22:21+7*t;
        prism(p,x+4*sin(a+i),2+abs(i)*4,x,y-4*abs(i),6,facet);
      }
      p.gleam(ice,m+5*cos(a),9+4*sin(a),4);
      break;
    }
    case 'split': {
      // Tall hinged mirrors rotate in place. The highlight travels down each face.
      const y=active?3:h-26-26*t;
      const r=8+6*cos(a)**2;
      p.poly('38395d',m-r,y+9,m,y,m+r,y+9,m+r,h-9,m,h,m-r,h-9);
      p.poly('60599d',m-r+2,y+10,m,y+3,m+r-2,y+10,m+r-2,h-11,m,h-3,m-r+2,h-11);
      p.poly(facet,m,y+4,m+r-2,y+10,m+r-2,h-10,m,h-4);
      for(const d of sides)p.line(ice,2,m,y,m+d*r,y+9,m+d*r,h-9,m,h-2);
      const v=y+12+(h-y-22)*t;
      p.line(ice,3,m-r+2,v+5,m+r-2,v-6);
      if(!active)prism(p,m,y-5,m,12+8*sin(a),7,facet);
      break;
    }
    case 'bolt': {
      const x=active?w*.5+3*sin(a):11+max(0,w-22)*t*.24;
      for(const d of sides){
        const y=12+d*(active?6+4*cos(a):9-7*t);
        p.line(facet,active?3:1,0,y,x,12,w-1,y);
      }
      p.line(ice,active?4:1,0,12,w-1,12);
      prism(p,x-10,12,x+10,12,9+2*sin(a),facet);
      p.gleam(ice,x+cos(a)*6,12,5);
      break;
    }
    case 'burst': {
      // The mirror fractures along crooked seams and scatters triangular splinters.
      const n=active?1:ceil(w/36);
      for(let i=0;i<n;i++){
        const x=(i+.5)*w/n;
        for(let j=0;j<7;j++){
          const angle=j*TAU/7+.27*sin(a+j),r=active?5+9*t:2+3*t;
          const u=x+cos(angle)*r,v=12+sin(angle)*r*.69;
          const k=x+16*cos(angle+.28),l=12+11*sin(angle+.28);
          if(active)p.poly(j%2?facet:'807aca',u,v,k,l,k-7*sin(angle),l+4*cos(angle));
          p.line(ice,1,x,12,u,v,k,l);
        }
        p.gleam(facet,x,12,active?6-4*t:2+3*t);
      }
    }
  }
}

const wild={valley,mushroom,jungle,crystal};
export function drawWild(b,id,w,h,dir,frame,phase) {
  wild[id](brush(b,w,dir),w,h,frame,phase);
}
