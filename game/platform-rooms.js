import { drawInterior } from './expedition-art.js';
import { mix } from './art.js';
import { heroNumber } from './combat-numbers.js';
import { airCapacity, tickBreath } from './breath.js';
import { jumpVelocity } from './mimic-loot.js';
import { contactFluid } from './water.js';

const rect=(x,y,w,h,cloud=false)=>({x,y,w,h,cloud});
const layouts={
  130:{blocks:[rect(-224,0,112,112),rect(-112,64,256,48),rect(128,-24,96,136),rect(-56,-64,112,88)],
    object:{x:184,y:-24,text:'E · Осмотреть святилище'},hint:'W / Space · всплыть   S · нырнуть'},
  134:{blocks:[rect(-224,0,448,112),rect(-128,-28,48,8),rect(-72,-52,56,8),
    rect(-32,-88,56,8),rect(32,-40,32,8),rect(72,-88,152,8)],
    object:{x:176,y:-88,text:'E · Осмотреть инструмент'},hint:'Поднимись через пролом к инструменту'},
  135:{blocks:[rect(-224,0,448,112),rect(-224,-92,96,8),rect(120,-92,104,8),
    rect(-104,-28,48,6,true),rect(-24,-56,48,6,true),rect(56,-84,48,6,true)],
    object:{x:176,y:-92,text:'E · Осмотреть небесный квартал'},hint:'Облака пускают снизу · S спускает вниз'},
  137:{blocks:[rect(-224,0,108,112),rect(120,-8,104,120),rect(-116,48,236,64),
    rect(-100,0,40,8),rect(-24,-16,40,8),rect(52,0,40,8)],
    object:{x:184,y:-8,text:'E · Осмотреть внутреннюю камеру'},hint:'Уступы над лавой · прыгай к камере'},
};
const valid=s=>layouts[s?.portal?.room];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const overlap=(s,r)=>s.x+6>r.x && s.x-6<r.x+r.w && s.y>r.y && s.y-32<r.y+r.h;
const wet=s=>s.portal?.room===130 && s.x>=-112 && s.x<144 && s.y-6>=-16 && s.y-6<64;

