import { mix, TAU } from './art.js';

const ink='1f1c38',gold='e9a33f',rim='ffea98',teal='239497',sides=[-1,1];
const {sin,cos,abs}=Math;

// Engraved bezels; offset the reflection to keep a fixed upper-left light.
function gem(p,x,y,r,color,shine) {
  p.oval(ink,x,y,r+2,r+2);
  p.oval('b66334',x,y,r+1,r+1);
  p.oval(rim,x,y-1,r+1,r);
  p.oval('25345a',x,y,r,r);
  p.oval(color,x,y-1,r-1,r-1);
  p.rect(shine,x-1,y-2,2,2);
}

function streamer(p,x,y,length,a,i,color,edge) {
  const curl=a.wave(4,i)*4-5*a.wind+7*a.trail(.06+i*.035);
  const tail=a.wave(4,i-1)*5+3*a.wind-6*a.trail(.13+i*.03);
  p.poly(ink,x,y,x+12,y-5,x+24,y+curl,x+length,y+tail-3,
    x+length-5,y+tail+3,x+length,y+tail+6,x+22,y+curl+6,x+12,y+4,x,y+8);
  p.poly(color,x+1,y,x+12,y-3,x+23,y+curl+1,x+length-2,y+tail-1,
    x+length-7,y+tail+3,x+length-4,y+tail+4,x+22,y+curl+4,x+12,y+2,x+1,y+6);
  p.line(edge,1,x+2,y+1,x+12,y-2,x+23,y+curl+2,x+length-5,y+tail+1);
}

// Aim the crook and the casting palm separately. The butt follows the
// hook around the grip, except when anchored in the sand.
function decree(a) {
  const {kind,wind:w,snap:s,trail,stride}=a;
  switch(kind) {
    case 'melee': return {grip:-11*w+9*s,tilt:-29*w+34*s,drop:9*s,palm:9*w-12*s};
    case 'rush': return {tilt:10*w+32*s,drop:8*w,grip:-8*w,palm:-7*w+9*stride,elbow:8*s,nod:5*s};
    case 'rain': return {tilt:13*w-9*s,drop:-8*w-21*s,palm:8*w,raise:-17*w-28*s,nod:-6*w};
    case 'wave': return {tilt:15*s,grip:5*w,drop:16*w+10*s,palm:-9*w+13*s,raise:16*s,nod:6*s};
    case 'split': return {tilt:-9*w,grip:14*w+7*s,palm:12*w+10*s,raise:9*w-25*s,drop:13*w-15*s};
    case 'bolt': return {tilt:-13*w+33*s,grip:-12*w+10*s,drop:8*w-8*s,palm:-15*w,raise:11*s};
    case 'burst': return {tilt:16*w-12*s,palm:-12*w+12*s,raise:-6*w-18*s,grip:-14*w+7*s,elbow:9*trail(.1)};
    default: return {};
  }
}

