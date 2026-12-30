import { mix, mod, TAU } from './art.js';
import { text } from './type.js';
import { railStart, railEnd } from './dungeon-mechanics.js';

const volumeKinds = new Set(['spikes','water','sluice','ice','wind','press','lava']);
export const isDungeonVolume = kind => volumeKinds.has(kind);
export const dungeonFeatureColor = ({kind,active,warning}) => {
  if(warning)return 'f5c35f';
  if(kind==='water'||kind==='wind'||kind==='ice')return '9fe4f8';
  if(kind==='sluice')return 'b99869';
  if(kind==='spikes'||kind==='press'||kind==='lava')return active?'ff8361':'ad8c76';
  return active?'90f1b1':'ffcf79';
};

const signal = 'fff4bd';
const dormant = 'b58255';

function mark(b,label,x,y,color) {
  if(label===undefined || label==='')return;
  if(label==='✦') {
    b.r(x-8,y-4,17,17,'211824');
    b.r(x-8,y-4,17,1,color);
    b.poly('ffe293',x,y-2,x+2,y+2,x+6,y+4,x+2,y+6,x,y+10,x-2,y+6,x-6,y+4,x-2,y+2);
    return;
  }
  const w=String(label).length*6+5;
  b.r(x-Math.floor(w/2),y-2,w,11,'191727');
  b.r(x-Math.floor(w/2),y-2,w,1,color);
  text(b,label,x,y,signal,.5);
}

function rail(b,x,y,w,p) {
  const [ink,shade,face,edge]=p;
  b.r(x,y+4,w,6,shade);
  for(let u=2;u<w-3;u+=10) {
    b.r(x+u,y+3,4,9,ink);
    b.p(x+u+1,y+7,face);
  }
  b.r(x,y+3,w,2,face);
  b.r(x,y+3,w,1,edge);
}

export function paintMineRail(b,cam,floor,p) {
  const x=railStart-cam,w=railEnd-railStart;
  rail(b,x,floor,w,p);
  b.r(x,floor,w,1,p[3]);
}

function timberFrame(b,x,y,w,h,p) {
  const [ink,shade,face,edge]=p;
  b.r(x,y-h,6,h,shade);
  b.r(x+w-6,y-h,6,h,shade);
  b.r(x,y-h,w,6,face);
  b.line(x+3,y-h+3,x+21,y-h+24,face,4);
  b.line(x+w-4,y-h+3,x+w-23,y-h+24,face,4);
  b.r(x,y-h,w,1,edge);
  b.r(x+1,y-h+6,1,h-6,face);
  b.r(x+w-2,y-h+6,1,h-6,ink);
}

function masonry(b,x,y,w,h,p) {
  const [ink,shade,face,edge]=p;
  b.r(x,y-h,w,h,shade);
  for(let v=2;v<h;v+=11) {
    b.r(x,y-v,w,1,ink);
    for(let u=(v%2)*14+7;u<w;u+=23)b.r(x+u,y-v-10,1,11,ink);
  }
  b.r(x,y-h,w,2,face);
  b.r(x+2,y-h+3,2,h-3,edge);
}

function shelf(b,x,y,light,p,n) {
  const [ink,shade,face,edge]=p;
  b.r(x-24,y-49,49,49,ink);
  for(let v=y-4;v>=y-40;v-=18){
    for(let j=0;j<7;j++){
      const u=x-18+j*6,h=7+mod(j*7+n+v,8);
      b.r(u,v-h,4,h,[face,'836d94','9f5d51','ad8258'][mod(j+n,4)]);
      b.r(u,v-h+2,4,1,edge);
    }
    b.r(x-24,v,49,4,shade);
    b.r(x-23,v,47,1,face);
  }
  b.r(x-23,y-49,3,47,face);
  b.r(x+20,y-49,3,47,face);
  b.r(x-25,y-49,51,3,face);
  b.poly(light,x-8,y-51,x,y-55,x+8,y-51,x,y-48);
}

