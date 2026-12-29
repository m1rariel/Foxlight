import { RAMP, cycle, hash, noise } from 'pixelfx';
import { surface } from './art.js';

const {metal,wood,gold}=RAMP;
const ink='100f1d';
const posts=[-218,-78,62];
const lamps=[[-106,-76], [34,-67], [133,-55]];
let scenery;

// Broken slate faces with a lit edge and a darker cleavage plane.
function rock(b,x,y,w,h,face,edge,shadow) {
  const k=Math.floor(w/3), v=Math.floor(h/3);
  b.poly(face,x,y,x+k,y-h,x+w-k,y-h-v,x+w,y-v,x+w,y);
  b.poly(shadow,x+k,y,x+w-k,y-h-v,x+w,y-v,x+w,y);
  b.line(x+k,y-h,x+w-k,y-h-v,edge);
  b.line(x,y-1,x+k,y-h,edge);
}

function timber(b,x,y,w,h) {
  b.r(x-1,y-1,w+2,h+2,ink);
  b.r(x,y,w,h,'57302b');
  b.r(x,y,w-2,h-2,'88452f');
  b.r(x,y,w-3,1,'de9350');
  b.r(x,y+1,1,h-3,'bf7140');
  const vertical=h>w;
  for(let i=3;i<Math.max(w,h)-6;i+=9) {
    const seed=hash(x,y,i), d=2+seed%(Math.min(w,h)-5);
    const len=3+seed%4;
    b.r(x+(vertical?d:i),y+(vertical?i:d),vertical?1:len,vertical?len:1,
      seed%3?'63352a':'b86332');
  }
}

function brace(b,x,y,side) {
  for (const [size,color] of [[10,ink],[8,'673424'],[5,'a85833']])
    b.line(x,y+32,x+side*32,y,color,size);
  b.line(x,y+28,x+side*28,y,'d88441');
}

function strap(b,x,y) {
  b.r(x-7,y,14,6,metal[1]);
  b.r(x-6,y+1,12,3,metal[3]);
  b.r(x-5,y+1,8,1,metal[5]);
  for(const d of [-4,4]) b.p(x+d,y+2,gold[5]);
}

function gallery(b,c,f) {
  // A collapsed upper walkway on the opposite wall of the shaft.
  for (let i=-4;i<=4;i++) {
    const x=c+i*46;
    if(i===0) continue;
    b.r(x-22,f-83,45,5,'132030');
    b.r(x-20,f-100,4,100,'142233');
    b.line(x-20,f-54,x+3,f-80,'142233',4);
    b.line(x-19,f-96,x+23,f-96,'172736',2);
  }
  b.line(c-30,f-81,c-18,f-65,'142233',4);
  for(const p of posts) {
    const x=c+p;
    brace(b,x,f-109,1);
    brace(b,x,f-109,-1);
    timber(b,x-5,f-113,11,114);
    for(const y of [-95,-27,-12]) strap(b,x,f+y);
  }
  timber(b,c-247,f-119,345,12);
  for(const p of posts) {
    const x=c+p;
    for(const d of [-3,3]) b.r(x+d-1,f-115,2,2,metal[5]);
    if(p===62) continue;
    for(let i=0;i<=140;i++) {
      const sag=Math.round(18*Math.sin(Math.PI*i/140));
      b.r(x+i,f-105+sag,1,3,ink);
      b.p(x+i,f-105+sag,metal[3]);
    }
  }
}

function adit(b,x,f) {
  b.poly('080c19',x-44,f,x-44,f-65,x-28,f-86,x+28,f-86,x+44,f-65,x+44,f);
  b.poly('24253a',x-44,f,x-8,f-24,x+8,f-24,x+44,f);
  for(const r of [14,24,34]) {
    const y=f-22-r;
    b.r(x-r,y,2,r*2-12,'242131');
    b.r(x+r,y,2,r*2-12,'242131');
    b.r(x-r,y,r*2+2,3,'342637');
  }
  for(const d of [-1,1]) {
    b.line(x+d*24,f,x+d*3,f-24,metal[3],2);
    brace(b,x+d*46,f-81,-d);
    timber(b,x+d*46-6,f-86,13,88);
    strap(b,x+d*46,f-13);
    strap(b,x+d*46,f-56);
  }
  timber(b,x-58,f-91,116,12);
  for(let i=-1;i<=1;i++) b.r(x+i*7-1,f-87,3,3,metal[5]);
}

