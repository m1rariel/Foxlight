import { TAU, mod, limit } from './art.js';

const {sin,cos,abs,max,PI}=Math;
const ink='241c34',white='fffad5',sides=[-1,1];

// Draw in travel coordinates. Rise, fall and the return leg of each rush
// come from the combat volume, so none of these sprites needs a particle clock.
export function drawMyth(b,id,w,h,dir,{kind,active,progress:t},phase) {
  const x=u=>dir>0?u:w-u;
  const pen={
    line(color,size,...points) {
      for(let i=2;i<points.length;i+=2)
        b.line(x(points[i-2]),points[i-1],x(points[i]),points[i+1],color,size);
    },
    poly(color,...points) {
      for(let i=0;i<points.length;i+=2)points[i]=x(points[i]);
      b.poly(color,...points);
    },
    oval:(color,u,v,r,s)=>b.oval(x(u),v,r,s,color),
    dot:(color,u,v,size=1)=>b.r(x(u),v,size,size,color),
  };
  artists[id](pen,w,h,kind,active,t,phase===2);
}

const artists={desert:king,frost:devourer,depths:titan,sky:guardian};
const gold='efae43',sand='ffdf82',ochre='99442d',jade='50e4c4';

function scarab(p,x,y,spread,eye) {
  for(const d of sides) {
    for(let i=2;i>=0;i--) {
      const u=x+d*(6+spread-i*2),v=y+i*3-5;
      p.poly(ink,x,y+2,u,v-2,u-d*2,v+2,x,y+5);
      p.line(i===1?eye:sand,2,x,y+1+i,u-d,v);
    }
  }
  p.oval(ink,x,y,5,6);
  p.oval(gold,x,y,4,5);
  p.oval(eye,x,y,3,3);
  p.dot(white,x-1,y-2,2);
}