function fungus(b,x,y,w,h,p,lit) {
  const [ink,shade,face,edge]=p;
  b.poly(shade,x-8,y,x-5,y-h+3,x+5,y-h+3,x+8,y);
  b.line(x-4,y-2,x-2,y-h+4,face,2);
  b.oval(x,y-h+3,w,Math.max(3,Math.floor(w/4)),ink);
  b.poly(face,x-w,y-h,x-w*.62,y-h-w*.38,x+3,y-h-w*.48,x+w*.7,y-h-w*.31,x+w,y-h);
  b.r(x-w+2,y-h,w*2-3,2,lit);
  for(let j=-1;j<=1;j++){
    b.oval(x+j*w/3-2,y-h-w*.22,2,1,edge);
    b.line(x+j*w/3,y-h+2,x+2*j,y-h+5,face);
  }
}

function crystal(b,x,y,w,h,p,n) {
  const [ink,shade,face,edge]=p;
  const tip=x+mod(n*7,15)-7;
  b.poly(shade,x-w,y,tip-w*.7,y-h*.7,tip,y-h,tip+w*.75,y-h*.67,x+w,y);
  b.poly(face,x-w,y,tip-w*.7,y-h*.7,tip,y-h,x+1,y);
  b.line(tip-w*.7,y-h*.7,tip,y-h,edge);
  b.line(tip,y-h,x+1,y,ink);
}

function dial(b,x,y,r,t,p) {
  const [ink,shade,face,edge]=p;
  b.oval(x,y,r+3,r+3,ink);
  b.oval(x,y,r+1,r+1,face);
  b.oval(x,y,r-2,r-2,shade);
  for(let j=0;j<12;j++){
    const a=TAU*j/12,dx=Math.cos(a),dy=Math.sin(a);
    b.line(x+dx*(r-5),y+dy*(r-5),x+dx*(r-2),y+dy*(r-2),edge);
  }
  const a=t*.7;
  b.line(x,y,x+Math.cos(a)*(r-4),y+Math.sin(a)*(r-4),edge,2);
  b.oval(x,y,3,3,face);
}