// A falcon funerary mask, striped nemes, beaded collar and a sun crook.
// The staff pivots in the fist and plants into the sand on the strike.
export function king(p,a) {
  const {wave,wind,snap,open,enter,recoil,change,flare}=a;
  const {tilt=0,grip=0,drop=0,palm=0,raise=0,elbow=0,nod=0}=decree(a);
  const x=wave(1.5)+3*wind-4*snap+4*recoil,y=-44+7*(1-enter)+wave(2)*1.5-3*wind+4*snap;
  const body=p.at(x,y);
  const jewel=mix('36d3be','ff6540',change);
  for(let i=0;i<3;i++)streamer(body,7,-11+i*11,27+10*open-i*2,a,i,i===1?'b44b3c':'17757f',i===1?'f49e5a':'7ee5c9');
  for(const d of sides) {
    const leg=p.at(5*d*a.stride,-Math.max(0,4*d*a.stride),d);
    leg.poly(ink,3,-20,14,-25,15,-8,22,-4,22,0,4,0);
    leg.poly('855144',6,-19,13,-22,13,-7,19,-4,19,-2,6,-2);
    for(let i=0;i<3;i++)leg.line(i===1?'d08b4e':'ffdf93',2,5,-6-4*i,13,-8-4*i);
    leg.line(gold,2,5,-3,16,-3,19,-2);
    leg.rect(rim,15,-4,3);
  }
  body.poly(ink,-14,-8,17,-10,10,12,19,30,0,37,-20,30,-11,13);
  body.poly('7d4438',-11,-7,13,-6,8,13,15,29,-16,29,-8,14);
  for(let i=0;i<5;i++)body.line('d49a60',2,-9,3+i*3,9,1+i*3);
  for(const d of sides){
    const s=body.at(0,0,d);
    for(let i=0;i<3;i++) {
      const u=6+i*6;
      s.blade(i*3,12,u,35-i*2,5,'442641','b5663b','ffcf7a');
      s.line('fff1b1',1,2+i*3,16,u-2,28-i);
    }
  }
  body.line('332843',5,-11,13,10,13);
  body.line(gold,3,-11,13,10,13);
  body.blade(0,12,-2+wave(3)*2,36,7,'392842','176677','4ab5ae');
  body.line(rim,1,-3,17,0,21,3,17);
  body.line(gold,1,-3,24,-1,27,2,24);
  gem(body,0,13,2,jewel,'fff9c5');

  for(const d of sides) {
    const s=body.at(0,0,d);
    const staff=d===-1;
    const u=20+10*open+(staff?3*snap+grip:6*wind+palm);
    const v=5*d*a.stride+(staff?10+drop:3+raise)-(staff?18:10)*wind+(staff?1:10)*snap+wave(3,d)*2;
    s.line(ink,10,11,-5,20+elbow,10,u,v);
    s.line('975345',7,11,-5,20+elbow,10,u,v);
    for(let i=0;i<4;i++)s.line(i===3?rim:'e9b476',2,13+i*2,-6+i*4,10+i*2,-2+i*4);
    s.line(gold,4,20+elbow,9,u,v);
    s.line('ffe590',1,20+elbow,7,u,v-2);
    if(staff){
      const rod=s.at(u,v),lean=Math.min(62-u+x,-4+13*wind-6*snap+wave(2)*2+tilt);
      const top=Math.max(-86-y-v,-33-3*open-2*flare+abs(tilt)*.62);
      const bottom=Math.min(-y-v-2-16*wind,-top);
      const heel=lean*bottom/top;
      rod.line(ink,5,heel,bottom,lean,top);
      rod.line(gold,3,heel,bottom,lean,top);
      rod.line(rim,1,heel+1,bottom,lean+1,top);
      const crook=rod.at(lean,top);
      crook.line(ink,7,0,6,-8,0,-6,-8,2,-11,8,-8,8,-3);
      crook.line(gold,4,0,6,-8,0,-6,-8,2,-11,8,-8,8,-3);
      crook.line(rim,1,-8,-1,-6,-9,2,-12,8,-9);
      gem(crook,0,-2,3,jewel,'ffffd4');
      crook.blade(-3,4,-6,15,3,'4f2439','a83a36','f27f45');
    }
    const hand=s.at(u,v);
    hand.oval(ink,0,0,5,6);
    for(let i=-1;i<=1;i++)hand.line(i===0?rim:'e7a24c',2,-3,i*3,3,i*3+1);
    if(!staff)for(let i=0;i<3;i++)hand.line('ffe69b',2,2*i-2,-2,2*i,-7-i);
  }
  for(let i=0;i<4;i++) {
    const y=i*3;
    body.line(ink,5,-18+i,-8,-10,y,0,y+3,10,y,17-i,-8);
    body.line(i%2?gold:teal,3,-18+i,-8,-10,y,0,y+3,10,y,17-i,-8);
    body.line(i%2?rim:'7ce4ca',1,-17+i,-9,-10,y-1,0,y+2,10,y-1,16-i,-9);
  }
  gem(body,0,5,3,jewel,'fff7ce');
  const head=body.at(-2+3*recoil,-17+2*wave(2,.6)+3*snap-4*flare+nod);
  for(const d of sides) {
    const h=head.at(0,0,d);
    h.poly(ink,0,-14,12,-15,20,-7,15,5,19,19,11,16,6,4);
    h.poly('18516b',2,-12,11,-13,18,-7,13,5,17,17,12,14,8,4);
    for(let i=0;i<7;i++)h.line(i%2?gold:'53c2b8',2,9,-11+4*i,16-3*sin(i*.66),-8+i*3.8);
    h.blade(7,-9,15+change*3,-20-4*change,5,'59323a',gold,rim);
  }
  head.poly(ink,-12,-8,0,-15,12,-8,10,6,0,16,-10,7);
  head.poly('a15336',-10,-7,0,-12,10,-7,8,6,0,14,-9,6);
  head.poly('f1ae48',-9,-6,0,-11,8,-7,5,5,0,12,-7,4);
  head.line(rim,2,-8,-5,0,-10,7,-6);
  for(const d of sides){
    const h=head.at(0,0,d);
    h.poly('21203f',1,0,10,-5,8,2,4,5);
    h.line('1d3051',2,6,2,6,7,4,9);
    h.line(jewel,2,3,1,7,-1);
    h.rect('fffac8',4,0,2,2);
    h.line(rim,1,2,-2,9,-6);
  }
  head.poly(ink,-2,2,1,1,3,7,-2,13,-4,7);
  head.poly('ed943a',-2,2,1,2,1,7,-2,11,-3,7);
  head.line(rim,1,-2,3,-3,7,-2,9);
  const sun=head.at(0,-14-4*open-3*flare);
  if(change>.03)for(const d of sides) {
    const crown=sun.at(0,0,d);
    const spread=6+16*change+2*wave(3,d);
    for(let i=3;i>=0;i--) {
      const v=i*3-4+wave(3,d)*2+5*a.trail(.05+i*.04);
      crown.blade(3,3,spread-i*2,v,3,'2c2943',i%2?'166572':'c86836',i%2?'74d5c0':rim);
    }
  }
  sun.oval(ink,0,0,9,9);
  sun.oval('ce4c32',0,0,8,8);
  sun.oval(gold,-1,-1,7,7);
  sun.oval(mix('ffe984','ff6334',change),-2,-2,5,5);
  sun.line(rim,1,-6,-3,-4,-6,0,-7);
  sun.line(ink,4,0,9,2,3,-1,0,0,-4);
  sun.line(teal,2,0,9,2,3,-1,0,0,-4);
  sun.rect('fffacd',0,-4,2,2);
}