function king(p,w,h,kind,hit,t,rage) {
  const sun=rage?'ff7044':jade,a=TAU*t,x=w/2;
  switch(kind) {
    case 'melee': {
      // The golden crook overturns, its hooked end digging into the sand.
      const u=hit?w-12:15+(w-31)*t,v=hit?18+6*sin(PI*t):17-6*sin(PI*t);
      const bend=hit?1:-1;
      p.line(ink,7,0,hit?4:27,u-9,v-4*bend,u,v);
      p.line(gold,4,0,hit?4:27,u-9,v-4*bend,u,v);
      p.line(white,1,0,hit?2:25,u-9,v-6*bend,u,v-2);
      for(const [color,width] of [[ink,8],[gold,5],[sand,2]])
        p.line(color,width,u-7,v-2*bend,u-6,v-8*bend,u+4,v-10*bend,u+9,v-3*bend,u+6,v+3*bend,u+2,v+3*bend);
      p.oval(sun,u,v-4*bend,3,3);
      if(hit)for(let i=0;i<9;i++) {
        const f=mod(t+i*.27,1),k=u-4-i*f*4;
        p.line(i%2?sand:sun,2,k,h-3-15*sin(f*PI),k+2,h-1-12*sin(f*PI));
      }
      break;
    }
    case 'rush': {
      // Striped ribbons stream from the winged seal.
      const u=hit?w-15:14+(w-30)*t*t;
      for(let j=0;j<3;j++) {
        const y=8+j*7;
        for(let i=2;i<u;i+=3) {
          const v=y+sin(i*.18+j-a*2)*3;
          p.line(j===1?ochre:gold,hit?4:2,i-2,v,i+2,v+cos(i*.18+j-a*2));
          p.dot(j===1?sand:sun,i,v-1);
        }
      }
      if(!hit)for(let i=u+21;i<w;i+=17)p.poly(sand,i-5,24,i+3,17,i,24);
      scarab(p,u,14,6+3*sin(a*2),sun);
      break;
    }
    case 'wave': {
      // A slip face advances as sand blows back over the crest.
      const len=hit?w:max(26,w*.22),front=hit?w:len+(w-len)*t;
      for(let u=0;u<=w;u++) {
        const f=(front-u)/len;
        const crest=f<0||f>1?3+2*sin(.16*u-a):18*(1-abs(f-.25)/(f<.25?.25:.75));
        const v=h-3-crest;
        p.line(ochre,1,u,v,u,h);
        p.line(gold,1,u,v,u,v+crest*.48);
        p.dot(sand,u,v);
        if(mod(u+14*t,6)<1)p.dot(sun,u,v+4+sin(u*.3-a)*2);
      }
      for(let i=0;i<13;i++) {
        const f=mod(t*1.5+i*.17,1);
        p.dot(i%3?sand:sun,front-len*.25-f*25,2+i%4+f*f*10,i%2+1);
      }
      break;
    }
    case 'rain': {
      // The engraved sandstone block tumbles, then breaks at floor contact.
      const y=hit?11:12+5*t,burst=hit?limit((t-.72)*4):0;
      for(let i=0;i<5;i++) {
        const u=x+9*cos(a+i*TAU/5)+burst*4*cos(i),v=y+7*sin(a+i*TAU/5)+burst*5;
        p.oval(ochre,u,v,3,3);
        p.line(sand,2,u-2,v-1,u,v-2,u+1,v-1);
      }
      const r=10-4*burst;
      p.poly(ink,x-r,y-4,x-2,y-r,x+r,y-6,x+r-2,y+7,x,y+r,x-r,y+5);
      p.poly(gold,x-r+2,y-3,x-1,y-r+2,x+r-2,y-5,x+2,y+5,x-6,y+4);
      p.line(ochre,3,x-5,y-2,x+1,y+2,x+5,y-4);
      p.line(sun,1,x-5,y-3,x+1,y+1,x+5,y-5);
      if(!hit)for(let i=0;i<16;i++)p.dot(i%2?gold:sand,x+7*sin(i*7),27+mod(i*13+t*60,90),1+i%3);
      break;
    }
    case 'split': {
      // Courses of masonry rise below a winged capital.
      const top=hit?2:h-10-25*t;
      if(!hit)for(let i=0;i<22;i++) {
        const y=mod(i*9-60*t,h);
        p.dot(i%2?sand:gold,x+11*sin(.1*y+a),y,i%3+1);
      }
      for(let y=h-1;y>top;y-=10) {
        const u=x+sin(y*.17-a)*2,r=10+2*cos(y*.24);
        p.poly(ochre,u-r,y-9,u+r,y-9,u+r-1,y,u-r+1,y);
        p.poly(gold,u-r+2,y-8,u+4,y-8,u+3,y-2,u-r+2,y-1);
        p.line(sand,2,u-r,y-9,u+r,y-9);
        p.line(sun,2,u-3,y-6,u,y-3,u+3,y-6);
      }
      p.line(ink,6,x-13,top+6,x+13,top+6);
      scarab(p,x,top+6,7+2*cos(a),sun);
      break;
    }
    case 'bolt': {
      const u=hit?w-1:17+(w-17)*t,y=12+3*sin(a);
      for(let i=0;i<20;i++) {
        const f=mod(i*.17+t,1);
        p.dot(i%3?sand:sun,u-14-f*41,y+(4+f*6)*sin(i*3+a),i%2+1);
      }
      p.line(ochre,5,u-35,y,u-8,y);
      p.line(sand,2,u-35,y-1,u-8,y-1);
      p.poly(ink,u-21,y-9,u,y,u-21,y+9,u-15,y);
      p.poly(gold,u-18,y-6,u-2,y,u-18,y+6,u-12,y);
      p.poly(white,u-18,y-6,u-2,y,u-11,y);
      p.oval(sun,u-12,y,2,2);
      break;
    }
    case 'burst': {
      // A funnel rolls outwards, pinched at its moving base.
      const u=hit?x:15+(w-32)*t;
      for(let j=0;j<7;j++) {
        const y=21-3*j,r=3+j*1.8,v=u+5*sin(a*2+j*.4);
        p.line(ochre,3,v-r,y-2,v-r*.5,y,v+r*.6,y+1,v+r,y-2);
        p.line(j%2?sand:gold,2,v-r,y-3,v-r*.5,y-1,v+r*.6,y,v+r,y-3);
        p.dot(sun,v+r*cos(a*3+j*.7),y,2);
      }
      if(!hit)for(let i=u+18;i<w;i+=6)p.dot(gold,i,18+sin(i*.2-a)*3,2);
    }
  }
}