export function paintDungeonLandmark(b,id,x,y,index,p,t) {
  const [ink,shade,face,edge]=p;
  const w=48,h=55+(index%3)*13;
  switch(id) {
    case 'green':
    case 132:
    case 137:
      for(let j=-1;j<=1;j++)crystal(b,x+j*13,y,8+(j===0?4:0),h*(j===0?.81:.47),p,index+j);
      b.glow(x,y-h*.48,22,edge,.24);
      break;
    case 'blue':
      b.poly(shade,x-17,y,x-10,y-38,x+10,y-38,x+17,y);
      b.r(x-17,y-38,35,3,face);
      b.r(x-11,y-42,23,3,edge);
      b.poly(edge,x-7,y-42,x+2,y-57,x+9,y-42);
      b.glow(x,y-48,23,edge,.28);
      break;
    case 'purple':
      b.poly(shade,x-24,y,x-18,y-25,x+16,y-25,x+23,y);
      b.r(x-4,y-h,9,h,face);
      b.poly(ink,x-16,y-h+3,x+17,y-h+3,x+10,y-h+34,x,y-h+42,x-11,y-h+35);
      b.poly(edge,x-6,y-h+18,x,y-h+9,x+7,y-h+18,x,y-h+27);
      break;
    case 'gold':
      masonry(b,x-18,y,36,49,p);
      b.poly(shade,x-24,y-49,x,y-61,x+24,y-49);
      b.r(x-22,y-49,45,2,face);
      b.poly(edge,x-7,y-30,x,y-38,x+7,y-30,x,y-22);
      break;
    case 'black':
      b.line(x-15,y,x-22,y-31,shade,6);
      b.line(x+16,y,x+22,y-28,shade,6);
      b.glow(x,y-h*.46,43,edge,.35);
      for(let j=0;j<4;j++) {
        const u=x+(j-2)*12,v=y-h*.45+Math.sin(t*1.1+j*2+index)*9;
        b.poly(j%2?edge:face,u-5,v,u,v-6,u+6,v,u,v+5);
      }
      break;
    case 126:
      timberFrame(b,x-w/2,y,w,h,p);
      b.r(x-2,y-h,2,28,ink);
      b.r(x-5,y-h+25,8,7,face);
      b.r(x-2,y-h+26,3,3,edge);
      b.glow(x,y-h+27,23,edge,.33);
      break;
    case 127:
      masonry(b,x-w/2,y,w,42,p);
      b.poly(ink,x-w/2-5,y-42,x,y-h-5,x+w/2+5,y-42);
      b.poly(face,x-w/2-5,y-43,x,y-h-5,x+w/2-1,y-43);
      b.line(x-w/2-5,y-43,x,y-h-5,edge);
      b.r(x-8,y-31,17,13,ink);
      b.r(x-6,y-29,13,9,edge);
      b.r(x-1,y-30,2,11,shade);
      b.glow(x,y-25,21,edge,.19);
      break;
    case 128:
      shelf(b,x,y,edge,p,index);
      break;
    case 129:
      masonry(b,x-31,y,62,20,p);
      b.poly(shade,x-22,y-20,x-17,y-49,x+17,y-49,x+23,y-20);
      b.r(x-14,y-44,29,25,ink);
      b.oval(x,y-39,6,6,face);
      b.r(x-5,y-34,11,13,face);
      b.p(x-2,y-39,edge);
      b.p(x+2,y-39,edge);
      break;
    case 130:
      masonry(b,x-24,y,12,h,p);
      masonry(b,x+12,y,12,h,p);
      b.poly(shade,x-32,y-h,x,y-h-17,x+32,y-h);
      b.line(x-30,y-h,x,y-h-16,face,2);
      for(const u of [-26,17])b.line(x+u,y-h,x+u-5,y-h+30,face,2);
      break;
    case 131:
      fungus(b,x-14,y,12,16,p,face);
      fungus(b,x+11,y,22,h*.57,p,edge);
      b.glow(x+11,y-h*.57,31,edge,.29);
      break;
    case 133:
      for(const d of [-1,1]){
        b.line(x+d*21,y,x+d*26,y-28,shade,8);
        b.line(x+d*26,y-28,x+d*15,y-h+12,face,5);
        b.line(x+d*15,y-h+12,x+d*4,y-h,face,3);
        b.line(x+d*21,y-20,x+d*26,y-29,edge);
      }
      break;
    case 134:
      b.poly(shade,x-20,y,x-5,y-48,x+5,y-48,x+20,y);
      dial(b,x,y-h*.78,Math.round(h*.34),t+index,p);
      break;
    case 135:
      masonry(b,x-19,y,39,h,p);
      b.poly(face,x-28,y-h,x+1,y-h-27,x+28,y-h);
      b.line(x-28,y-h,x+1,y-h-27,edge);
      b.r(x-2,y-h-37,2,12,face);
      b.r(x-6,y-h+10,12,21,ink);
      b.r(x-3,y-h+15,6,14,edge);
      break;
    case 136:
      masonry(b,x-22,y,44,36,p);
      b.r(x+10,y-h,10,h,shade);
      b.r(x+12,y-h+1,2,h-2,face);
      b.poly(ink,x-14,y-2,x-14,y-21,x-7,y-29,x+7,y-29,x+14,y-21,x+14,y-2);
      b.r(x-10,y-3,21,3,edge);
      b.glow(x,y-5,31,edge,.42);
      break;
  }
}

function waves(b,x,y,w,h,t,hot) {
  const light=hot?'ffc963':'a1ebe6',dark=hot?'cf3a35':'375c83';
  b.shade(x,y,w,h,dark,hot?.8:.46);
  b.r(x,y,w,1,light);
  const from=Math.max(2,Math.floor(-x/24)*24-24);
  for(let u=from;u<Math.min(w-3,b.w-x+26);u+=24){
    const v=Math.floor(h*.38+Math.sin(t*3+u*.16)*h*.31);
    b.r(x+u,y+v,Math.min(11+Math.round(4*Math.sin(u+t)),w-u),1,light);
    if(v>5)b.r(x+u+3,y+v-4,2,2,dark);
  }
}

