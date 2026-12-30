import { limit, lerp } from './art.js';
import { mirrorLedge } from './boss-mirror.js';

const {abs,sin,cos,round}=Math;
const skySteps=[[-174,-40,26],[-116,-74,26],[-58,-40,26],[0,-74,26],
  [58,-40,26],[116,-74,26],[174,-40,26]];
const prisms=[[-96,-38,22],[96,-38,22]];
const lightBridge=[0,-64,74];
const onStep=([x,y,w],s)=>s.grounded && s.y===y && abs(s.x-x)<=w;
const broken=(f,i)=>f.crack===i+1 && f.collapse>0 && f.collapse<=2;

export function validMythField(id,f) {
  const within=(n,a,b)=>Number.isFinite(n) && n>=a && n<=b;
  switch(id) {
    case 'depths':return [0,1,2].includes(f.armor??0);
    case 'sky':return Number.isInteger(f.crack??0) && within(f.crack??0,0,7) &&
      within(f.collapse??0,0,3) && !!f.crack===!!f.collapse;
    case 'desert':return [0,1].includes(f.burrow??0) &&
      (!f.burrow && f.pit==null || within(f.pit,-180,180));
    case 'crystal':return [-1,0,1].includes(f.prism??0) && within(f.refract??0,0,4)
      && !!f.prism===!!f.refract;
    default:return true;
  }
}

function titanSteps(f) {
  return [[f.x-39,-86,20],[Math.min(198,f.x+32),-116,20]];
}

export function fieldFloor(m,x,fromY) {
  const f=m?.field;
  if(!f || m.intro)return Infinity;
  let steps;
  switch(m.arena) {
    case 'depths':steps=titanSteps(f);break;
    case 'sky':steps=skySteps;break;
    case 'crystal':steps=f.refract>0?[...prisms,lightBridge]:prisms;break;
    default:return Infinity;
  }
  let floor=Infinity;
  for(const [i,[u,y,r]] of steps.entries()){
    if(m.arena==='sky' && broken(f,i))continue;
    if(abs(x-u)<=r && fromY<=y)floor=Math.min(floor,y);
  }
  return floor;
}

function titan(m,s) {
  const f=m.field;
  const riding=titanSteps(f).findIndex(p=>onStep(p,s));
  const before=f.x;
  f.armor??=0;
  // A second, faster weight shift appears as the lava rises.
  f.x=130+28*sin(f.age*.96)+(m.phase===2?8*(m.change??1)*sin(f.age*2.88):0);
  if(riding!==-1)s.x=limit(s.x+f.x-before,-218,218);
}

function flight(m,s,dt) {
  const f=m.field;
  const night=m.phase===2?(m.change??1):0;
  // Lift gradually during the approach from the altar, then alternate
  // high crossings with low passes within reach of a standing attacker.
  const turn=.52*(f.age-sin(Math.min(Math.PI/2,f.age)));
  f.x=130*cos(turn)+night*24*sin(2*turn);
  f.y=-(47+15*night)*sin(turn*1.5)**2;
  // A landing starts a one-second warning. Leaving cannot cancel the fall.
  f.collapse=Math.max(0,(f.collapse??0)-dt);
  if(!f.collapse) {
    f.crack=skySteps.findIndex(p=>onStep(p,s))+1;
    if(f.crack)f.collapse=3;
  }
  if(f.crack && broken(f,f.crack-1) && onStep(skySteps[f.crack-1],s))s.grounded=false;
}

const sandTime=f=>f.age%7;
function sand(m,s,h,dt) {
  const f=m.field,t=sandTime(f);
  const buried=t>=4 && t<5.6;
  if(buried) {
    // The destination is fixed before the sand starts to pull at the feet.
    if(!f.burrow)f.pit=limit(s.x,-180,180);
    f.burrow=1;
    f.x=lerp(f.x,f.pit,limit(dt/(Math.max(0,5.08-t)+dt)));
    if(s.grounded && !h.dash && abs(s.x-f.pit)<66)
      s.x+=limit(f.pit-s.x,-1,1)*dt*(m.phase===2?51:29);
  } else if(f.burrow) {
    f.burrow=0;
    f.x=f.pit;
    return abs(s.x-f.pit)<=34 && s.y>-30;
  } else {
    f.burrow=0;
    // Cut across the hero's path. Once past the target, turn on the
    // flank, so even a stationary archer has to change facing.
    const stride=(m.phase===2?65:52)*dt;
    const flank=limit(s.x,-106,106)-74*cos(t*Math.PI/2);
    f.x=limit(f.x+limit(flank-f.x,-stride,stride),-180,180);
  }
  return false;
}

