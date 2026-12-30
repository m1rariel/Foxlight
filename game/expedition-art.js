import { mix, random, surface, TAU } from './art.js';

// Only the current vista is kept. Moving water, clues and actors draw over it.
let vista;
export function drawVista(b,id,paint) {
  if(vista?.id!==id || vista.image.w!==b.w || vista.image.h!==b.h)
    vista={id,image:surface(b.w,b.h,paint)};
  b.data.set(vista.image.data);
}

export function horizon(b,y,top,light) {
  for(let v=0;v<b.h;v+=3)
    b.r(0,v,b.w,3,mix(top,light,Math.max(0,1-Math.abs(y-v)/Math.max(y,1))));
}

export function peaks(b,y,face,shade,rim,seed) {
  const rand=random(seed);
  for(let x=-38;x<b.w+70;x+=Math.floor(rand(35,81))) {
    const h=Math.floor(rand(32,109)),v=y-h;
    b.poly(face,x-83,y,x-17,v+21,x,v,x+65,y);
    b.poly(shade,x,v,x+22,v+h*.31,x+68,y,x+13,y,x+5,v+36,x-6,v+27);
    b.line(x-17,v+21,x,v,rim);
    b.line(x-9,v+14,x-4,v+11,rim);
  }
}

export function stars(b,y,seed,color) {
  const rand=random(seed);
  for(let i=0;i<b.w/5;i++) {
    const x=rand(0,b.w),v=rand(0,y);
    if(i%17===0)b.star(x,v,2,color);
    else b.p(x,v,color);
  }
}

function wheel(b,x,y,r,metal,shine,teeth) {
  for(let i=0;i<teeth;i++) {
    const a=TAU*i/teeth,dx=Math.cos(a),dy=Math.sin(a);
    if(i%4===0)b.line(x,y,x+dx*r,y+dy*r,metal,3);
    b.line(x+dx*r,y+dy*r,x+dx*(r+5),y+dy*(r+5),metal,4);
  }
  for(let i=0;i<96;i++) {
    const a=TAU*i/96,u=x+Math.cos(a)*r,v=y+Math.sin(a)*r;
    b.line(u,v,x+Math.cos(a+TAU/96)*r,y+Math.sin(a+TAU/96)*r,metal,4);
    b.p(u,v-2,shine);
  }
  b.oval(x,y,7,7,metal);b.oval(x,y,3,3,shine);
}

function skyline(b,c,y,sky) {
  const rand=random(134);
  for(let layer=0;layer<2;layer++) {
    const wall=sky?['495d82','2c405f'][layer]:['393443','282737'][layer];
    const roof=sky?['687fa0','405779'][layer]:['55424a','423342'][layer];
    const light=sky?'a8c6ce':'ca8659';
    for(let x=-10;x<b.w+30;x+=Math.floor(rand(18,44))) {
      const w=Math.floor(rand(8,21)),v=y-Math.floor(rand(24,104))-(!layer?32:0);
      b.r(x-w,v,2*w,y-v,wall);
      b.poly(roof,x-w-4,v,x,v-w*(sky?2:1),x+w+4,v);
      b.r(x-w,v,w,2,roof);
      if(sky)b.r(x-1,v-w*2-8,2,12,roof);
      for(let u=x-w+5;u<x+w-2;u+=7) {
        b.r(u,v+6,2,sky?8:4,rand()<.44?light:roof);
        b.p(u,v+5,roof);
      }
    }
  }
  if(!sky)for(const side of [-1,1]) {
    const x=c+side*148;
    b.line(x-79,y-142,x,y-127,'191c2a',2);
    b.line(x,y-127,x+79,y-150,'191c2a',2);
    for(const i of [-2,-1,0,1,2]) {
      const u=x+i*29,v=y-127-Math.abs(i)*(i<0?5:8);
      b.r(u,v,1,9,'171927');b.r(u-2,v+7,5,7,'ae6042');
      b.r(u-1,v+8,3,4,'ffca79');b.glow(u,v+10,19,'ff9842',.32);
    }
  }
}