const rime='edffff',blue='579ad1',deep='2e457a';
function ice(p,x,y,u,v,r,shine) {
  const scale=r/(Math.hypot(u-x,v-y)||1),dx=(y-v)*scale,dy=(u-x)*scale;
  const m=x*.72+u*.28,n=y*.72+v*.28;
  p.poly(deep,x,y,m+dx,n+dy,u,v,m-dx,n-dy);
  p.poly(blue,x,y,m+dx*.7,n+dy*.7,u,v,m-dx*.8,n-dy*.8);
  p.poly(shine,x,y,m-dx*.7,n-dy*.7,u,v);
  p.line(rime,1,m-dx*.65,n-dy*.65,u,v);
}

function devourer(p,w,h,kind,hit,t,rage) {
  const a=TAU*t,x=w/2,shine=rage?'54fcfa':'a5eaff';
  switch(kind) {
    case 'melee': {
      // Three parallel gouges turn downward as the wrist rolls.
      const end=hit?w-3:12+(w-20)*t*t;
      for(let j=2;j>=0;j--) {
        const u=end-j*6,y=hit?29-j*4:19+4*j-12*sin(PI*t);
        p.poly(deep,1,1+j*6,u*.66,y-14,u,y,u*.55,y-5);
        p.poly(shine,1,2+j*6,u*.67,y-12,u,y,u*.58,y-7);
        p.line(rime,2,u*.49,y-10,u*.73,y-8,u,y);
        ice(p,u-12,y-11,u+1,y,4,shine);
        if(hit)ice(p,u,y,u-7-j*3,y-3-10*abs(sin(a+j)),2,rime);
      }
      break;
    }
    case 'rush': {
      // Frozen skate runners separate, flinging shards behind the paws.
      const u=hit?w-3:12+(w-18)*t;
      for(let j=0;j<3;j++) {
        const v=17+j*4+2*sin(a+j);
        p.line(deep,4,0,v,u-10,v,u,v-6);
        p.line(shine,2,0,v-1,u-10,v-1,u,v-7);
        p.line(rime,1,u-23,v-2,u-10,v-2,u,v-8);
      }
      for(let i=0;i<8;i++) {
        const f=mod(t*2+i*.14,1),v=17-13*sin(PI*f),k=u-f*39;
        ice(p,k,v,k-4-i%4,v-3,2,shine);
      }
      if(!hit)for(let k=u+8;k<w;k+=12)p.line(shine,1,k,27,k+6,21,k+1,19);
      break;
    }
    case 'wave': {
      // Rolling snowballs swallow the smaller ones at the head of the slide.
      const u=hit?w-12:10+(w-22)*t;
      for(let i=6;i>=0;i--) {
        const k=u-i*6,y=12+i+2*sin(a*2+i),r=10-i;
        p.oval(deep,k,y,r,r);
        p.oval(blue,k,y-1,r-1,r-1);
        p.oval(rime,k-1,y-2,r-2,r-2);
        p.line(shine,2,k,y,k+cos(a+i)*r*.65,y+sin(a+i)*r*.65);
      }
      for(let i=0;i<14;i++) {
        const f=mod(t+i*.23,1);
        p.oval(i%3?rime:shine,hit?u+10-f*44:f*w,17-15*sin(PI*f)*(i%4)/3,1+i%3,1+i%3);
      }
      break;
    }
    case 'rain': {
      const fall=hit?limit((t-.72)*4):0;
      for(let i=-1;i<=1;i++) {
        const u=x+i*(6+5*fall),y=hit?2:2+6*t;
        ice(p,u,y,u+fall*4*i,y+(i?14:20)-fall*11,5,shine);
        if(hit)ice(p,u,20,u+i*7,20-14*fall,3,rime);
      }
      if(!hit)for(let i=0;i<8;i++) {
        const y=30+mod(i*13+t*49,88),u=x+8*sin(a+i*4);
        p.line(shine,1,u,y-4,u,y+4);
        p.line(rime,1,u-3,y,u+3,y);
      }
      break;
    }
    case 'split': {
      const rise=hit?h-2:10+t*28;
      for(let j=-2;j<=2;j++) {
        const u=x+j*5,k=u+j*3*sin(a*.5);
        if(!hit)p.line(blue,1,u,h-13,k,14+abs(j)*11);
        ice(p,u,h+2,k,h-rise*(1-.18*abs(j)),7,shine);
      }
      for(let i=0;i<9;i++) {
        const f=mod(t*2+i*.17,1),u=x+14*sin(i*7);
        ice(p,u,h-f*rise,u-3,h-f*rise-6,2,rime);
      }
      break;
    }
    case 'bolt': {
      const u=hit?x:10+(w-20)*t,y=12+2*cos(a*2);
      for(let j=0;j<3;j++) {
        const q=a*2+j*TAU/3;
        ice(p,u,y,u+cos(q)*11,y+sin(q)*10,5,shine);
        p.line(shine,1,u-9,y+7*sin(q),u-24,y+3*sin(q-.7));
      }
      p.oval(rime,u,y,3,3);
      break;
    }
    case 'burst': {
      // Fissure branches into two unequal crevasses, then heaves up.
      const end=hit?w:6+(w-6)*t;
      let y=14;
      for(let k=0;k<end;k+=8) {
        const v=14+5*sin(k*.6+a);
        p.line(deep,6,k,y,k+8,v);
        p.line(shine,3,k,y,k+8,v);
        p.line(rime,1,k,y,k+8,v);
        p.line(shine,2,k+4,(y+v)/2,k+1,v-8,k+6,v-9);
        if(hit)ice(p,k+6,v,k+12,v-8-5*cos(a+k),4,shine);
        y=v;
      }
    }
  }
}