function volume(b,f,x,y,t,p) {
  const {kind,w,h,active,warning}=f,[ink,shade,face,edge]=p;
  const left=x-w/2,light=dungeonFeatureColor(f);
  switch(kind) {
    case 'spikes': {
      b.r(left,y+h-3,w,3,shade);
      for(let u=0;u<w;u+=12) {
        const end=Math.min(w-1,u+11),peak=(u+end)/2;
        const top=active?y:y+h-(warning?7:4);
        b.poly(active?face:ink,left+u,y+h-2,left+peak,top,left+end,y+h-2);
        b.line(left+u,y+h-2,left+peak,top,light);
      }
      break;
    }
    case 'water':
      waves(b,left,y,w,h,t,false);
      break;
    case 'sluice':
      b.r(left,y,w,h,ink);
      for(let u=3;u<w-2;u+=6)b.r(left+u,y,2,h,face);
      b.r(left,y+h-5,w,5,shade);
      b.r(left,y+h-4,w,1,edge);
      break;
    case 'lava':
      if(active)waves(b,left,y,w,h,t,true);
      else {
        b.shade(left,y,w,h,'40213b',.7);
        b.r(left,y,w,2,'a64e43');
        for(let u=6;u<w-5;u+=14)b.line(left+u,y+1,left+u-4,y+h-1,'a64e43');
      }
      if(warning)b.r(left,y,w,2,light);
      break;
    case 'ice':
      b.shade(left,y,w,h,'659eb5',.44);
      b.r(left,y,w,2,light);
      for(let u=5;u<w-8;u+=23) {
        const d=Math.min(u+12,w-1);
        b.line(left+u,y+2,left+d,y+Math.min(8,h-1),light);
        b.line(left+d,y+Math.min(8,h-1),left+d+3,y+h-1,'5b90af');
      }
      break;
    case 'wind': {
      b.shade(left,y,w,h,'7fafd1',.16);
      for(let u=7;u<w-6;u+=13){
        const v=mod(u*3-t*75,h);
        b.r(left+u,y+v,1,Math.min(11,h-v),light);
      }
      for(let u=15;u<w-10;u+=27) {
        const v=y+h*.59;
        b.line(left+u-4,v,left+u,v-6,light,2);
        b.line(left+u,v-6,left+u+4,v,light,2);
      }
      break;
    }
    case 'press': {
      const travel=h-9;
      b.r(x-4,y-21,8,22+travel,shade);
      b.r(x-1,y-21,2,22+travel,face);
      if(active || warning)b.shade(left,y,w,travel,light,active?.17:.09);
      b.r(left,y+travel,w,9,ink);
      b.r(left+1,y+travel,w-2,3,face);
      for(let u=4;u<w-4;u+=9)b.r(left+u,y+travel+5,3,3,light);
      if(warning)b.glow(x,y+travel+8,23,light,.4);
      break;
    }
  }
}

function deck(b,x,y,w,p,light) {
  const [ink,shade,face]=p,left=x-Math.floor(w/2);
  b.r(left,y,w,8,ink);
  b.r(left+2,y+2,w-4,3,face);
  b.r(left,y,w,1,light);
  for(let u=5;u<w-4;u+=10)b.r(left+u,y+3,3,2,shade);
}