function background(b) {
  const c=Math.floor(b.w/2), f=Math.floor(b.h/2)+64;
  b.r(0,0,b.w,b.h,ink);
  b.oval(c,f-56,260,118,'192338');
  b.glow(c-16,f-82,116,'459eac',.38);
  for(let i=-12;i<=12;i++) {
    const x=c+i*32, k=hash(i,7);
    rock(b,x,f,42,23+k%39,'202738','354059','171d30');
    const top=f-146+k%27;
    b.r(x,0,33,top,'131523');
    b.poly('131523',x,top-12,x+12,top+20+k%24,x+34,top-12);
    b.poly('232538',x+12,top+20+k%24,x+34,top-12,x+26,top-12);
    if(Math.abs(i)>=7) rock(b,x,f,53,90+k%72,'222234','393749','161626');
  }
  for(let i=-9;i<=9;i++) {
    const x=c+i*43, k=hash(i,126);
    rock(b,x,f-140+k%18,53,22+k%22,'1c1c2d','28273a','151525');
    rock(b,x,f+58+k%20,57,33+k%15,'191827','292538','131320');
  }
  gallery(b,c,f);
  adit(b,c+168,f);
  b.r(0,f,b.w,15,'43333b');
  b.r(0,f,b.w,2,'926149');
  for(let i=-34;i<=34;i++) {
    const x=c+i*12, k=hash(i,93);
    rock(b,x,f+21+k%6,17,7+k%7,'2f2b3c','514251','211e30');
    if(Math.abs(i)>18 || i===-12 || i===7)
      rock(b,x,f+1,19,6+k%14,'3a3444','695661','242336');
    b.r(x,f+3+k%6,4,1,'70504a');
  }
  for(let x=c-120;x<=c+168;x+=12) {
    b.r(x-4,f+1,8,12,wood[1]);
    b.r(x-3,f+2,6,10,wood[4]);
    b.r(x-3,f+3,1,8,wood[6]);
    b.r(x-1,f+11,2,1,metal[4]);
  }
  for(const y of [f+1,f+8]) {
    b.r(c-120,y,289,3,metal[1]);
    b.r(c-120,y,289,1,metal[5]);
  }
}

function lantern(b,x,y,t,anchor) {
  b.r(x-1,anchor,2,y-anchor-5,ink);
  for(let v=anchor;v<y-6;v+=4) b.p(x,v,metal[4]);
  b.r(x-5,y-6,11,13,ink);
  b.r(x-3,y-8,7,2,wood[4]);
  b.r(x-4,y-4,9,9,'c6491d');
  b.r(x-2,y-4,5,9,'ff9725');
  const flicker=noise(t*8,x);
  b.r(x-1,y-2+Math.round(flicker*2),3,5,'fff7a5');
  b.r(x-5,y+5,11,1,gold[3]);
  b.glow(x,y,48,'ff862c',.37+.08*flicker);
  b.glow(x,y,13,'ffb22c',.55+.1*flicker);
}

function cart(b,x,f,s,t) {
  for(const side of [-1,1]) {
    const u=x+side*10;
    b.oval(u,f+3,5,5,metal[0]);
    b.oval(u,f+3,4,4,metal[4]);
    b.oval(u,f+3,3,3,metal[1]);
    // Roll with distance, including a reverse trip and pauses.
    const angle=s.cart/5;
    for(const d of [-3,3]) b.line(u,f+3,u+d*Math.cos(angle),f+3+d*Math.sin(angle),metal[6]);
    b.r(u-1,f+2,3,3,gold[3]);
  }
  b.poly(ink,x-18,f-12,x+18,f-12,x+14,f+1,x-14,f+1);
  for(const y of [-8,-4]) {
    const half=y===-8?15:13;
    b.r(x-half,f+y,2*half+1,3,wood[4]);
    b.r(x-half,f+y,2*half+1,1,wood[6]);
  }
  b.r(x-19,f-12,39,4,metal[1]);
  b.r(x-18,f-11,37,1,metal[6]);
  for(const d of [-11,0,11]) {
    b.r(x+d-2,f-9,5,9,metal[2]);
    b.r(x+d-1,f-9,2,8,metal[4]);
    b.p(x+d,f-3,metal[6]);
    b.r(x+d-1,f-10,3,2,gold[4]);
  }
  if(!s.speed) return;
  const dir=Math.sign(s.speed), contact=x-dir*10;
  cycle(t,.48,10,126,.21,(age,life,r)=>{
    const p=age/life;
    const u=contact-dir*p*(10+18*r.next()), y=f+7-4*p*(1-p)*(4+6*r.next());
    b.line(u,y,u+dir*2,y+1,p<.35?'fff499':p<.68?'ffac36':'eb5322');
  });
}

export function drawMine(b,s,t) {
  if(!scenery || scenery.w!==b.w || scenery.h!==b.h) scenery=surface(b.w,b.h,background);
  b.data.set(scenery.data);
  const c=Math.floor(b.w/2), f=Math.floor(b.h/2)+64;
  for(const [x,y] of lamps) lantern(b,c+x,f+y,t,f+(x===133?-79:-107));
  if(!s.riding) cart(b,c+Math.round(s.cart),f,s,t);
}

export function drawMineFront(b,s,t) {
  if(s.riding) cart(b,Math.floor(b.w/2)+Math.round(s.cart),Math.floor(b.h/2)+64,s,t);
}