const slag='583040',lava='fd5528',fire='ffac28';
function flame(p,x,y,rise,lean,hot) {
  p.poly(lava,x-6,y,x-5,y-rise*.67,x-2,y-rise*.43,x+lean,y-rise,x+6,y-rise*.44,x+5,y);
  p.poly(fire,x-4,y,x-2,y-rise*.48,x+lean,y-rise*.74,x+4,y-.32*rise,x+3,y);
  p.poly(hot,x-2,y,x+lean*.5,y-rise*.5,x+2,y);
}

function titan(p,w,h,kind,hit,t,rage) {
  const a=TAU*t,x=w/2,hot=rage?'ffffcc':'ffdf66';
  switch(kind) {
    case 'melee': {
      // The stone gauntlet slides on a glowing piston. Knuckles land in sequence.
      const u=hit?w-10:21+(w-36)*t*t,y=hit?17+3*sin(a):16-4*sin(PI*t);
      p.line(ink,15,0,9,u-8,y);
      p.line(slag,11,0,9,u-8,y);
      p.line(lava,4,0,9,u-8,y);
      p.line(hot,1,0,8,u-8,y-1);
      p.poly(ink,u-22,y-8,u-10,y-14,u+4,y-12,u+6,y+9,u-10,y+12,u-20,y+8);
      p.poly(slag,u-20,y-7,u-10,y-12,u+2,y-9,u+2,y+8,u-11,y+10,u-18,y+6);
      p.line(lava,3,u-15,y-10,u-10,y-4,u-14,y+1,u-8,y+9);
      for(let j=-1;j<=1;j++) {
        const k=u+3*cos(a+j),v=y+j*7;
        p.line(ink,9,k-6,v,k+2,v);
        p.line('986051',6,k-6,v,k+2,v);
        p.line(hit?hot:fire,2,k-5,v-2,k+1,v-2,k+3,v);
      }
      if(hit)for(let i=0;i<5;i++)p.line(hot,1,w-4,y,w-12-i*4,mod(i*8+t*22,h));
      break;
    }
    case 'rush': {
      const u=hit?w-4:24+(w-29)*t;
      for(let k=u-12;k>0;k-=9)flame(p,k,28,12+9*sin(k*.35-a*2),-9,hot);
      p.poly(ink,u-26,3,u-10,4,u,14,u-8,27,u-27,24,u-20,14);
      p.poly(slag,u-23,5,u-11,6,u-3,14,u-10,25,u-24,22,u-17,14);
      for(let j=0;j<3;j++) {
        const v=6+j*8;
        p.line(lava,4,u-20,v,u-11,v,u-5,14);
        p.line(hot,1,u-20,v-1,u-11,v-1,u-5,14);
      }
      if(!hit)for(let k=u+8;k<w;k+=16)p.line(fire,2,k,27,k+3,23,k+7,27);
      break;
    }
    case 'wave': {
      const front=hit?w:12+(w-12)*t;
      for(let k=front;k>-6;k-=6) {
        const f=mod(k*.05-t*2,1);
        flame(p,k,h,9+12*sin(f*PI),5*cos(a+k*.2),hot);
        p.dot(hot,k-4,h-16-5*f,2);
      }
      if(!hit)for(let k=front;k<w;k+=9)p.dot(lava,k,18+sin(k*.24-a)*2,2);
      break;
    }
    case 'rain': {
      const y=hit?14:13+7*t,splash=hit?limit((t-.66)*4):0;
      for(let j=-1;j<=1;j++)flame(p,x+j*5,y,13+4*sin(a+j),4*sin(a+j),hot);
      p.oval(lava,x,y,10,9);
      p.oval(hot,x,y,8,7);
      p.poly(ink,x-8,y-1,x-3,y-6,x+2,y-4,x+7,y-1,x+4,y+6,x-5,y+5);
      p.line(fire,2,x-3,y-6,x-2,y,x+3,y-1,x+1,y+5);
      for(let i=0;i<9;i++) {
        const f=mod(t*2+i*.23,1);
        const u=x+sin(i*4)*(hit?8+9*splash:13),v=hit?19-17*splash*f:26+90*f;
        p.line(i%2?fire:hot,2,u,v,u+1,v-5);
      }
      break;
    }
    case 'split': {
      // A broken vent sputters before two jets join over its mouth.
      const rise=hit?h-3:12+15*t;
      for(const d of sides) {
        let u=x+d*7;
        for(let i=0;i<12;i++) {
          const y=h-i*rise/12,k=x+d*(7-i*.5)+5*sin(i*.7-a*2);
          p.line(lava,10,u,y,k,y-rise/12);
          p.line(fire,6,u,y,k,y-rise/12);
          p.line(hot,2,u-1,y,k-1,y-rise/12);
          u=k;
        }
      }
      for(let j=0;j<15;j++) {
        const f=mod(t*2+j*.24,1);
        p.oval(j%2?fire:hot,x+13*cos(j*2.7),h-(hit?h:90)*f,1+j%2,3);
      }
      p.poly(slag,0,h,4,h-13,12,h-7,x,h-10,w-8,h-6,w-3,h-15,w,h);
      break;
    }
    case 'bolt': {
      const u=hit?14:8+(w-15)*t,y=12+3*sin(a*2);
      for(let j=0;j<6;j++) {
        const v=y+sin(j*3+a)*6;
        p.line(j%2?lava:fire,3,u,y,u-5-j*3,v);
        p.dot(hot,u-10-j*3,v,2);
      }
      p.oval(lava,u,y,7,7);
      p.oval(hot,u,y,6,6);
      p.oval(slag,u-1,y,5,5);
      p.line(fire,2,u-3,y-3,u+1,y-1,u-2,y+2,u+2,y+3);
      break;
    }
    case 'burst': {
      const u=hit?x:8+(w-19)*t;
      for(let i=0;i<10;i++) {
        const f=mod(i*.32+t,1),k=u-15+30*f,v=h-(12+i%4*3)*sin(PI*f);
        p.line(lava,3,u,h,k,v);
        p.line(hot,1,u,h,k,v);
        p.oval(slag,k,v,3,2);
        p.dot(fire,k-1,v-2,2);
      }
      flame(p,u,h,14+6*cos(a*2),-4,hot);
      if(!hit)for(let k=u+12;k<w;k+=11)p.line(lava,2,k,22,k+5,18,k+7,22);
    }
  }
}