// The same two facets carry the low beam and split off the return beam.
// Standing on either crown turns the dangerous span into a solid light bridge.
const pulse=f=>f.age%6;
function serpent(m,s,dt) {
  const f=m.field;
  f.x=130*cos(f.age*.55);
  const onLedge=m.phase===2 && f.x>=mirrorLedge.left && f.x<=mirrorLedge.right;
  const rise=sin(f.age*.55)**2;
  f.y=Math.min(0,-(26+(m.phase===2?7*(m.change??1):0))*rise-(onLedge?mirrorLedge.y:0));
  const wasLit=f.refract>0;
  f.refract=Math.max(0,(f.refract??0)-dt);
  const index=prisms.findIndex(p=>onStep(p,s));
  if(index!==-1 && !f.refract){
    f.prism=index?1:-1;
    f.refract=4;
  }
  if(!f.refract){
    f.prism=0;
    if(wasLit && onStep(lightBridge,s))s.grounded=false;
  }
  const t=pulse(f);
  return !f.refract && t>=5 && t-dt<5 && abs(s.x)<=96 && s.y>=-20 && s.y-32<=-20;
}

export function stepField(m,s,h,dt) {
  switch(m.arena) {
    case 'depths':titan(m,s);break;
    case 'sky':flight(m,s,dt);break;
    case 'desert':return sand(m,s,h,dt);
    case 'crystal':return serpent(m,s,dt);
  }
  return false;
}

export function fieldHit(m,s,h,damage,kind) {
  const f=m.field;
  if(!f || damage<=0)return damage;
  switch(m.arena) {
    case 'depths': {
      const armor=f.armor??0;
      if(armor===2)return damage;
      if(kind!=='periodic' && onStep(titanSteps(f)[armor],s)){
        f.armor=armor+1;
        return damage;
      }
      // The first wounds seal the furnace. No amount of chip damage can
      // substitute for breaking both plates, including during a rematch.
      return Math.max(0,Math.min(damage,m.hp-Math.ceil(m.maxHp*.9)));
    }
    case 'sky':return kind!=='periodic' && f.y<=-28 && s.y>-28?0:damage;
    case 'desert':return f.burrow?0:damage;
    case 'crystal':return f.refract>0?round(damage*1.5):damage;
    default:return damage;
  }
}

export function fieldHint(m,s) {
  const f=m.field;
  switch(m.arena) {
    case 'depths':return !f.armor?'На левый кулак · разбей броню':f.armor===1?
      'На правое плечо · разбей броню':'Броня разбита · бей в печь';
    case 'sky':return f.collapse>2?'Уступ трещит · перепрыгни':
      f.y<=-28 && s.y>-28?'Догони стража по уступам':'Бей стража в полёте';
    case 'desert':return f.burrow?'Подкоп · прыгни над песком':'Держись рядом с царём';
    case 'crystal':return f.refract>0?'Луч вернулся · урон выше':'Прыгни на кристалл · верни луч';
  }
  return '';
}

export function drawForeground(b,m,cx,floor) {
  if(!m?.field || m.intro || m.arena!=='depths')return;
  const f=m.field;
  for(const [i,[u,v,r]] of titanSteps(f).entries()) {
    const a=cx+u,j=floor+v,d=i?1:-1,tip=a+d*r;
    const exposed=(f.armor??0)===i,shattered=i<f.armor;
    b.poly('38263b',a-r,j,a+r,j,a+r-3,j+11,a-5,j+16,a-r+1,j+8);
    b.r(a-r,j,r*2+1,3,shattered?'987573':'ffe084');
    if(shattered) {
      b.line(a,j+10,tip,j+2,'f65b33',2);
      continue;
    }
    const hot=exposed?'ff7f2d':'966161';
    b.poly(hot,tip,j+2,tip+d*13,j+8,tip+d*9,j+21,tip,j+24,tip-d*5,j+11);
    b.line(tip,j+4,tip+d*9,j+9,'ffdc8a',2);
    b.line(tip+d*9,j+9,tip+d*6,j+17,'84383d',3);
    if(exposed) {
      const p=tip+d*12,q=j-8+3*sin(f.age*5);
      b.line(p-5,q-5,p,q,'ffcf62',3);
      b.line(p,q,p+5,q-5,'ffcf62',3);
      for(let k=0;k<6;k++){
        const t=(f.age*1.7+k/6)%1;
        b.r(p+d*8*sin(k*7+t),j-28*t,2,2,k%2?'fff3a7':'ff7234');
      }
    }
  }
}

