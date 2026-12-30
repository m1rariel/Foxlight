import { Screen, limit, mix, TAU } from './art.js';
import { attackFrame, bossPosition, bossX, impactLength } from './boss-fight.js';
import { drawBoss } from './boss-portrait.js';

const {sin,cos,round,abs,PI}=Math;
const smooth=t=>limit(t)**2*(3-2*limit(t));

// A second plane of scenery, revealed during the entrance and the change
// of phase. All artwork is anchored to the room, never to the moving hitbox.
const sets={
  valley(b,x,y,t) {
    for(const d of [-1,1]) {
      let u=x+d*21,v=y;
      for(let i=0;i<8;i++){
        const a=u+d*(14-i+4*sin(i)),z=v-(9+i)*t;
        b.line(u,v,a,z,'162e34',14-i);
        b.line(u-2*d,v,a-2*d,z,'568449',4);
        const tip=a+d*(i%2?21:-10)*t,h=z-(23+i)*t;
        b.line(a,z,tip,h,'213d37',6);
        b.poly('b6ca64',tip,h,tip+d*13,h-8,tip+d*9,h,tip,h+2);
        b.line(tip,h,tip+d*9,h-5,'fff09c');
        u=a;v=z;
      }
    }
  },
  mushroom(b,x,y,t) {
    for(let i=0;i<14;i++){
      const a=i*2.4+t*.6,r=11+i*7*t;
      const u=x+cos(a)*r,v=y-48-t*32+sin(a)*r*.63;
      const s=3+(i%4)*2;
      b.oval(u,v,s+2,s+2,'452852');
      b.oval(u,v,s,s,'aa5baf');
      b.oval(u+1,v+2,s-1,s-1,'532553');
      b.line(u-2,v-s+2,u+1,v-s+1,'ffd4e1',2);
      b.line(u,v+s,u+sin(a)*6,v+s*2,'f784bf');
    }
  },
  jungle(b,x,y,t) {
    for(let i=0;i<17;i++){
      const a=PI+(i+.5)*PI/17,r=(i%2?118:96)*t;
      const u=x+r*cos(a),v=y-26+.84*r*sin(a);
      const k=sin(a)*14,j=cos(a)*14;
      b.poly('143735',x,y-26,u+k,v-j,u,v,u-k,v+j);
      b.poly(i%2?'51aa67':'c45471',x,y-26,u+k,v-j,u,v);
      b.line(x,y-26,u,v,'e2d55f');
      b.oval(u,v,3,3,'efa458');
    }
  },
  desert(b,x,y,t) {
    const v=y-70,r=round(53*t);
    b.oval(x,v,r,r,'ffc768');
    b.oval(x,v,r*.87,r*.87,'a24739');
    for(let j=-4;j<=4;j++)b.r(x-r,v+6*j,2*r,2,'ffc768');
    for(const d of [-1,1])for(let i=0;i<3;i++){
      const u=x+d*(65+i*20),h=(119-i*20)*t;
      b.poly('412939',u-9,y,u-6,y-h+16,u,y-h,u+6,y-h+16,u+9,y);
      b.poly('d58c4c',u,y-h,u+6,y-h+16,u+9,y,u,y);
      b.line(u-6,y-h+22,u+6,y-h+22,'ffda76',3);
    }
  },
  frost(b,x,y,t) {
    for(let i=-110;i<=110;i+=2){
      const h=t*(59+16*sin(i*.056+4*t)+9*sin(i*.12));
      const v=y-26-h;
      b.line(x+i,v,x+i+12,v-t*(35+16*cos(i*.23)),'4776a0',2);
      b.line(x+i,v,x+i+4,v-12*t,'54d8ca',2);
      b.p(x+i,v,'eafff8');
    }
  },
  depths(b,x,y,t) {
    for(let i=0;i<9;i++){
      const a=PI+(i+.5)*PI/9;
      let u=x,v=y-20;
      for(let j=1;j<=7;j++){
        const r=j*16*t,z=a+.09*sin(i+j*4);
        const k=x+r*cos(z),h=y-20+.82*r*sin(z);
        b.line(u,v,k,h,'451d2b',9-j);
        b.line(u,v,k,h,'ec5120',4-j*.4);
        b.line(u,v,k,h,'ffe578');
        if(j%2)b.line(k,h,k+12*cos(a+.7),h+9*sin(a+.7),'ff883f');
        u=k;v=h;
      }
    }
  },
  crystal(b,x,y,t) {
    for(let i=0;i<11;i++){
      const a=PI+(i+.5)*PI/11;
      const u=x+cos(a)*94*t,v=y-31+sin(a)*77*t;
      const k=cos(a)*31*t,h=sin(a)*31*t;
      b.poly('523681',u-k,v-h,u-h*.34,v+k*.34,u+k,v+h,u+h*.34,v-k*.34);
      b.poly('9e8be1',u-k,v-h,u-h*.34,v+k*.34,u+k,v+h);
      b.line(u-h*.34,v+k*.34,u+k,v+h,'bfedff',2);
      b.line(u+k,v+h,u+h*.34,v-k*.34,'ebfcff');
    }
  },
  sky(b,x,y,t) {
    const v=y-69;
    for(let i=0;i<48;i++){
      const a=i*TAU/48-.32*t,r=t*(i%4?66:92);
      b.line(x+cos(a)*t*54,v+sin(a)*t*54,x+cos(a)*r,v+sin(a)*r,'fff5bd',i%4?1:3);
    }
    b.oval(x,v,56*t,56*t,'ffcb65');
    b.oval(x,v,52*t,52*t,'fff8c6');
    b.oval(x-3*t,v,50*t,50*t,'392953');
  },
};
const scenery=new Screen(256,168);
function composite(b,layer,left,top,opacity,bottom) {
  left=round(left);top=round(top);
  for(let y=Math.max(0,68-top);y<Math.min(layer.h,b.h-top,bottom-top);y++){
    let dst=(top+y)*b.w+left;
    for(let x=Math.max(0,-left);x<Math.min(layer.w,b.w-left);x++){
      const color=layer.data[y*layer.w+x];
      if(color)b.data[dst+x]=mix(b.data[dst+x],color,opacity);
    }
  }
}

