import { limit, mix, random, surface, TAU } from './art.js';
import { peaks, stars } from './expedition-art.js';

// Zenith, haze, silhouette, rim light and the landmarks from west to east.
const routes={
  126:['11172a','35576b','192032','7dbfc9','shaft vein wheel shaft wheel vein'],
  127:['14152a','765351','282335','e7a65b','town shaft town spire town wheel'],
  128:['191523','673a45','291c2c','d69b60','books spire books dial books books'],
  129:['291c29','99553e','362031','d6a467','spire tomb spire dial tomb spire'],
  130:['102335','368384','152d3a','79cbb6','falls spire tomb falls spire falls'],
  131:['11142b','375767','212138','77c9bf','cap vein cap cap falls cap'],
  132:['152339','5781a4','1b2c47','a8dae3','vein keep spire keep vein keep'],
  133:['251c2c','895239','301e29','c38c63','ribs spire ribs vein ribs ribs'],
  134:['0d1026','50446a','201c36','c49b81','wheel moon spire wheel dial wheel'],
  135:['25345b','839fb5','293b59','efce95','town keep town dial keep town'],
  136:['1a1523','9b4635','291b2a','ec8042','wheel shaft falls wheel shaft wheel'],
  137:['21172a','a0362b','351828','fb7538','vein falls vein vein falls falls'],
  green:['111d2a','34685f','162935','85c9a7','vein falls vein falls ribs falls'],
  blue:['11182d','315e91','192640','89c8ef','spire dial keep spire dial spire'],
  purple:['21172e','643f70','331e3d','d883cb','cap spire cap vein cap cap'],
  gold:['231725','895332','352030','ebb355','tomb dial spire tomb spire dial'],
  black:['0c0a18','483566','191429','b697df','moon vein dial moon spire moon'],
};

function landmark(b,kind,x,y,base,ink,face,rim,rnd) {
  const edge=mix(face,rim,.48);
  switch(kind) {
    case 'town': case 'keep':
      for(let j=-2;j<=2;j++){
        const u=x+j*34,v=y+Math.abs(j)*22+rnd(-14,14);
        b.r(u-16,v,32,base-v,ink);
        b.r(u-15,v,12,base-v,face);
        if(kind==='keep' && j%2) {
          for(let k=-2;k<=2;k++)b.r(u+k*7-2,v-7,5,8,ink);
        } else {
          const tip=v-(kind==='keep'?52:22);
          b.poly(ink,u-21,v,u,tip,u+21,v);
          b.poly(face,u-21,v,u,tip,u-7,v);
          b.line(u-21,v,u,tip,edge);
          b.r(u,tip-10,1,11,ink);
        }
        for(let h=v+10;h<base-9;h+=21)for(let k=-1;k<=1;k++){
          b.r(u+8*k,h,3,7,rnd()<.33?rim:face);
          b.r(u+8*k,h+3,3,1,ink);
        }
      }
      break;
    case 'shaft': case 'books':
      for(let j=-1;j<=1;j++){
        const u=x+j*51,v=y-43+Math.abs(j)*16;
        b.r(u-26,v,6,base-v,ink);
        b.r(u+21,v,6,base-v,ink);
        if(kind==='books')b.r(u-21,v,43,base-v,ink);
        for(let h=v;h<base;h+=kind==='books'?19:46){
          if(kind==='shaft'){
            b.line(u-21,h,u+21,h+42,ink,5);
            b.line(u+21,h,u-21,h+42,ink,4);
          }else for(let k=-20;k<20;k+=5){
            const height=rnd(7,15);
            b.r(u+k,h+18-height,4,height,rnd()<.8?face:edge);
            b.r(u+k,h+15,4,1,ink);
          }
          b.r(u-28,h,56,5,ink);
          b.r(u-28,h,56,1,edge);
        }
      }
      if(kind==='shaft'){
        b.r(x,y-173,2,195,ink);
        b.r(x-6,y+19,14,19,ink);
        b.r(x-3,y+22,8,12,rim);
        b.glow(x,y+26,37,rim,.31);
      }
      break;
    case 'moon': case 'dial': case 'wheel': {
      const r=Math.round(rnd(39,66));
      if(kind==='moon'){
        b.oval(x,y,r,r,rim);
        b.oval(x+7,y-5,r-3,r-3,ink);
        b.glow(x-r,y,56,rim,.27);
        break;
      }
      for(const [a,col] of [[r,ink],[r-4,edge],[r-6,ink],[r-14,face],[r-16,ink]])
        b.oval(x,y,a,a,col);
      for(let i=0;i<32;i++){
        const dx=Math.cos(i*TAU/32),dy=Math.sin(i*TAU/32);
        if(i%4===0)b.line(x,y,x+dx*(r-14),y+dy*(r-14),face,5);
        const d=kind==='wheel'?r:r-12;
        b.line(x+dx*d,y+dy*d,x+dx*(d+6),y+dy*(d+6),kind==='wheel'?ink:edge,4);
      }
      b.oval(x,y,15,15,face);
      b.poly(rim,x,y-12,x+7,y,x,y+12,x-7,y);
      break;
    }
    case 'cap':
      for(const [dx,w,h] of [[-54,32,35],[0,59,0],[61,25,48]]){
        const u=x+dx,v=y+h;
        b.poly(ink,u-9,v,u+8,v,u+18,base,u-22,base);
        b.line(u-5,v,u-10,base,face,5);
        b.oval(u,v,w,w*.32,edge);
        for(let j=-8;j<=8;j++)b.line(u,v-4,u+j*w/9,v+w*.31*Math.sqrt(1-j*j/81),face);
        b.oval(u,v-w*.2,w,w*.41,ink);
        b.oval(u-5,v-w*.29,w*.79,w*.29,face);
        for(let j=0;j<7;j++)b.oval(u+rnd(-.55,.55)*w,v-rnd(.24,.45)*w,3,2,edge);
        b.glow(u,v+8,w,rim,.23);
      }
      break;
    case 'falls':
      for(const [dx,w] of [[-43,12],[-20,39],[25,7],[64,17]]){
        const u=x+dx;
        const top=y-172;
        b.r(u,top,w,base-top,face);
        for(let j=0;j<w;j+=3){
          b.r(u+j,top,2,base-top,mix(face,rim,rnd(.1,.45)));
          b.r(u+j,y+rnd(-90,57),1,rnd(10,38),edge);
        }
        b.oval(u+w/2,base-10,w+8,6,edge);
        b.glow(u,base-16,41,rim,.28);
      }
      break;
    case 'ribs':
      for(let j=-4;j<=4;j++){
        const u=x+j*18,v=y+j*j*4;
        b.line(u,base,u-14,v+27,ink,11);
        b.line(u-14,v+27,u-9,v+9,face,8);
        b.line(u-9,v+9,u+3,v,edge,4);
      }
      break;
    case 'tomb':
      for(let j=0;j<12;j++){
        const w=10+j*7;
        b.r(x-w,y+j*10,2*w,base-y-j*10,ink);
        b.r(x-w,y+j*10,w,9,face);
        b.r(x-w,y+j*10,w,1,edge);
      }
      b.poly(rim,x-11,y,x,y-18,x+11,y);
      break;
    case 'spire': case 'vein':
      for(let j=-2;j<=2;j++){
        const u=x+j*31,v=y-47+Math.abs(j)*31+rnd(-13,15),tip=kind==='vein'?u+j*17:u;
        b.poly(ink,u-14,base,tip-14,v+34,tip,v,tip+14,v+34,u+17,base);
        b.poly(face,u-14,base,tip-14,v+34,tip,v,u,base);
        b.line(tip-14,v+34,tip,v,edge,2);
        if(kind==='spire')for(const h of [32,38,53])b.r(u-16,v+h,33,3,edge);
        else b.poly(edge,tip-14,v+34,tip,v,tip-3,v+49);
      }
      break;
  }
}