export function paintDungeonFeature(b,f,cam,floor,t,p) {
  const {kind,w,h,active,label}=f,[ink,shade,face,edge]=p;
  const x=Math.round(f.x-cam),y=Math.round(f.y+floor);
  if(x+w/2<-42 || x-w/2>b.w+42)return;
  if(isDungeonVolume(kind)){
    if(y+h>=0 && y-24<b.h)volume(b,f,x,y,t,p);
    return;
  }
  if(y<-24 || y-96>=b.h)return;
  const light=active?'a6f1c1':dormant;
  let labelY=y-44;
  switch(kind) {
    case 'lift':
      for(const d of [-1,1]){
        const u=x+d*Math.floor(w/2);
        b.r(u-2,y-39,5,39,shade);
        b.r(u,y-39,1,39,edge);
        b.r(u-3,y-11,7,11,face);
      }
      deck(b,x,y,w,p,light);
      b.glow(x,y+3,29,light,.34);
      break;
    case 'beacon':
      b.poly(shade,x-16,y,x-6,y-17,x-6,y-32,x+6,y-32,x+6,y-17,x+16,y);
      b.r(x-13,y-32,26,4,face);
      b.poly(light,x-6,y-33,x,y-42,x+6,y-33,x,y-30);
      if(active){
        b.oval(x,y-36-Math.sin(t*8)*2,4,6,signal);
        b.glow(x,y-37,32,signal,.7);
      }
      labelY=y-54;
      break;
    case 'scale':
      deck(b,x,y-2,w,p,light);
      b.r(x-2,y-21,5,18,face);
      b.line(x-w*.4,y-22,x+w*.4,y-22+(active?0:4),face,2);
      for(const d of [-1,1]){
        const u=x+w*.34*d,v=y-22+(!active&&d>0?4:0);
        b.line(u-4,v,u-7,v+8,edge);
        b.line(u+4,v,u+7,v+8,edge);
        b.oval(u,v+8,8,2,light);
      }
      break;
    case 'rift':
      b.poly(shade,x-19,y,x-21,y-32,x-10,y-50,x+11,y-49,x+21,y-30,x+19,y);
      b.oval(x,y-23,14,23,ink);
      for(let j=0;j<8;j++) {
        const a=t+j*TAU/8,rx=12+Math.sin(t+j);
        b.star(x+rx*Math.sin(a),y-23+19*Math.cos(a),j%3===0?3:2,light);
      }
      b.glow(x,y-22,35,edge,.44);
      labelY=y-62;
      break;
    case 'cart':
      for(const d of [-1,1]){
        const u=x+d*(w*.5-6);
        b.oval(u,y-4,5,5,ink);
        b.oval(u,y-4,2,2,face);
      }
      b.poly(face,x-w/2,y-22,x+w/2,y-22,x+w/2-5,y-7,x-w/2+6,y-7);
      b.r(x-w/2,y-23,w,3,edge);
      for(let u=-w/2+6;u<w/2-2;u+=10)b.r(x+u,y-19,2,10,shade);
      b.p(x,y-13,light);
      break;
    case 'house':
      masonry(b,x-21,y,42,37,p);
      b.poly(face,x-27,y-37,x,y-57,x+27,y-37);
      b.line(x-27,y-37,x,y-57,edge);
      b.r(x-10,y-30,20,30,ink);
      b.r(x-8,y-28,16,28,shade);
      b.r(x-5,y-27,2,26,face);
      b.r(x+3,y-14,4,3,light);
      if(active)b.glow(x,y-18,24,light,.34);
      labelY=y-70;
      break;
    case 'book':
      shelf(b,x,y,light,p,Math.round(f.x));
      b.poly(light,x-12,y-11,x-4,y-11,x-2,y-7,x-16,y-7);
      labelY=y-66;
      break;
    case 'spring':
      fungus(b,x,y,w/2,24,p,light);
      b.glow(x,y-23,29,edge,.39);
      labelY=y-49;
      break;
    case 'tracks':
      for(let j=0;j<4;j++){
        const u=x-17+j*11,v=y-1-j%2*4;
        b.oval(u,v-1,4,2,face);
        for(let k=-1;k<=1;k++)b.p(u+2*k,v-4+(k===0?0:1),light);
      }
      labelY=y-20;
      break;
    case 'orbit':
      deck(b,x,y,w,p,light);
      for(const d of [-1,1]) {
        const u=x+d*(w/2-8);
        dial(b,u,y+9,7,t,p);
        b.glow(u,y+9,16,edge,.35);
      }
      break;
    case 'anvil':
      b.r(x-12,y-7,24,7,shade);
      b.poly(face,x-25,y-23,x+23,y-23,x+11,y-16,x+4,y-14,x+10,y-8,x-11,y-8,x-5,y-14,x-16,y-17);
      b.r(x-24,y-23,46,2,edge);
      if(active)b.star(x+4,y-24,4,signal);
      break;
  }
  mark(b,label,x,labelY,light);
}