export function stageEntrance(b,id,x,y,m) {
  const t=m.intro>0?1-m.intro/1.4:m.phase===2?m.change:0;
  if(!(t>0 && t<1))return;
  const opacity=sin(PI*t)**2;
  b.shade(0,0,b.w,y,'150e29',.36*opacity);
  scenery.data.fill(0);
  sets[id](scenery,128,165,smooth(t*1.52));
  composite(b,scenery,x-128,y-165,.84*opacity,y);
}

// Echoes sample earlier skeletal poses on the actual path. Reconstructing
// them from the attack clock keeps pause, replay and restored saves identical.
const echo=new Screen(224,176);
export function rushTrail(b,m,cx,y,t) {
  if(m.pattern!==2 || m.intro || m.mirror?.copy)return;
  const frame=attackFrame(m);
  if(!frame.active)return;
  const x=bossPosition(m);
  for(const lag of [.064,.032]){
    const past={...m,time:m.time-lag,hurt:0};
    const px=bossPosition(past);
    if(abs(px-x)<5 || frame.progress*impactLength<lag)continue;
    echo.data.fill(0);
    drawBoss(echo,m.arena,112,170,t-lag,m.phase,1,false,false,past,false);
    composite(b,echo,cx+px-112,y-170,(lag>.04?.16:.32)*(1-smooth((frame.progress-.72)/.28)),y);
  }
}

export function impactKick(m) {
  if(!m?.arena || m.intro || m.mirror?.copy)return 0;
  const {kind,active,progress}=attackFrame(m);
  if(!active)return 0;
  const p=kind==='rush'?progress-.52:kind==='rain'?progress-.63:progress;
  if(p<=0 || p>=.44)return 0;
  const force=kind==='bolt'?0:kind==='rush'||kind==='melee'||kind==='burst'?4:2;
  return (m.target>(m.field?.origin??bossX)?1:-1)*force*sin(p*15)*(1-p/.44)**2;
}