// The leading flight can tuck or sweep independently of the trailing one.
function flight(a,d) {
  const {kind,wind:w,snap:s,trail,stride}=a,lead=d<0;
  switch(kind) {
    case 'melee': return lead?{span:14*s-9*w,fold:-13*w+18*s,sweep:16*s,arm:14*s}:{span:7*w,fold:9*w-8*s};
    case 'rush': return {span:7*w-14*s,fold:-10*w+15*s,sweep:-14*s,lift:14*w+5*s,arm:7*d*stride};
    case 'rain': return {span:-10*w+7*s,fold:-12*w-9*s,sweep:-9*s,lift:-11*w-17*s,arm:8*w};
    case 'wave': return {span:13*w+7*s,fold:8*w+4*s,sweep:14*trail(.08),arm:11*s,lift:11*s};
    case 'split': return {span:10*s,fold:-11*s,sweep:12*w-13*s,arm:13*w+8*s,lift:16*w-9*s};
    case 'bolt': return lead?{span:-7*w+13*s,fold:11*w-6*s,arm:15*s,lift:-7*w}:{fold:-8*w+11*s,sweep:7*w};
    case 'burst': return {span:-11*w+12*s,fold:9*w-6*s,sweep:12*w,arm:-9*w+13*s,lift:5*w-13*s};
    default: return {};
  }
}

// Two flights of primary feathers hinge at the shoulder. Each vane catches
// a different edge of daylight as the eclipse closes over the sun.
function wing(p,a,night,d,{span=0,fold=0,sweep=0}) {
  const {open,change,wind,trail,wave,flare}=a;
  const joint=15+6*open+span*.4,tip=-7-10*open-4*wind+7*trail(.08)+wave(2,d)*2+fold;
  p.line(ink,6,5,1,joint,tip);
  for(let i=6;i>=0;i--) {
    const spread=13+open*(15-i*.8)+4*change+5*flare-7*wind;
    const u=joint+spread-abs(i-2)*2+span*.6;
    const v=Math.max(-41,Math.min(39,tip-13+7*i+wave(2.4,d+i*.45)*3+15*trail(.045+i*.018)-8*wind+5*(1-open)+sweep*(1-i*.1)));
    const base=joint-i*1.9,root=tip+i*3;
    p.blade(base-3,root+4,u,v,6,ink,night,i%2?'b7b3dc':mix('fff2cb','c5baff',change));
    p.line(i%2?'68608f':'f3bd69',1,base,root+3,u-4,v+1);
    p.line('fff1bc',1,u-4,v+1,u-1,v);
  }
  for(let i=4;i>=0;i--) {
    p.blade(6,i+3,joint+8-i,tip+i*6,5,'302547','6f689f','eee3dc');
    p.line('cfa657',1,10,i,joint+4-i,tip+i*6+2);
  }
  p.line(ink,4,4,-1,joint-2,tip,joint+10,tip-3);
  p.line(gold,2,4,-1,joint-2,tip,joint+10,tip-3);
  gem(p,joint-1,tip,2,'676fc5','fffbdf');
}

