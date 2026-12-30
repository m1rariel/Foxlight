import { drawVista, horizon, stars } from './expedition-art.js';
import { walkingRate } from './vitals.js';
import { jumpVelocity } from './mimic-loot.js';
import { runSpeed } from './mob-tactics.js';

const left=-208,right=120;
const ice=x=>x>=left && x<right;

export function tickFortress(s,input,dt,h,runRate=1) {
  const dir=Number(!!input.right)-Number(!!input.left);
  const speed=dir*runSpeed*walkingRate(h,s.grounded)*(s.grounded && !input.jump && !ice(s.x)?runRate:1);
  const delta=dt*(!s.grounded?602:!dir && ice(s.x)?160:960);
  s.slide=(s.slide??0)+Math.max(-delta,Math.min(delta,speed-(s.slide??0)));
  const x=s.x+s.slide*dt;
  s.x=Math.max(-218,Math.min(218,x));
  if(x!==s.x)s.slide=0;
  if(input.jump && s.grounded)s.vy=jumpVelocity(h,-260);
  s.vy+=780*dt;
  s.y=Math.min(0,s.y+s.vy*dt);
  s.grounded=s.y===0;
  if(s.grounded)s.vy=0;
  if(s.x>=right && s.grounded)s.roomSeen=true;
}

export function fortressPrompt(s) {
  if(s.x>=right)return 'Внутренний двор · выход слева';
  return s.roomSeen?'Тормози перед порталом · влево':'Ледяная галерея · двор справа';
}

function courtyard(b) {
  const c=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  horizon(b,floor-36,'0e1630','385d7e');
  stars(b,floor-80,132,'7da5be');
  b.glow(c+164,floor-112,102,'7dc8ef',.45);
  b.oval(c+161,floor-114,22,22,'c9edf2');
  for(let i=-5;i<=5;i++){
    const x=c+i*56,y=floor-62-(i*i*17%54);
    b.poly('294063',x-60,floor,x,y,x+48,floor);
    b.poly('57799a',x-18,y+26,x,y,x+15,y+24,x+2,y+14,x-4,y+21,x-8,y+16);
    b.poly('203553',x,y+2,x+42,floor,x+15,floor);
  }
  for(const [u,h] of [[-169,165],[-67,182],[26,143],[79,162],[217,116]]) {
    const x=c+u,v=floor-h;
    b.r(x-12,v,24,h,'1a2c4a');
    b.r(x-10,v,6,h,'35506b');
    b.poly('233554',x-17,v,x,v-38,x+17,v);
    b.line(x-16,v,x,v-38,'92b8ce',2);
    b.r(x-15,v,30,3,'6593b2');
    for(let j=0;j<3;j++)b.r(x-7+j*6,v+9,2,7,'e5bd89');
    b.glow(x,v+10,20,'ffc886',.18);
  }
  // Recessed arches, hanging ice and a sheltered courtyard.
  for(let i=0;i<5;i++){
    const x=c+left+i*80;
    b.r(x-8,floor-116,16,116,'1b2944');
    b.r(x-5,floor-108,3,106,'405976');
    for(let j=1;j<6;j++)b.r(x-8,floor-j*18,16,2,'132138');
    b.r(x-12,floor-12,24,12,'364861');
    b.r(x-12,floor-12,24,2,'84adc2');
    b.poly('263857',x-9,floor-89,x+32,floor-132,x+32,floor-110,x+8,floor-76);
    b.poly('263857',x+39,floor-117,x+76,floor-88,x+71,floor-74,x+39,floor-103);
    b.r(x-10,floor-139,80,20,'293e61');
    b.r(x-10,floor-140,80,4,'a9d7e1');
    for(let k=0;k<5;k++){
      const u=x+8+k*11,y=floor-119;
      b.poly('77a9c5',u,y,u+6,y,u+2,y+8+((k*13+i*7)%18));
      b.line(u+1,y,u+2,y+6,'d8f7ff');
    }
  }
  for(let i=0;i<6;i++){
    const x=c+right+i*20;
    b.r(x,floor-41,19,41,'2c4057');
    b.r(x,floor-51,12,12,'2c4057');
    b.r(x,floor-52,12,3,'cdeaf3');
  }
  b.r(0,floor,b.w,b.h-floor,'19283d');
  for(let x=c-224;x<c+224;x+=16){
    b.r(x,floor,15,17,'475975');
    b.r(x,floor,15,2,'adbac7');
  }
  b.r(c+left,floor,right-left,20,'3f83a2');
  b.r(c+left,floor,right-left,6,'85cce4');
  b.r(c+left,floor,right-left,2,'e6fcff');
  for(let i=0;i<10;i++){
    const x=c+left+5+i*32;
    b.line(x,floor+12,x+10,floor+3,'b2e4ed',2);
    b.line(x+9,floor+15,x+17,floor+8,'74b4d1');
  }
}

export function drawFortress(b,t) {
  drawVista(b,132,courtyard);
  const c=Math.floor(b.w/2),floor=Math.floor(b.h/2)+64;
  for(let i=0;i<38;i++){
    const x=c+right+((i*37+Math.round(t*5))%116);
    b.p(x,floor-156+((i*29+Math.round(t*17))%144),'b3dfe9');
  }
}
