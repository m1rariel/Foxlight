import { caps, drawVista, horizon, peaks, stars } from './expedition-art.js';
import { floor, sin, mix, random, limit } from './art.js';
import { defeatPose } from './boss-exit.js';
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

function grove(b,y,jungle,sky,far,middle) {
  const rand=random(jungle?15:31);
  for(let x=-28;x<b.w+70;x+=Math.floor(rand(35,83))) {
    const v=y-rand(86,161),w=rand(7,14);
    b.poly(far,x-w*2,y,x-w,v,x+6,v-58,x+w+3,v,x+w,y);
    for(let i=0;i<7;i++)b.oval(x+rand(-43,43),v+rand(-20,21),rand(16,43),rand(10,21),far);
  }
  for(const d of [-1,1]) {
    const x=floor(b.w/2)+d*201;
    b.poly(sky,x+d*102,y,x-d*45,y,x-d*7,y-42,x-d*34,y-139,x-d*97,0,x+d*83,0);
    for(let j=0;j<5;j++) {
      const u=x+d*(j*11-21);
      b.line(u-37*d,0,u,y-83,far,4);
      b.line(u,y-83,u-5*d,y-37,far,3);
      b.line(u-5*d,y-37,u-54*d,y,far,4);
    }
    for(let i=0;i<24;i++) {
      const u=x+rand(-117,117),v=rand(-15,45);
      b.oval(u,v,33,16,sky);
      if(jungle) {
        const h=rand(19,98);
        b.line(u,v,u+4,v+h,sky,2);
        b.poly(middle,u+4,v+h,u-4,v+h-13,u+3,v+h-9);
      }
    }
  }
}

function paintRealm(b,biome,night,palette) {
  const [sky,far,middle,ground,edge]=palette;
  const y=floor(b.h/2)+64,c=floor(b.w/2),rand=random(118);
  horizon(b,y-58,sky,mix(middle,edge,.24));
  switch(biome) {
    case 'valley': case 'jungle':
      grove(b,y,biome==='jungle',sky,far,middle);break;
    case 'mushroom':
      stars(b,y,131,'936aa4');
      caps(b,y,far,'53365d','aa6e9a');break;
    case 'frost':
      stars(b,y,32,'7493ab');
      for(let x=0;x<b.w;x+=3) {
        const v=52+sin(x*.024)*15+sin(x*.042)*7;
        for(let i=0;i<7;i++)b.r(x,v-i*6,3,6,mix('659ea1',sky,i/7));
      }
      peaks(b,y-14,middle,far,edge,71);
      peaks(b,y+9,far,sky,middle,81);break;
    case 'desert':
      b.oval(c-71,y-126,34,34,'d09368');b.glow(c-71,y-126,76,'fead61',.27);
      for(const [x,h] of [[c+40,128],[c-103,79],[c+169,65]]) {
        b.poly(far,x-h,y,x,y-h,x+h,y);
        b.poly('664451',x,y-h,x+h,y,x+16,y);
        b.line(x-25,y-h+25,x,y-h,'d29a6d');
      }
      for(const d of [-1,1])for(let i=0;i<2;i++) {
        const x=c+d*(155+i*59),v=y-106-i*63;
        b.r(x-13,v,26,y-v,sky);b.r(x-d*9,v,4,y-v,far);
        for(const h of [0,7,28,66])b.r(x-18,v+h,36,4,far);
        b.r(x-20,v,40,2,middle);
      }
      break;
    case 'depths':
      peaks(b,y,'733843',far,'bc5d3d',137);
      for(let x=-18;x<b.w;x+=floor(rand(21,62))) {
        const v=rand(24,92);
        b.poly(sky,x-24,0,x+40,0,x+12,v-14,x,v);
        b.line(x,v,x+12,v-14,far,3);
        b.poly(far,x-14,y,x,y-rand(18,84),x+26,y);
      }
      break;
    case 'crystal':
      stars(b,y,128,'807da1');
      for(let x=-20;x<b.w+50;x+=floor(rand(24,68))) {
        const v=y-rand(49,151),u=x+rand(-49,49);
        b.poly(far,x-24,y,u-18,v+28,u,v,u+18,v+33,x+15,y);
        b.poly(mix(middle,'7869a6',night),u,v,u+18,v+33,x+15,y,x,y);
        b.line(u,v,u+18,v+33,mix(edge,'b2a2d5',night));
        b.line(u-18,v+28,u+18,v+33,middle);
      }
      break;
    case 'sky':
      if(night)stars(b,y,72,mix(sky,edge,night));
      for(let x=-17;x<b.w+40;x+=23) {
        const v=y-rand(15,77);
        b.oval(x,v,41,20,far);b.r(x-40,v,80,y-v,far);
      }
      break;
  }
  for(let i=0;i<12;i++)b.shade(0,y-96+i*8,b.w,8,sky,i*.055);
  b.r(0,y,b.w,b.h-y,ground);
  b.r(0,y,b.w,3,edge);b.r(0,y+3,b.w,3,middle);
  for(let v=y+6;v<b.h;v+=17)for(let x=-33;x<b.w;x+=34) {
    const u=x+(v%2)*17;
    b.r(u,v,33,16,mix(ground,sky,rand(.1,.55)));
    b.r(u+2,v,rand(12,30),1,mix(ground,middle,.42));
    b.line(u+26,v,u+32,v+6,ground,2);
  }
}

const eclipse=['211e3a','37314e','514568','33324b','a69ac2'];

export function drawRealm(b,biome,t,phase,s) {
  const palette=realms[biome];
  if(!palette)return;
  let night=0;
  if(biome==='sky' || biome==='crystal'){
    const end=s && !s.boss ? defeatPose(s,t) : undefined;
    if((end?.pose.phase??phase)===2) {
      const progress=limit(((end?.pose??s?.boss)?.change??1)*2);
      night=progress*progress*(3-2*progress);
      if(end)night*=1-(end.age/.8)**2*(3-2*end.age/.8);
    }
  }
  const colors=biome==='sky' && night?palette.map((v,i)=>mix(v,eclipse[i],night)):palette;
  // Keep the two stable views cached normally. During a dissolve, repaint
  // directly on the destination instead of caching every intermediate hue.
  if(night>0 && night<1)paintRealm(b,biome,night,colors);
  else drawVista(b,biome+night,layer=>paintRealm(layer,biome,night,colors));
  if(biome==='sky') {
    const x=floor(b.w*.7),y=floor(b.h*.2);
    b.glow(x,y,52,mix('fff0ba','c291dd',night),.4);
    b.oval(x,y,20,20,mix('fff0ba','d0c5dd',night));
    if(night)b.oval(x-3,y-2,18*night,18*night,colors[0]);
    for(let i=0;i<7;i++) {
      const u=i*b.w/6+sin(t*.2+i)*6,v=y+34+i%3*13;
      b.oval(u,v,30,3,colors[1]);b.oval(u+8,v-3,13,4,colors[1]);
    }
  }
}