function drawClouds(b,f,cx,floor,night) {
  for(const [i,[u,v,r]] of skySteps.entries()) {
    const x=cx+u,y=floor+v;
    const breaking=f.crack===i+1 && f.collapse>2;
    if(broken(f,i)) {
      const t=2-f.collapse;
      for(let k=-3;k<=3;k++){
        const a=x+k*7*(1+t*.35),j=y+Math.min(110,(k*k+95)*t*t);
        if(t<1)b.poly('ab87af',a-4,j,a+4,j+1,a-1,j+9);
        if(t>1.5)b.line(x+k*7,y+6,x+k*7+3,y+4,'fff1c1',2);
      }
      continue;
    }
    b.poly(night?'635888':'66849e',x-r,y,x+r,y,x+r-4,y+6,x+9,y+8,x,y+15,x-12,y+7,x-r+4,y+6);
    b.r(x-r,y,r*2+1,3,breaking?'ff8a4c':'fff2c2');
    for(let k=-2;k<=2;k++)
      b.oval(x+k*9,y+5+sin(f.age*2+i+k),6,2,night?'baa7d9':'cbe6e8');
    if(breaking) {
      const size=(3-f.collapse)*r;
      for(const d of [-1,1]){
        b.line(x+d*size,y,x+d*size*.4,y+5,'752f55',2);
        b.line(x+d*size*.4,y+5,x,y+10,'752f55',2);
      }
    }
  }
}

function drawSand(b,f,cx,y) {
  const x=cx+f.x,t=sandTime(f);
  if(f.burrow) {
    const target=cx+f.pit;
    b.oval(target,y,34,5,'944931');
    b.oval(target,y,26,3,'57313b');
    for(const d of [-1,1]) {
      b.line(target+d*34,y,target+d*34,y-8,'ff7443',2);
      for(let i=0;i<8;i++){
        const k=(i*.125+f.age*1.8)%1;
        const u=target+d*(1-k)*64;
        b.line(u,y-1-3*sin(k*Math.PI),u-d*6,y-2,'ffdc8f');
      }
    }
    for(let k=-3;k<=3;k++){
      const a=x+8*k;
      b.oval(a,y-1,10,11-abs(k)*2+2*sin(11*t+k),'dc8f43');
      b.oval(a,y-5,8,7-abs(k)*2+sin(11*t+k),'ffdf8a');
    }
  }
  if(!f.burrow && (t<5.6 || t>6.25))return;
  for(let i=0;i<24;i++){
    const a=f.burrow?(f.age*2+i*.17)%1:(t-5.6)/.65;
    const dx=(i%2?1:-1)*(12+i%7*4);
    b.r(x+dx*(.4+a),y-2-(f.burrow?16:38+i%6*5)*sin(a*Math.PI),2+i%3,2,i%3?'fcca65':'fff5c3');
  }
}

function drawPrisms(b,m,cx,floor) {
  const f=m.field,t=pulse(f),charged=f.refract>0;
  const dir=charged?f.prism:m.phase===2?-1:1;
  const x=cx+f.x,y=floor+f.y-22+
    (m.phase===2 && f.x>=mirrorLedge.left && f.x<=mirrorLedge.right?mirrorLedge.y:0);
  const u=cx-96*dir,v=cx+96*dir,j=floor-20;
  if(charged || t>=4 && t<5.18) {
    const color=charged?'6bfadf':t>=5?'ff517c':'ef8cb3';
    const width=charged?3:t>=5?5:1;
    b.line(x,y,u,j,color,width);
    b.line(u,j,v,j,color,width);
    if(charged)b.line(v,j,x,y,'fff9b8',2);
    for(let i=0;i<8;i++) {
      const at=(t*1.4+i/8)%1;
      b.r(lerp(u,v,at),j-1,3,2,'fffde9');
    }
  }
  for(const [a,w,r] of prisms){
    const p=cx+a,q=floor+w;
    b.poly('4a438f',p-r,q,p+r,q,p+14,q+18,p+6,floor,p-12,floor,p-r,q+7);
    b.poly('70c9e6',p-r,q,p-3,q,p+6,floor,p-14,q+20);
    b.poly('b393f4',p-3,q,p+r,q,p+6,floor);
    b.line(p-r,q,p+r,q,'ddffff',2);
    b.line(p-3,q,p+6,floor,'e9feff');
    b.star(p,j,4+sin(4*f.age+a),'fff6d8');
  }
  if(charged){
    const [,height,r]=lightBridge,q=floor+height;
    b.r(cx-r,q,r*2+1,3,f.refract<.6?'ffb9cf':'acfff2');
    for(let i=-6;i<=6;i++){
      const p=cx+i*11;
      b.poly('59bbb8',p-5,q+4,p+5,q+4,p,q+9+sin(f.age*5+i)*2);
    }
  }
}

export function drawField(b,m,cx,floor) {
  if(!m?.field || m.intro)return;
  switch(m.arena) {
    case 'sky':drawClouds(b,m.field,cx,floor,m.phase===2);break;
    case 'desert':drawSand(b,m.field,cx,floor);break;
    case 'crystal':drawPrisms(b,m,cx,floor);break;
  }
}
