import { surface } from './art.js';

const stone=['292a3c','424453','626777','939b9e'];
let scenery;
const hash=(x,y)=>(Math.imul(x+37,0x45d9f3b)^Math.imul(y+71,0x27d4eb2d))>>>0;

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
  b.oval(x,y-25,13,22,outer);
  b.oval(x,y-25,11,21,mid);
  b.oval(x,y-25,8,19,core);
  b.oval(x,y-25,5,15,inner);
  // Broken vertical reflections travel slowly through the oval interior.
  for(let i=0;i<5;i++) {
    const phase=time*1.8+i*1.8;
    const u=x+Math.round(Math.sin(phase)*5),v=y-25+Math.round(Math.cos(phase)*14);
    b.r(u,v-2,1,5,i%2?light:ray);
    b.p(u+1,v-1,gem);
  }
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

function background(b) {
  const center=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  b.r(0,0,b.w,b.h,'1d2031');
  // Broad, offset back-wall plates leave a quiet silhouette behind the player.
  for(let row=0;row*27<floor;row++)for(let col=-1;col*53<b.w;col++) {
    const n=hash(col,row),x=col*53+(row%2)*24,y=row*27;
    b.poly(n%2?'242838':'272b3b',x+2,y+4,x+41,y+1,x+51,y+11,x+45,y+25,x+6,y+23);
    b.line(x+7,y+5,x+36,y+3,'323646');
    if(n%3===0)b.line(x+41,y+12,x+36,y+20,'181d2d');
  }
  b.r(0,0,b.w,9,'141b2a');
  for(let i=0;i*25<b.w;i++) {
    const n=hash(i,13),x=i*25-5,w=9+n%13,h=22+(n>>>8)%39;
    b.poly('161e2e',x-w,0,x+w,0,x+Math.floor(w/2),h-8,x+2,h,x-4,h-13);
    b.poly('343949',x-w+3,0,x+4,0,x+2,h-4,x-2,h-15);
    b.line(x-2,3,x+1,h-10,'525867');
    if(h>42)b.r(x+1,h-8,1,3,'76818b');
  }
  for(const side of [-1,1]) {
    const edge=center+side*232;
    if(side<0)b.r(0,0,Math.max(0,edge),floor,'343747');
    else b.r(edge,0,Math.max(0,b.w-edge),floor,'343747');
    for(let y=0;y<floor;y+=24) {
      const n=hash(side,y),depth=5+n%11;
      b.poly('454a5b',edge,y,edge-side*depth,y+7,edge-side*(depth-3),y+21,edge,y+25);
      b.line(edge,y+2,edge-side*(depth-2),y+8,'687080');
    }
  }
  b.r(0,floor,b.w,Math.max(0,b.h-floor),'3c3c4a');
  b.r(0,floor,b.w,3,'6c6975');
  b.r(0,floor,b.w,1,'a39a91');
  b.r(0,floor+3,b.w,2,'292b3d');
  for(let y=floor+7;y<b.h;y+=14)for(let x=-8;x<b.w;x+=25) {
    const n=hash(x,y),u=x+(n%7),v=y+(n>>>8)%5;
    b.r(u,v,18,4,'303343');
    b.r(u+2,v,13,1,'777180');
    b.r(u+2,v+1,11,2,'535262');
    if(n%3===0)b.p(u+5,v+1,'93898e');
  }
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
  if(!scenery || scenery.w!==b.w || scenery.h!==b.h) {
    scenery=surface(b.w,b.h,background);
    scenery.freezeLayer();
  }
  b.blit(scenery);
  const center=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  drawGreenPortal(b,center-176,floor,t,color);
  if(!color)chest(b,center+168,floor,claimed);
  else {
    const [glow,outer,mid,core,,light]=palettes[color];
    for(const dx of [-104,0,104,192]){
      const x=center+dx;
      b.r(x-9,floor-86,18,86,outer);
      b.r(x-6,floor-84,12,82,mid);
      b.r(x-4,floor-84,8,82,outer);
      b.glow(x,floor-60,34,glow,.34);
      b.poly(core,x-7,floor-60,x,floor-73,x+7,floor-60,x,floor-47);
      b.line(x,floor-71,x-5,floor-60,light);
    }
  }
}