export function guardian(p,a) {
  const {wave,wind,snap,open,enter,recoil,change,flare,trail,t}=a;
  const y=-47+wave(2.2)*3-11*(1-enter)-4*wind+5*snap+3*recoil;
  const pelt=mix('887eb0','493988',change);
  const body=p.at(3*recoil,y);
  const halo=body.at(0,-17+4*(1-open));
  const r=12+9*open+2*flare;
  halo.oval(ink,0,0,r,r);
  halo.oval('d69464',0,0,r-1,r-1);
  halo.oval('fff4bb',0,0,r-2,r-2);
  halo.oval(mix('795b8b','302756',change),0,0,r-4,r-4);
  halo.oval('ffd474',0,0,r-6,r-6);
  halo.oval(mix('725384','231e42',change),5-5*change,0,r-7+change,r-7+change);
  for(let i=0;i<16;i++) {
    const angle=t*.32+i*TAU/16;
    const x=cos(angle),y=sin(angle);
    halo.blade(x*(r-1),y*(r-1),x*(r+3+i%2*2),y*(r+3+i%2*2),2,ink,gold,rim);
  }
  for(const d of sides) {
    const s=body.at(0,0,d);
    const pose=flight(a,d);
    wing(s,a,pelt,d,pose);
    for(let i=0;i<3;i++) {
      const x=8+7*i+wave(3,d*i)*3,v=29-i*5+wave(2,i)*3+2*trail(.08);
      s.poly(ink,3,0,10,-2,x+4,v-4,x,v,x-7,v-6);
      s.poly(i%2?'645792':'463c75',4,1,9,0,x+2,v-4,x,v-2,x-5,v-6);
      s.line(i%2?rim:'b0b2e5',1,7,1,x,v-3);
      s.rect(rim,x,v+1,1,3);
    }
    const u=14+9*open-11*wind+9*snap+(pose.arm??0);
    const v=9+wave(2,d)*3-16*wind+3*trail(.1)+(pose.lift??0)+7*d*a.stride;
    s.line(ink,7,7,-2,13,12,u,v);
    s.line(pelt,4,7,-2,13,12,u,v);
    s.line('ffd989',1,9,-3,14,10,u,v-2);
    s.oval('fff1d4',u,v,3,3);
    for(let i=-1;i<=1;i++)s.line('ffe7ab',1,u+i,v,u+3*i+2,v-5);
    s.blade(u,v-3,u+wave(3,d)*2,v-10-5*wind,3,ink,'ea9642',rim);
  }
  body.poly(ink,-13,-9,13,-9,7,10,10,21,0,35,-10,22,-6,10);
  body.poly('514882',-11,-7,11,-7,5,10,7,21,0,33,-8,21,-4,10);
  body.blade(0,0,0,32,6,'25254e','8175bc','c9c7f7');
  for(const d of sides) {
    const s=body.at(0,0,d);
    s.line('ffd97e',2,10,-6,4,11,7,20,0,30);
    s.line('ffffcc',1,6,9,7,17,4,21);
    s.blade(0,8,14,-8,5,'403456',gold,rim);
  }
  // A moving celestial meridian across the mantle.
  for(let i=0;i<7;i++) {
    const y=11+i*2.5,x=sin(t*2+i*.9)*3;
    body.rect(i%2?'ffdd96':'fff8d7',x,y,1+i%2,1+i%2);
  }
  gem(body,0,6,3,'9364dd','fffbf0');
  const face=body.at(0,-11-3*wind+3*snap);
  face.oval('241f40',0,0,11,13);
  for(const d of sides) {
    const s=face.at(0,0,d);
    s.blade(5,-4,11+4*change,-19,5,'342548',gold,rim);
    s.poly('8985af',0,-10,9,-5,8,4,0,12);
    s.poly('f6ebd7',0,-10,8,-5,7,1,0,9);
    s.poly('30234b',0,-1,9,-5,7,2,3,4);
    s.line('ffda7a',2,2,1,6,-1);
    s.rect('fffcca',3,0,2,2);
    s.line(gold,1,9,-1,11,6,10,11+wave(3,d)*2);
    s.oval(rim,10,11+wave(3,d)*2,1,2);
  }
  face.blade(0,-8,0,10,3,'784154',gold,rim);
  gem(face,0,-8,2,'e56270','fff4c3');
}
