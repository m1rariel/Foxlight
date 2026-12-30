import { limit, lerp } from './art.js';

const {abs, sin, cos, PI, sign, min, max}=Math;
const walk=(x,to,step)=>x+limit(to-x,-step,step);
const trees=[84,-28,-166,166];
const wall=178;
const center=x=>limit(x,-190,190);

// A hole remains where each tree stood. Its lip catches the sweeping trunk.
function sheltered(f,x) {
  return trees.some((u,i)=>(i<f.tree || i===f.tree && f.lift>=.55) && abs(x-u)<=17);
}
const rootLevel=(f,phase)=>phase===2 && f.x>=27 && f.x<=61?-34:0;
function giant({field:f,phase},s,dt) {
  if(!Number.isInteger(f.tree) || f.tree<0 || f.tree>trees.length)f.tree=0;
  f.lift??=0;
  f.dir??=sign(s.x-f.x) || -1;
  const speed=phase===2?101:78;
  if(f.tree>=trees.length) {
    f.x=walk(f.x,limit(s.x,-120,120)+70*sin(f.age*1.35),dt*speed*.8);
    return false;
  }
  if(!f.lift) {
    f.x=walk(f.x,trees[f.tree],dt*speed);
    if(f.x!==trees[f.tree])return false;
  }
  const prev=f.lift;
  f.lift+=dt;
  if(f.lift<2.2) {
    f.dir=sign(s.x-f.x) || -1;
    if(f.lift>=.55) {
      f.x=walk(f.x,center(s.x),dt*speed);
      if(abs(s.x-f.x)<72)f.lift=2.2;
    }
  }
  if(prev<3.1 && f.lift>=3.1) {
    const d=(s.x-f.x)*f.dir;
    const feet=s.y-rootLevel(f,phase);
    return d>=0 && d<=102 && feet>-26 && feet-32< -12 && !sheltered(f,s.x);
  }
  if(f.lift>4.3) {f.tree++;f.lift=0;}
  return false;
}

export function copySpots(m) {
  return [m.field?.capA??-24,m.field?.capB??62];
}

const nextCopy=(mask,f)=>mask===1 || mask===3 && !f.nextCap?0:1;
function mother(m,s,dt) {
  const {field:f,phase,mask}=m;
  if(phase===1) {
    f.x=130+28*sin(f.age*1.35);
  } else if(mask) {
    f.swap=(f.swap??1.9)+dt;
    if(f.swap>=3.2) {
      const i=nextCopy(mask,f),to=copySpots(m)[i];
      f[i?'capB':'capA']=f.x;
      f.x=to;
      f.nextCap=1-i;
      f.swap=0;
    }
  } else {
    f.x=walk(f.x,center(s.x),dt*59);
  }
  f.bloom=(f.bloom??0)+dt;
  if(f.bloom>=4.8)f.bloom=0;
  if(f.bloom<1.6 || f.spot==null) {
    f.spot=s.x;
    f.spent=0;
  }
  if(f.bloom>=2.55 && !f.spent && abs(s.x-f.spot)<=radius(f) && s.y>-14) {
    f.spent=1;
    return true;
  }
  return false;
}
const radius=f=>22+29*limit((f.bloom-2.55)/1.3);

function devourer({field:f,phase},s,dt) {
  f.skate??=0;
  f.vx??=0;
  f.dir??=sign(s.x-f.x) || -sign(f.x) || -1;
  if(f.crash>0) {
    f.crash=max(0,f.crash-dt);
    return false;
  }
  f.skate+=dt;
  if(f.skate<1.85) {
    // Even when the hero turns back, the beast has to brake on the ice.
    const to=abs(f.x)>146 && f.skate<.65?0:s.x;
    f.vx=walk(f.vx,sign(to-f.x)*(phase===2?142:115),dt*270);
    f.x=limit(f.x+f.vx*dt,-wall+16,wall-16);
    f.dir=sign(s.x-f.x) || -sign(f.x) || -1;
  } else if(f.skate<2.6) {
    f.vx=0;
    f.x=limit(f.x-19*f.dir*dt,-wall+16,wall-16);
  } else {
    f.vx=f.dir*(phase===2?315:265);
    f.x=limit(f.x+f.vx*dt,-wall,wall);
    const hit=!f.spent && abs(s.x-f.x)<28 && s.y>-31;
    if(hit)f.spent=1;
    if(abs(f.x)===wall) {
      f.crash=1.15;
      f.vx=f.skate=f.spent=0;
    }
    return hit;
  }
  return false;
}

