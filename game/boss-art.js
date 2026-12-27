import { floor, sin } from './art.js';
export { drawBoss } from './boss-portrait.js';

const realms = {
  valley: ['253c42','416354','679066','314343','7e9367'],
  mushroom: ['211f3b','393655','665076','352e49','9e7bab'],
  desert: ['47354a','86604e','c18c63','614751','dfba7f'],
  frost: ['26384f','405773','7290a4','3c4c68','c5e2e8'],
  jungle: ['182f35','2b4f43','46784d','243c38','81a36b'],
  depths: ['241e2d','42313c','6b484a','332935','976451'],
  crystal: ['20213a','303356','45446c','302c49','7b78ac'],
  sky: ['8cbbcf','b0d3d2','d7e4ce','586d8e','faf0bd'],
};

export function drawRealm(b,biome,t,phase) {
  const palette = realms[biome];
  if(!palette) return;
  const [sky,far,middle,ground,edge] = biome==='sky' && phase===2
    ? ['211e3a','37314e','514568','33324b','a69ac2'] : palette;
  const floorY = floor(b.h/2)+64;
  b.r(0,0,b.w,b.h,sky);
  b.r(0,floorY-44,b.w,44,far);
  for(let i=0;i<11;i++) {
    const x=floor(i*b.w/10)-18, h=20+(i*37%59);
    if(biome==='valley' || biome==='jungle') {
      b.r(x,floorY-h-38,11,h+38,far);
      for(let j=0;j<4;j++) b.r(x-15+j*3,floorY-h-50+j*6,39-j*4,8,far);
      if(biome==='jungle') b.line(x+17,0,x+9,62+i%3*19,middle,2);
    } else if(biome==='mushroom') {
      b.r(x+7,floorY-h,8,h,middle);
      b.oval(x+10,floorY-h,24,9,far);
      b.r(x-9,floorY-h,39,3,middle);
      b.r(x+3,floorY-h-7,4,2,edge);
    } else if(biome==='desert') {
      b.r(x,floorY-h,18,h,far); b.r(x-3,floorY-h,24,4,middle);
      for(let j=0;j<3;j++) b.r(x+3,floorY-h+8+j*15,2,8,middle);
    } else if(biome==='frost') {
      for(let j=0;j<6;j++)b.r(x+15-j*5,floorY-h-38+j*10,8+j*10,11,far);
      b.r(x-6,floorY-18,36,18,middle);
      b.r(x-6,floorY-20,36,3,edge);
      b.line(x+13,floorY-15,x+17,floorY-4,far,2);
    } else if(biome==='crystal') {
      const peak=floorY-h-20, facet=phase===2?'7869a6':middle;
      b.poly(far,x-14,floorY,x+4,peak,x+32,peak+18,x+38,floorY);
      b.poly(facet,x+4,peak,x+17,peak+30,x+20,floorY,x-3,floorY);
      b.line(x+4,peak,x+17,peak+30,phase===2?'b2a2d5':edge);
    } else if(biome==='depths') {
      for(let j=0;j<6;j++) b.r(x-j*2,0,8+j*4,6+j*5,far);
      b.r(x,floorY-h/2,23,h/2,middle);
    } else {
      const drift=floor(sin(t*.2+i)*4);
      b.r(x+drift,65+i%3*24,39,5,far);
      b.r(x+7+drift,60+i%3*24,19,5,far);
      if(phase===2) { b.r((i*79+13)%b.w,14+i%4*13,2,2,edge); }
    }
  }
  if(biome==='sky') {
    const sunX=floor(b.w*.7), sunY=floor(b.h*.2);
    b.oval(sunX,sunY,20,20,phase===2?'d0c5dd':'fff0ba');
    if(phase===2) b.oval(sunX-3,sunY-2,18,18,sky);
  }
  b.r(0,floorY,b.w,b.h-floorY,ground);
  b.r(0,floorY,b.w,3,edge);
  b.r(0,floorY+3,b.w,3,middle);
  for(let i=0;i<floor(b.w/17)+1;i++) {
    const x=i*17;
    b.r(x+2,floorY+9+(i%3)*7,7,2,middle);
    b.r(x+7,floorY+30+(i%2)*9,2,5,far);
  }
}
