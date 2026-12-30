import { surface, TAU } from './art.js';
import { paintHall } from './portal-halls.js';

const stone=['292a3c','424453','626777','939b9e'];
let scenery;
let sceneryColor;

const palettes={
  blue:['73cdff','112454','2058a5','358deb','184689','9be3ff','57b0ff','d7faff'],
  purple:['de94ff','331c53','622c95','a357ce','572779','ebb7ff','c776ff','f6d6ff'],
  red:['ff785f','501b2a','952c31','eb4336','942e30','ffb37c','ff7552','ffe8b8'],
  gold:['ffce55','51321a','ad6d24','eba71f','935a22','fff597','ffda59','fffacc'],
  black:['958aac','15101e','231c30','080610','0e0a14','aaa0c1','6d607d','eeeaf9'],
};
export function drawGreenPortal(b,x,y,t=0,color) {
  const [glow,outer,mid,core,inner,light,ray,gem]=palettes[color]??
    ['68d6a2','173e43','226b60','349779','245657','8ee2ad','5cbd91','d8f4bd'];
  const time=Number.isFinite(t)?t:0;
  b.glow(x,y-25,46,glow,.25+Math.sin(time*2)*.025);
  const cy=y-23;
  b.oval(x,cy,12,22,outer);
  b.oval(x,cy,10,21,light);
  b.oval(x,cy,9,20,core);
  b.oval(x,cy,8,18,mid);
  b.oval(x,cy,6,14,inner);
  b.oval(x,cy-2,4,9,outer);
  // Two ribbons wind from the luminous rim into a small, still vanishing point.
  for(let arm=0;arm<2;arm++){
    let u=x,v=cy-2;
    for(let i=1;i<=38;i++){
      const r=i/38,a=arm*Math.PI+time*1.35-r*6.8;
      const nextX=x+Math.round(Math.cos(a)*r*9),nextY=cy-2+Math.round((2+Math.sin(a)*19)*r);
      if(i>5){
        b.line(u,v,nextX,nextY,i<16?mid:core,i>23?3:2);
        b.line(u,v,nextX,nextY,i<16?core:i<31?ray:light);
      }
      u=nextX;v=nextY;
    }
  }
  for(let i=0;i<11;i++){
    const a=TAU*i/11+time*(i%2 ? .7 : 1.2),r=i%2 ? .89 : .57;
    const u=x+Math.cos(a)*r*10,v=cy+Math.sin(a)*r*20;
    b.p(u,v,gem);
    if(Math.cos(a*3)>.86)b.star(Math.round(u),Math.round(v),2,light);
  }
  b.r(x,cy-4,1,5,ray);
  b.r(x-1,cy-2,3,1,light);
  b.p(x,cy-2,color==='black'?core:gem);
  b.r(x-8,y-2,17,2,mid);
  b.r(x-6,y-2,13,1,light);
  // Individual wedge stones form the arch and its two planted feet.
  for(const side of [-1,1]) {
    const u=x+side*13;
    b.r(u-3,y-35,7,31,stone[0]);
    for(let j=0;j<4;j++) {
      b.r(u-2,y-34+j*8,5,7,stone[1]);
      b.r(u-2,y-34+j*8,4,1,stone[2]);
      b.r(u-2,y-33+j*8,1,4,stone[3]);
    }
    b.poly(stone[0],x+side*16,y-36,x+side*9,y-49,x+side*3,y-47,x+side*10,y-33);
    b.line(x+side*13,y-38,x+side*8,y-46,stone[2],3);
    b.p(x+side*9,y-45,stone[3]);
    b.r(u-4,y-4,9,4,stone[0]);
    b.r(u-3,y-4,7,1,stone[3]);
    b.r(u-2,y-3,5,2,stone[1]);
  }
  b.poly(stone[0],x-5,y-50,x+5,y-50,x+4,y-42,x-4,y-42);
  b.r(x-3,y-49,7,2,stone[3]);
  b.r(x-3,y-47,7,4,stone[1]);
  b.r(x-1,y-47,3,3,color?core:'599c81');
  b.p(x,y-47,color?gem:'c7efbd');
  b.line(x-9,y-36,x-10,y-23,color?light:'93e9b1');
  b.line(x+10,y-30,x+9,y-13,color?ray:'55b98d');
}

function chest(b,x,y,claimed) {
  b.oval(x,y-1,16,2,'222436');
  b.r(x-13,y-14,27,13,'2b2535');
  b.r(x-12,y-13,25,11,'8b523b');
  b.r(x-10,y-12,21,2,'bd8050');
  b.r(x-11,y-4,23,2,'603b38');
  for(const dx of [-9,7]) {
    b.r(x+dx,y-13,3,12,'d6ad69');
    b.r(x+dx,y-12,1,9,'f2d79c');
  }
  if(claimed) {
    b.poly('292736',x-13,y-16,x-9,y-29,x+13,y-26,x+14,y-15);
    b.poly('a16b45',x-11,y-17,x-8,y-27,x+11,y-24,x+12,y-17);
    b.line(x-7,y-26,x+10,y-24,'e4bd79');
    b.r(x-11,y-15,23,4,'211f30');
    b.r(x-10,y-15,21,1,'d6ad69');
  } else {
    b.r(x-13,y-19,27,7,'2b2535');
    b.r(x-11,y-20,23,2,'2b2535');
    b.r(x-11,y-18,23,5,'bd8050');
    b.r(x-10,y-19,21,1,'e4bd79');
    for(const dx of [-9,7])b.r(x+dx,y-18,3,5,'d6ad69');
    b.r(x-2,y-14,5,5,'2b2535');
    b.r(x-1,y-14,3,4,'f2d79c');
    b.p(x,y-12,'603b38');
  }
}

export function drawStoneCave(b,t=0,claimed=false,color) {
  if(!scenery || scenery.w!==b.w || scenery.h!==b.h || sceneryColor!==color) {
    scenery=surface(b.w,b.h,layer=>paintHall(layer,color));
    sceneryColor=color;
  }
  // The opaque background fills the viewport. Native uploads live for the
  // whole session, so resizing must not register each size as a new layer.
  if(b.offsetY===0)b.data.set(scenery.data);
  else b.blit(scenery);
  const center=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  drawGreenPortal(b,center-176,floor,t,color);
  if(!color)chest(b,center+168,floor,claimed);
}