const violet='7464ae',dawn='ffcb74';
function star(p,x,y,r,a,light) {
  const shape=[];
  for(let i=0;i<10;i++) {
    const k=a+i*TAU/10,s=i%2?r*.48:r;
    shape.push(x+cos(k)*s,y+sin(k)*s);
  }
  p.poly(violet,...shape);
  for(let i=0;i<10;i+=2)
    p.poly(i%4?dawn:light,x,y,shape[i*2],shape[i*2+1],shape[i*2+2],shape[i*2+3]);
  p.oval(white,x,y,r*.25,r*.25);
}

function feather(p,x,y,u,v,light) {
  const k=x+(u-x)*.66,l=y+(v-y)*.66;
  p.poly(violet,x,y,k-5,l-5,u,v,k+1,l+4);
  p.poly(light,x,y,k-4,l-4,u,v,k,l+2);
  p.line(white,1,x,y,u,v);
  p.line(violet,1,k-5,l-2,k-1,l);
}

function guardian(p,w,h,kind,hit,t,rage) {
  const light=rage?'dbc5ff':'fff1ac',a=TAU*t,x=w/2;
  switch(kind) {
    case 'melee': {
      // Vanes open in a fan, the longest primary cutting the floor first.
      const end=hit?w-2:28+(w-30)*t;
      for(let i=6;i>=0;i--) {
        const u=end-i*4,v=hit?29-i*3-7*sin(PI*t):7+i*3+4*cos(a+i*.6);
        feather(p,3+i*2,hit?2:24,u,v,i%2?dawn:light);
      }
      if(hit)for(let i=0;i<3;i++)star(p,end-12-i*14,24-14*sin(PI*t+i*.5),5-i,a,light);
      break;
    }
    case 'rush': {
      const u=hit?w-4:16+(w-20)*t*t,y=hit?19+5*sin(a):5+19*t*t;
      for(let j=0;j<5;j++) {
        const v=3+j*5;
        p.line(j%2?violet:light,2,0,v,u-13,v,u,y);
        feather(p,u-23,v,u,y+j-2,j%2?dawn:light);
      }
      star(p,u-6,y,7,a,light);
      if(!hit)for(let k=u+12;k<w;k+=12)p.dot(light,k,4+20*(k/w)**2,2);
      break;
    }
    case 'wave': {
      const u=hit?w-11:11+(w-22)*t;
      for(let j=0;j<3;j++) {
        const v=11+4*j;
        p.line(j===1?light:violet,2,0,v+2*sin(a+j),u-7,v,u+2,v-2);
      }
      // The wind curls back on itself in an open spiral.
      for(let i=0;i<32;i++) {
        const q=i*.32,r=10-i*.27;
        p.line(i<17?light:dawn,2,u+sin(q)*r,11+cos(q)*r,u+sin(q+.32)*(r-.27),11+cos(q+.32)*(r-.27));
      }
      for(let j=0;j<3;j++) {
        const k=mod(t+j*.31,1)*w;
        feather(p,k,10+6*cos(a+j),k+9,9+6*sin(a+j),light);
      }
      break;
    }
    case 'rain': {
      const y=hit?12:10+8*t;
      for(let j=-1;j<=1;j++)p.line(j?dawn:light,2,x+j*4,0,x+j*3,y);
      const land=hit?limit((t-.67)*4):0;
      star(p,x,y,11-5*land,a*1.7,light);
      if(hit)for(let i=0;i<5;i++) {
        const q=a+i*TAU/5;
        star(p,x+11*land*cos(q),y+9*land*sin(q),4*land,q,light);
      }
      else for(let j=0;j<7;j++) {
        const v=31+mod(j*15+t*65,87);
        star(p,x+8*sin(.09*v+a),v,2+j%3,a+j,light);
      }
      break;
    }
    case 'split': {
      const gap=hit?0:38*(1-t),y=h/2;
      for(const d of sides) {
        const v=y+d*gap;
        p.poly(violet,x-12,y+d*y,x+12,y+d*y,x+4,v,x-4,v);
        p.poly(dawn,x-7,y+d*y,x+7,y+d*y,x+2,v,x-2,v);
        p.line(white,3,x,y+d*y,x,v);
        for(let i=0;i<4;i++) {
          const u=x+d*(4+i*3);
          p.line(light,1,u,v+d*(i*6+5),u,y+d*y);
        }
        p.line(light,2,x-13,v+d*5,x,v,x+13,v+d*5);
      }
      if(hit)star(p,x,y,13+3*cos(a*2),a,light);
      break;
    }
    case 'bolt': {
      const u=hit?w-10:10+(w-20)*t,y=hit?12:7+10*t*t;
      for(let j=-1;j<=1;j++) {
        const v=y+sin(a+j)*5;
        p.poly(j?dawn:light,u-5,y-3,u-32,v-5,u-9,y+3);
        p.dot(white,u-16-j*3,v,2);
      }
      star(p,u,y,10,a*1.5,light);
      break;
    }
    case 'burst': {
      // Opposite arcs leave the eclipse edge-on, opening into tilted halos.
      const u=hit?x:15+(w-30)*t,r=hit?15:6+8*t;
      for(let j=0;j<2;j++) {
        for(let i=0;i<32;i++) {
          const q=i*TAU/32+a+j*PI;
          const v=q=>12+sin(q)*(j?4:8)+cos(q)*(j?6:-4);
          p.line(i%8===0?white:j?light:dawn,2,u+r*cos(q),v(q),u+r*cos(q+.21),v(q+.21));
        }
        star(p,u+cos(a+j*PI)*r,12+sin(a+j*PI)*7,4,a,light);
      }
    }
  }
}