// Bake the distant ridge and the middle-distance silhouettes once per visit.
let vista;
const parallax=.65,headroom=288,depth=192;
const upperGalleries=new Set([128,131,134,135,'black']);
function panorama(id,w,h,width) {
  const [top,haze,ink,rim,route]=routes[id],face=mix(ink,haze,.52);
  const seed=Object.keys(routes).indexOf(String(id))+126,rnd=random(seed);
  const base=headroom+Math.floor(h/2)+144;
  const image=surface(w+Math.ceil(Math.max(0,width-w)*parallax),h+headroom+depth);
  for(let y=0;y<image.h;y+=3){
    const distance=Math.abs(y-(base-67));
    image.r(0,y,image.w,3,mix(top,haze,Math.max(0,1-distance/(base-headroom-67))));
  }
  stars(image,base,seed, mix(haze,rim,.55));
  peaks(image,base-23,mix(face,haze,.54),face,haze,seed);
  const kinds=route.split(' '),spacing=image.w/kinds.length;
  kinds.forEach((kind,i)=>{
    const x=Math.round((i+.5)*spacing),y=base-[101,132,110,147,114,124][i];
    image.glow(x,y,115,rim,.16);
    landmark(image,kind,x,y,base,ink,face,rim,rnd);
    if(upperGalleries.has(id)&&i%2===1){
      const topBase=y-65;
      image.glow(x+29,topBase-79,68,rim,.13);
      landmark(image,kind,x+29,topBase-74,topBase,mix(top,ink,.47),mix(top,face,.5),face,rnd);
    }
  });
  peaks(image,base+43,face,ink,mix(ink,rim,.31),seed+57);
  image.r(0,base+43,image.w,image.h,ink);
  image.cacheRows();
  return {id,w,h,width,image,ink,face,rim};
}

export function drawDungeonScenery(b,id,cam,floor,t,width) {
  if(vista?.id!==id || vista.w!==b.w || vista.h!==b.h || vista.width!==width)
    vista=panorama(id,b.w,b.h,width);
  const {image,ink,face,rim}=vista;
  const rise=Math.round(floor)-Math.floor(b.h/2)-64;
  b.blit(image,-Math.round(cam*parallax),limit(Math.round(rise*parallax)-headroom,b.h-image.h,0));

  // The bank is set back beneath the traversable platforms.
  const shift=Math.round(cam*.87),level=Math.round(floor)+28;
  for(let i=Math.floor(shift/39)-1;i<=(shift+b.w)/39+1;i++){
    const x=i*39-shift,y=level+Math.round(Math.sin(i*2.7)*16);
    if(y<b.h){
      b.poly(ink,x-31,b.h,x-22,y+9,x+5,y,x+32,y+22,x+37,b.h);
      b.line(x-22,y+9,x+5,y,face);
    }
    const v=y-89+Math.round(Math.sin(i*3.3+t*.6)*11);
    b.p(x+9*Math.sin(i+t*.42),v,rim);
  }
}