function archive(b,c,y) {
  for(let i=-Math.ceil(c/68);i<=Math.ceil(c/68);i++) {
    const x=c+i*68;
    if(!i) {
      b.oval(x,y-138,29,29,'936750');b.oval(x,y-138,26,26,'503953');
      b.oval(x,y-138,19,19,'986d5c');b.oval(x,y-138,15,15,'e2ad72');
      for(const d of [-22,-10,9,21])b.r(x+d,y-161,2,47,'48324a');
      b.r(x-27,y-139,55,2,'48324a');b.glow(x,y-138,77,'ffad5c',.27);
      continue;
    }
    b.r(x-31,0,62,y,'211929');
    const rand=random(i*123);
    for(let v=y-31;v>0;v-=19) {
      for(let u=x-28;u<x+26;u+=5) {
        const h=Math.floor(rand(8,17));
        b.r(u,v-h,4,h,['583948','524154','3e394d','614245'][Math.floor(rand(0,4))]);
        b.r(u,v-h+3,3,1,'805750');
      }
      b.r(x-30,v,60,3,'432c39');
    }
    b.r(x-34,0,8,y,'382536');b.r(x-32,0,1,y,'745048');
  }
  b.shade(0,y-103,b.w,103,'150f22',.52);
}

function vault(b,c,y,flooded) {
  const stone=flooded?'20404c':'49313a',edge=flooded?'3a6667':'875443';
  const dark=flooded?'152b39':'281d2a';
  for(let i=-4;i<=4;i++) {
    const x=c+i*82,v=y-126;
    b.poly(stone,x-45,0,x+45,0,x+45,y,x+29,y,x+29,v+15,x,v-18,x-29,v+15,x-29,y,x-45,y);
    for(const d of [-1,1])b.line(x,v-20,x+d*30,v+14,edge,2);
    b.r(x-49,v+11,16,y-v-11,dark);b.r(x-46,v+13,3,99,edge);
    for(const h of [6,12,83])b.r(x-53,v+h,24,3,edge);
    if(flooded) {
      for(let j=0;j<7;j++) {
        const u=x-37+j*4,l=(i*i*11+j*17)%47;
        b.line(u,v-19,u-4,v+l,stone,2);
        b.line(u-4,v+l,u+1,v+l-6,edge,2);
      }
    } else {
      b.poly(dark,x-12,v+2,x+12,v+2,x+10,v+45,x,v+57,x-10,v+45);
      b.poly(edge,x-7,v+22,x,v+11,x+7,v+22,x,v+34);
      b.oval(x,v+22,3,6,dark);
    }
  }
}

export function caps(b,y,stem,cap,gills) {
  const rand=random(131);
  for(let x=-15;x<b.w+60;x+=Math.floor(rand(51,105))) {
    const v=y-rand(71,163),w=rand(28,57);
    b.poly(stem,x-18,y,x-6,v+36,x-9,v,x+8,v,x+4,v+30,x+21,y);
    b.oval(x,v,w,10,gills);
    for(let i=-4;i<=4;i++)b.line(x+i*2,v+7,x+i*w/5,v-2,stem,2);
    b.poly(cap,x-w-2,v,x-w*.67,v-19,x-7,v-32,x+w*.44,v-27,x+w+3,v);
    b.line(x-w*.67,v-19,x-7,v-32,gills);
    for(let j=0;j<7;j++)b.oval(x+rand(-.55,.55)*w,v-rand(6,17),rand(1,4),2,gills);
    b.glow(x,v+5,43,gills,.23);
  }
}

function den(b,c,y) {
  peaks(b,y-20,'484048','302e39','9c7058',11);
  for(const d of [-1,1]) {
    const x=c+d*145;
    b.poly('201c29',x-d*122,0,x+d*310,0,x+d*310,y,x-d*8,y,x+d*30,y-87,x-d*27,y-148);
    for(let j=0;j<6;j++) {
      const u=x+d*(j*17-35),v=y-130+j*13;
      b.line(u,0,u+d*18,v,'44303a',9);
      b.line(u+d*18,v,u-d*13,v+30,'44303a',6);
      b.line(u-d*13,v+30,u-d*31,v+32,'94634c',2);
    }
  }
  for(let i=0;i<9;i++) {
    const x=c-69+i*17,v=y-45-Math.round(Math.sin(i*.4)*36);
    b.line(x,y,x-6,v+22,'604748',5);
    b.line(x-6,v+22,x+1,v+5,'836051',4);
    b.line(x+1,v+5,x+9,v,'a27b5e',2);
  }
}