export function paintDungeonFloor(b,id,x,y,i,p) {
  const [ink,shade,face,edge]=p;
  const w=64;
  b.r(x,y,w,b.h-y,ink);
  if(id===126||id===136) {
    b.r(x,y,w,13,shade);
    if(id===136)rail(b,x,y,w,p);
    for(let j=0;j<3;j++){
      const v=x+5+j*22;
      b.line(v,y+14,v+16,y+25,shade,3);
      b.line(v+16,y+25,v+16,y+50,shade,3);
    }
  } else if(id===127||id===128||id===129||id===130||id===132||id===135||id==='blue'||id==='gold'){
    for(let row=0;row<5;row++){
      const width=id===129?30:id===128?11:20,v=y+row*12+4;
      for(let u=row%2?-Math.floor(width/2):0;u<w;u+=width+1){
        const start=Math.max(0,u),end=Math.min(w,u+width),n=mod(u+i*17+row*3,11);
        b.r(x+start,v,end-start,11,mix(shade,ink,(row+n*.13)/7));
        b.r(x+start,v,Math.min(end-start,7+n),1,row===0?face:shade);
      }
    }
    if(id===132)for(let j=0;j<5;j++){
      const u=x+5+12*j,h=6+mod(i*11+j*7,18);
      b.poly(face,u,y+2,u+7,y+2,u+5,y+h);
    }
  } else {
    for(let j=0;j<5;j++){
      const u=x+Math.min(w-17,j*13),h=8+mod(i*21+j*19,46);
      b.poly(shade,u,y+3,u+15,y+3,u+11,y+h,u+4,y+h+7);
      b.line(u,y+3,u+4,y+11,face);
      if(id===137)b.line(u+2,y+3,u+5,y+h-1,mix(face,edge,.4));
      if(id===131||id==='green')b.r(u+2,y+4,5,2,face);
    }
    if(id==='black'||id==='purple')for(let u=5;u<w;u+=10)b.p(x+u,y+8+mod(i*3+u,16),edge);
  }
  b.r(x,y,w,3,face);
  b.r(x,y,w,1,edge);
}

export function paintDungeonLedge(b,id,x,y,w,p) {
  const [ink,shade,face,edge]=p;
  b.r(x,y,w,6,face);
  for(let u=0;u<w;u+=12){
    const span=Math.min(11,w-u),v=x+u;
    b.r(v,y+2,span,2,shade);
    if(span<6)continue;
    if(id===131) {
      b.oval(v+3,y+5,5,4,shade);
      b.line(v+3,y+6,v+3,y+13,face,2);
    } else if(id===132 || id===137 || id==='black') {
      b.poly(face,v+1,y+5,v+span-1,y+5,v+Math.floor(span/2),y+13+mod(u*7,13));
    } else if(id===126 || id===127 || id===136) {
      b.line(v+1,y+6,v+span-1,y+13,shade,3);
      b.r(v+2,y+3,2,2,edge);
    } else if(id===130||id==='green') {
      b.line(v+3,y+6,v+2,y+13+mod(u*7,10),shade,2);
      b.r(v+1,y+9,4,2,face);
    }
  }
  if(id===135 || id===134){
    for(let u=7;u<w-6;u+=19){
      b.oval(x+u,y+7,6,3,ink);
      b.r(x+u-2,y+6,5,2,edge);
    }
  }
  b.r(x,y,w,1,edge);
}