function heart({plant,field:f,phase},s,dt) {
  if(plant) {
    f.arc=((f.arc??0)+dt*(phase===2?1.5:1.1))%(2*PI);
    f.x=26+104*cos(f.arc);
    f.y=-34*min(1,f.age*2)*cos(f.arc)**2;
    return false;
  }
  // With the suspension cut the Heart has to plant each new vine before
  // hauling itself across the room. A hit during rooting severs that vine.
  f.cut=min(3,(f.cut??0)+dt);
  if(f.cut<=2) {
    f.y=min(0,f.y+dt*156);
    return false;
  }
  f.coil=(f.coil??0)+dt;
  if(f.coil<1.2 || f.anchor==null || f.start==null) {
    f.anchor=center(s.x);
    f.start=f.x;
  } else if(f.coil>=2.1) {
    const p=limit((f.coil-2.1)/(phase===2?.55:.75));
    f.x=lerp(f.start,f.anchor,p*p*(3-2*p));
    f.y=-28*sin(PI*p);
    if(p===1) {
      f.coil=f.y=0;
      return abs(s.x-f.x)<=38 && s.y>-20;
    }
  }
  return false;
}

const steps={valley:giant,mushroom:mother,frost:devourer,jungle:heart};
export function stepField(m,s,h,dt) {
  return steps[m.arena](m,s,dt);
}

export function fieldHit(m,s,h,damage,kind) {
  if(kind==='periodic' || !m.field)return damage;
  const f=m.field;
  if(m.arena==='jungle' && f.coil>=1.2 && f.coil<2.1) {
    f.coil=0;
    return Math.round(damage*1.5);
  }
  const exposed=m.arena==='valley' && f.lift>=3.1 ||
    m.arena==='frost' && f.crash>0 ||
    m.arena==='jungle' && f.cut>0 && f.cut<=2 && !f.y;
  return exposed?Math.round(damage*1.5):damage;
}
export function fieldHint(m,s) {
  const f=m.field;
  switch(m.arena) {
    case 'valley':
      if(f.lift>=3.1)return 'Ствол застрял · ударь исполина';
      if(f.lift>=2.2)return sheltered(f,s.x)?'В яме ты укрыт от ствола':'Прыгай через ствол или встань в яму';
      break;
    case 'mushroom':
      if(f.bloom>=1.6 && !f.spent)return 'Уйди с грибницы или подпрыгни';
      if(m.mask)return 'Разбей двойников до обмена';
      break;
    case 'frost':
      if(f.crash>0)return 'Стена разбита · атакуй';
      if(f.skate>=1.85)return 'Перепрыгни рывок у стены';
      break;
    case 'jungle':
      if(m.plant)return 'Сруби цветок · сердце упадёт';
      if(f.cut<=2)return 'Сердце упало · атакуй';
      if(f.coil>=2.1)return 'Прыгай в момент приземления';
      if(f.coil>=1.2)return 'Ударь сердце, чтобы оборвать лозу';
  }
  return '';
}

function tree(b,x,y,dx,dy,phase) {
  const u=x+dx,v=y+dy;
  for(const [color,width] of [['33263a',11],['824234',8],['d48349',3]]) {
    b.line(x,y,u,v,color,width);
    for(const d of [-1,1]) {
      b.line(x+dx*.6,y+dy*.6,u+d*dy*.18,v-d*dx*.18,color,width*.6);
      b.line(x,y,x-d*dy*.14-dx*.09,y+d*dx*.14-dy*.09,color,width*.55);
    }
  }
  for(const d of [-1,1,0]) {
    const a=u+d*dy*.16,z=v-d*dx*.16;
    b.oval(a,z,15,12,'25343a');
    b.oval(a,z-2,14,9,phase===2?'a04431':'346542');
    b.oval(a-2,z-6,10,5,phase===2?'eb9033':'8cbf47');
    b.r(a-5,z-10,6,2,'fbe28f');
  }
}
function forest(b,{field:f,phase},cx,y) {
  for(const [i,t] of trees.entries()) {
    const x=cx+t;
    if(i<f.tree || i===f.tree && f.lift>=.55) {
      b.oval(x,y+3,19,6,'834332');
      b.oval(x,y,17,5,'2c2134');
      for(const d of [-1,1]) {
        b.line(x+d*10,y+3,x+d*17,y-4,'be8043',3);
        b.line(x+d*17,y-4,x+d*24,y+3,'573036',3);
        b.line(x+d*24,y+3,x+d*27,y+9,'33263a',2);
        b.r(x+d*16,y-5,4,2,'ffcf74');
      }
    } else {
      const t=i===f.tree?limit(f.lift/.55):0;
      tree(b,x,y-t*19,sin(2*f.age+i)*2+sin(t*19)*6*t,-80,phase);
    }
  }
  if(f.lift<.55 || f.tree==null || f.rush)return;
  const x=cx+f.x,d=f.dir,hit=limit((f.lift-2.7)/.4);
  const a=hit*hit*1.72-.13;
  const z=y+rootLevel(f,phase);
  tree(b,x+14*d,z-43+hit*24,d*76*sin(a),-76*cos(a),phase);
  if(f.lift>=2.2 && f.lift<3.1) {
    for(let i=0;i<102;i+=6) {
      const p=f.x+i*d;
      if(!sheltered(f,p))b.r(cx+p-2,z-2,5,2,'ff9446');
    }
  }
  if(hit===1) {
    for(let i=0;i<13;i++) {
      const t=limit((f.lift-3.1)*(1.2+i%4*.38));
      if(t<1)b.r(x+(86+sin(i*8)*38*t)*d,y-4-sin(t*PI)*(12+i*2),4,3,i%2?'f6ba62':'834332');
    }
  }
}