const horizons={
  127:['14152a','765351'],128:['191523','673a45'],129:['291c29','bd7747'],
  130:['102335','368384'],131:['11142b','375767'],133:['342333','bd8059'],
  134:['0d1026','50446a'],135:['25345b','8eafbe'],136:['1a1523','9b4635'],137:['21172a','b24532'],
};

function landscape(b,id,c,y) {
  horizon(b,y-58,...horizons[id]);
  switch(id) {
    case 127: skyline(b,c,y,false);break;
    case 128: archive(b,c,y);break;
    case 129: case 130: vault(b,c,y,id===130);break;
    case 131: caps(b,y,'28314b','44375c','668c99');break;
    case 133: den(b,c,y);break;
    case 134:
      stars(b,y,134,'a59bc3');
      b.glow(c-104,y-138,58,'b9c9ff',.32);
      b.oval(c-104,y-138,19,19,'c6cbe2');b.oval(c-97,y-143,17,17,'393352');
      wheel(b,c+54,y-108,69,'342b46','926759',48);
      wheel(b,c+54,y-108,42,'564358','af8662',24);
      peaks(b,y+18,'252338','1a192e','544564',14);break;
    case 135:
      b.glow(c-48,y-126,90,'ffdfae',.42);
      skyline(b,c,y,true);
      for(let i=0;i<25;i++)b.oval(i*33,y-25-(i*37%29),47,13,'354c6a');
      break;
    case 136:
      for(let i=-3;i<=3;i++) {
        const x=c+i*115;
        b.r(x-15,0,30,y,'30202c');b.r(x+8,0,3,y,'663a38');
        for(let v=y-24;v>0;v-=39)b.r(x-18,v,36,6,'482b33');
      }
      wheel(b,c-95,y-95,54,'241d2a','945344',36);
      wheel(b,c-21,y-132,26,'36202b','945344',20);
      for(const x of [c-207,c+58,c+176])for(let v=0;v<y-63;v+=11) {
        b.oval(x,v,4,7,'221b27');b.oval(x,v,2,5,'764039');b.r(x-1,v+3,3,7,'241925');
      }
      break;
    case 137:
      peaks(b,y,'6f3238','482433','c45136',25);
      for(let i=-4;i<=4;i++) {
        const x=c+i*81,h=y-66-i*i*8;
        b.poly('391d2b',x-24,y+80,x-19,h,x+7,h-14,x+23,y+80);
        b.line(x-19,h,x+7,h-14,'ab4735',2);
        b.line(x-18,h,x-13,h+23,'823439',2);
      }
      b.glow(c,y+25,116,'e23b18',.45);break;
  }
}

export function drawInterior(b,id,c,y) {
  drawVista(b,id,layer=>{
    landscape(layer,id,c,y);
    // Keep the playable planes darker than their walkable rims.
    layer.shade(0,y-56,b.w,b.h,'0f1122',.34);
    const rand=random(id);
    for(const side of [-1,1]) {
      const edge=c+side*232;
      layer.r(side<0?0:edge,0,Math.max(0,c-231),b.h,'131421');
      for(let v=-12;v<b.h;v+=27) {
        const x=edge-side*rand(2,15);
        layer.poly('1a1929',edge+side*30,v-10,x,v+5,x+side*3,v+29,edge+side*30,v+42);
        layer.line(x,v+5,x+side*3,v+26,mix(horizons[id][1],'171624',.53),2);
      }
    }
    if([127,128,129,131,133,136].includes(id)) {
      layer.r(0,y,b.w,b.h-y,'151522');
      for(let v=y+4;v<b.h;v+=15)for(let x=c-253;x<c+232;x+=31) {
        const u=x+(v%2)*14;
        layer.r(u,v,29,13,mix('171723',horizons[id][1],rand(.05,.18)));
        layer.r(u+2,v,rand(6,24),1,'383040');
      }
    }
  });
}