export function platformWater(s) {
  const cells=new Map();
  if(s?.portal?.room===130) for(let x=-112;x<144;x+=16) for(let y=-16;y<64;y+=16)
    cells.set(x+','+y,[x,y]);
  return {cells};
}
const inLava=s=>s.portal?.room===137 && s.x>=-116 && s.x<120 && s.y-6>=24;
function liquid(s) {
  const w=platformWater(s);
  if(inLava(s)) {
    const x=Math.floor(s.x/16)*16,y=Math.floor((s.y-6)/16)*16;
    w.cells.set(x+','+y,[x,y,'lava']);
  }
  return w;
}
function fluids(s,g,dt) {
  if(!g?.h)return;
  const h={...g.h,x:s.x,y:s.y,face:g.h.face||1,
    airSeconds:Number.isFinite(s.airSeconds)?s.airSeconds:g.h.airSeconds??airCapacity,
    contactType:s.contactType??null,contactDelay:s.fluidDelay??0};
  const local={h,water:liquid(s),t:g.t??0};
  tickBreath(local,dt);
  let damage=contactFluid(local,dt);
  if(h.barrier && damage) {
    const exact=damage/2+(h.barrierRemainder||0);
    h.barrierRemainder=exact-Math.floor(exact);damage=Math.floor(exact);
    g.h.barrierRemainder=h.barrierRemainder;
  }
  g.h.hp=Math.max(0,g.h.hp-damage);
  if(damage>0) {
    g.heroHitAt=g.t;
    heroNumber(g,damage,'periodic');
  }
  s.airSeconds=g.h.airSeconds=h.airSeconds;
  s.fluidDelay=h.contactDelay??0;s.contactType=h.contactType;
  if(local.lastBubbleAt!==undefined)g.lastBubbleAt=local.lastBubbleAt;
}
function horizontal(s,blocks,dx) {
  const steps=Math.max(1,Math.ceil(Math.abs(dx)));
  for(let i=0;i<steps;i++) {
    const old=s.x;s.x=clamp(s.x+dx/steps,-218,218);
    if(blocks.some(r=>!r.cloud&&overlap(s,r))) {s.x=old;s.vx=0;break;}
  }
}
function vertical(s,blocks,dy) {
  const steps=Math.max(1,Math.ceil(Math.abs(dy)));
  s.grounded=false;
  for(let i=0;i<steps;i++) {
    const old=s.y,next=old+dy/steps;
    let target=next;
    for(const r of blocks) {
      if(s.x+6<=r.x || s.x-6>=r.x+r.w)continue;
      if(dy>=0 && old<=r.y+1e-8 && next>=r.y && !(r.cloud&&s.dropTime>0))
        target=Math.min(target,r.y);
      if(dy<0 && !r.cloud && old-32>=r.y+r.h-1e-8 && next-32<=r.y+r.h)
        target=Math.max(target,r.y+r.h+32);
    }
    s.y=target;
    if(Math.abs(target-next)>1e-8 || (dy>=0 && blocks.some(r=>
      !(r.cloud&&s.dropTime>0) && s.x+6>r.x && s.x-6<r.x+r.w && Math.abs(s.y-r.y)<1e-8))) {
      s.vy=0;s.grounded=dy>=0;return;
    }
  }
}
import { practiceRate } from './professions.js';
import { walkingRate } from './vitals.js';
export function tickPlatformRoom(s,input={},dt,g) {
  const layout=valid(s);
  if(!layout || !Number.isFinite(dt) || dt<=0)return;
  if(!Number.isFinite(s.vy))s.vy=0;
  if(s.grounded===undefined)s.grounded=layout.blocks.some(r=>s.x+6>r.x&&s.x-6<r.x+r.w&&Math.abs(s.y-r.y)<1e-8);
  const jump=!!input.jump && !s.jumpHeld;
  s.jumpHeld=!!input.jump;
  let left=dt,first=true;
  while(left>1e-9) {
    const step=Math.min(left,1/120);left-=step;
    s.dropTime=Math.max(0,(s.dropTime||0)-step);
    const water=wet(s);
    if(input.down && s.grounded && layout.blocks.some(r=>r.cloud && Math.abs(r.y-s.y)<1 && s.x>=r.x-6&&s.x<=r.x+r.w+6)) {
      s.dropTime=.25;s.y+=2;s.grounded=false;
    }
    if(water) {
      s.vy=input.down?85:input.up?Math.min(s.vy,-85):Math.min(60,s.vy+150*step);
      if(input.up && s.y<=4)s.vy=Math.min(s.vy,-180);
      if(first&&jump)s.vy=s.y<=12?-270:-100;
    } else {
      if(first&&jump&&s.grounded) {s.vy=jumpVelocity(g?.h,-270);s.grounded=false;}
      s.vy=Math.min(320,s.vy+650*step);
    }
    s.vx=((input.right?1:0)-(input.left?1:0))*(water?85:130*walkingRate(g?.h,s.grounded)*(s.grounded && !inLava(s)?practiceRate(g?.professions,'athletics'):1));
    horizontal(s,layout.blocks,s.vx*step);
    vertical(s,layout.blocks,s.vy*step);
    fluids(s,g,step);
    first=false;
    if(g?.h?.hp<=0)break;
  }
  if(input.press&&input.use) {
    const o=layout.object;
    if(Math.abs(s.x-o.x)<30 && Math.abs(s.y-o.y)<20)s.roomSeen=true;
  }
}
export function platformPrompt(s) {
  const layout=valid(s);
  if(!layout)return null;
  const o=layout.object;
  if(Math.abs(s.x-o.x)<30 && Math.abs(s.y-o.y)<20)
    return s.roomSeen?'Осмотрено · путь обратно открыт':o.text;
  return layout.hint;
}
export function drawPlatformRoom(b,s,t=0) {
  const layout=valid(s);if(!layout)return;
  const room=s.portal.room,cx=Math.floor(b.w/2),base=Math.floor(b.h/2)+64;
  const colors={130:['102735','43757d','91c9bf'],134:['171b30','53556c','a3a0b8'],
    135:['20334e','758dba','d9edfa'],137:['291722','6c4143','cb7e59']}[room];
  drawInterior(b,room,cx,base);
  b.r(0,base+112,b.w,b.h-base-112,colors[0]);
  if(room===130) {
    b.r(cx-112,base-16,256,80,'255373');
    for(let i=0;i<32;i++) {
      const x=cx-110+(i*47)%240,y=base+58-(i*17+Math.floor(t*9))%70;
      b.r(x,y,1+i%3,1,'51889e');
    }
    for(let i=0;i<16;i++)b.line(cx-112+i*16,base-16+Math.sin(t*2+i)*2,cx-103+i*16,base-16+Math.sin(t*2+i)*2,'80bec8');
  }
  if(room===137) {
    b.r(cx-116,base+24,236,32,'b54b36');
    for(let i=0;i<20;i++)b.r(cx-116+i*12,base+25+Math.round(Math.sin(t*3+i)*2),8,3,'ffba62');
  }
  for(const r of layout.blocks) {
    const x=cx+r.x,y=base+r.y;
    if(r.cloud) {
      b.oval(x+r.w/2,y+3,r.w/2,5,'b8d4e8');b.oval(x+14,y,13,5,'edf6ef');
      b.oval(x+r.w-14,y+1,14,5,'d9edf0');
    } else {
      b.r(x,y,r.w,r.h,colors[0]);
      b.r(x,y,r.w,6,colors[1]);b.r(x,y,r.w,2,colors[2]);
      for(let u=3;u<r.w-3;u+=16)b.r(x+u,y+3,2,1,colors[2]);
      for(let v=8;v<r.h;v+=13)for(let u=0;u<r.w;u+=22) {
        const w=Math.min(r.w-u,21),h=Math.min(12,r.h-v);
        b.r(x+u,y+v,w,h,mix(colors[1],colors[0],.4+(u+v)%5*.08));
      }
    }
  }
  const o=layout.object,x=cx+o.x,y=base+o.y;
  if(room===130) {b.r(x-13,y-12,26,12,'6a8484');b.oval(x,y-19,8,8,'b0d8b9');b.star(x,y-20,4,'ecf3c7');}
  else if(room===134) {
    b.line(x-10,y,x,y-22,'b09b79',2);b.line(x+10,y,x,y-22,'b09b79',2);
    b.line(x-13,y-24,x+12,y-38,'b7c7d9',5);b.oval(x+13,y-39,5,6,'d5ecf1');
  } else if(room===135) {
    for(const side of [-1,1]) {b.r(x+side*22-8,y-40,16,40,'899dc4');b.poly('cfdbde',x+side*22-12,y-40,x+side*22,y-52,x+side*22+12,y-40);}
    b.line(x-20,y-14,x+20,y-14,'d6e9ed',2);
  } else {
    b.r(x-15,y-30,30,30,'3e242c');b.oval(x,y-31,15,9,'9b5d4f');b.r(x-8,y-29,16,29,'2a1923');
    for(let i=0;i<3;i++)b.p(x-5+i*5,y-37,'ffc17c');
  }
}