function spores(b,{field:f,mask},cx,y) {
  if(f.bloom>=1.6 && f.spot!=null) {
    const x=cx+f.spot,r=radius(f),active=f.bloom>=2.55 && !f.spent;
    b.oval(x,y+2,r,4,active?'a52a75':'55314f');
    for(let i=-5;i<=5;i++) {
      const u=x+i*r/5,h=3+limit((f.bloom-1.6)*2)*(5+cos(i*9+f.age*4)*3);
      b.line(u,y,u+1,y-h,'f1a4c7',2);
      b.oval(u,y-h,4,3,active?'ff4f99':'935697');
      b.r(u-2,y-h-2,3,1,'ffedd1');
      if(!f.spent)b.r(u+sin(i+f.age*4)*3,y-h-((i+5)*3+f.age*17)%19,2,2,'ffc2e4');
    }
  }
  if(mask && f.swap>=2.45 && !f.rush) {
    const i=nextCopy(mask,f);
    const dest=copySpots({field:f})[i];
    for(let j=0;j<21;j++) {
      const p=(j/21+f.swap*1.4)%1,x=cx+lerp(f.x,dest,p);
      b.oval(x,y-48-70*sin(p*PI),2,2,j%2?'ffd672':'ff94cf');
    }
  }
}

function ice(b,{field:f},cx,y) {
  for(const d of [-1,1]) {
    const x=cx+wall*d;
    const shattered=f.crash>0 && sign(f.x)===d;
    const grow=shattered?limit(1-f.crash*3):1;
    for(let i=-2;i<=2;i++) {
      const u=x+i*6,z=y-(60-abs(i)*12+3*sin(i*8))*grow;
      b.poly('29456a',u-7,y,u-5,z+9,u+2,z,u+7,y);
      b.poly('60acc8',u-5,y,u-4,z+10,u+2,z+2,u+5,y);
      b.line(u-4,y,u+1,z+4,'dcffff',2);
    }
    if(shattered)for(let i=0;i<18;i++) {
      const p=limit((1.15-f.crash)*(1+i%3*.25));
      const u=x+d*sin(i*13)*p*62,z=y-41*(1-p)-sin(p*PI)*i*3;
      if(p<1)b.poly(i%2?'d4feff':'69bbef',u,z,u+3,z-9,u-5,z-4);
    }
  }
  if(f.rush)return;
  if(f.skate>=1.85 && f.skate<2.6) {
    for(let i=0;i<8;i++) {
      const x=cx+lerp(f.x,f.dir*wall,(i/8+f.age)%1);
      b.line(x,y-8,x+6*f.dir,y-4,'d9ffff',2);
      b.line(x+6*f.dir,y-4,x,y,'8bcdff',2);
    }
  }
  if(abs(f.vx)>80)for(let i=1;i<=9;i++) {
    const x=cx+f.x-sign(f.vx)*(i*5+19),z=y-3-(i*7+f.age*32)%16;
    b.line(x,z,x-f.vx*.052,z-2,'b4f5ff',2);
  }
}

function vines(b,{field:f,plant},cx,y) {
  if(!plant && (!(f.coil>=1.2) || f.anchor==null))return;
  const x=cx+f.x,z=y+f.y-50;
  const target=plant?cx+26:cx+f.anchor;
  const endY=plant?y-215:y;
  const growth=plant?1:limit((f.coil-1.2)*2.5);
  let u=x,v=z;
  for(let i=1;i<=21;i++) {
    const p=i/21*growth,w=lerp(x,target,p)+sin(p*PI)*sin(f.age*4+p*10)*6;
    const a=lerp(z,endY,p)-(plant?0:29)*sin(p*PI);
    b.line(u,v,w,a,'1b3433',6);
    b.line(u-1,v,w-1,a,'5a9e49',3);
    b.line(u-2,v,w-2,a,'c6e871');
    if(i%3===0) {
      const d=i%2?1:-1;
      b.poly('a4d64d',w,a,w+8*d,a-9,w+13*d,a-8,w+9*d,a-1);
      b.line(w,a,w+10*d,a-6,'337458');
    }
    u=w;v=a;
  }
  if(!plant)b.r(target-38,y-2,76,2,'ff9055');
}

const paints={valley:forest,mushroom:spores,frost:ice,jungle:vines};
export function drawField(b,m,cx,floor) {
  paints[m.arena](b,m,cx,floor);
}
