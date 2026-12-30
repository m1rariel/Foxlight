import { limit, mix } from './art.js';

const ink='201c32',ice='c9e7ed',snow='fffbea',sides=[-1,1];

function icicle(p,x,y,u,v,w,color) {
  p.blade(x,y,u,v,w,'253859',color,'edfefa');
  p.line('699ac5',1,x,y,x+(u-x)*.36,y+(v-y)*.36);
}

function paw(p,near,drop) {
  p.oval(ink,0,-6,11,7);
  p.oval(near?'b1d3df':'6184a5',0,-7,10,5);
  for(let i=0;i<3;i++) {
    const x=-7+i*6;
    p.oval('2d4165',x,-5,4,5);
    p.oval(near?ice:'80a7be',x,-6,3,4);
    p.line(near?snow:ice,2,x-2,-7,x,-9);
    p.blade(x,-5,x-5-2*drop,-1+drop,3,ink,'c2d4d8',snow);
  }
}

// The far paw carries the weight while the near paw strikes. For the
// projectiles, lead with the muzzle, letting the hackles settle last.
function hunt(a) {
  const {kind,wind:w,snap:s,stride,trail}=a;
  switch(kind) {
    case 'melee': return {pawX:9*w-12*s,pawY:-14*w,neck:7*w,chin:-5*w,tail:8*w-7*s};
    case 'rush': return {crouch:9*w+5*s,pawX:7*w-12*s+5*stride,pawY:-6*s,heel:9*stride,tail:-15*s,chin:7*w};
    case 'rain': return {chin:-12*w-9*s,jaw:8*w+8*s,tail:11*w,pawY:-7*s,crest:5*trail(.13)};
    case 'wave': return {crouch:8*w,pawX:-9*w,neck:-6*s,jaw:5*w+3*s,chin:8*s,heel:-7*w};
    case 'split': return {pawX:-11*w-6*s,pawY:-12*w,tail:-14*w,crest:9*trail(.1),heel:8*s};
    case 'bolt': return {neck:8*w-11*s,jaw:8*w+4*s,chin:4*s,crest:-7*w,tail:8*s};
    case 'burst': return {crouch:6*s,chin:9*w-7*s,tail:-17*w+8*s,heel:6*w,crest:7*w};
    default: return {};
  }
}

// The forequarters lift before the bite. Each paw has its own contact
// point. The tail tuft, spine crystals and ruff drag behind the skull.
export function devourer(p,a) {
  const {wave,open,enter,wind,snap,trail,change,flare,recoil}=a;
  const {crouch=0,pawX=0,pawY=0,heel=0,tail:curl=0,chin=0,neck=0,jaw=0,crest=0}=hunt(a);
  const blue=mix('7fb4cf','22d8f7',change);
  const x=5+5*wind-8*snap+4*recoil,y=-34+11*(1-enter)+wave(2)*1.8-4*wind+6*snap+crouch;
  const back=p.at(x,y);
  const tail=back.at(17,3);
  const tip=Math.min(-y-4,wave(3,.8)*6-9*wind+8*trail(.12)+10*(1-open)+curl);
  tail.line(ink,10,0,1,12,8,19,3,20,tip-8);
  tail.line('6c98b0',7,0,1,12,8,19,3,20,tip-8);
  tail.line(ice,3,0,0,11,6,17,2,19,tip-8);
  for(let i=-1;i<=1;i++)icicle(tail,20,tip,17+i*5,tip-14+3*i,4,blue);
  for(const d of sides) {
    const leg=p.at(0,0,d),front=d===-1;
    const shoulder=(front?15:17)+d*x,v=y+(front?-7:0);
    leg.line(ink,15,shoulder,v,shoulder+4,-18,20,-6);
    leg.line('698da7',11,shoulder,v,shoulder+4,-18,20,-6);
    leg.line('a5c3ce',3,shoulder+4,v,shoulder+7,-18,23,-6);
    paw(p.at(d*20,-1),false,0);
  }
  back.oval(ink,1,-3,28,22);
  back.oval('6587a6',1,-4,26,20);
  back.oval('a4c7d4',0,-6,25,17);
  back.oval('dbe9e6',-4,-11,20,13);
  for(let i=6;i>=0;i--) {
    const u=-17+i*6,v=-21+(i-2)**2*.6;
    const r=8+open*9+change*6+3*flare-i%2*4+wave(3,i)*2+crest*(1-i*.1);
    icicle(back,u,v+6,u+8+7*trail(.13),v-r,7,blue);
    back.blade(u-6,v+6,u+11,v+12,7,'6d96ac',ice,snow);
  }
  // Ridges of guard hair follow the shoulder rather than the ground.
  for(let i=0;i<5;i++){
    const u=i*5-4,v=-17+i*2;
    back.blade(u,v,u+7,v+10+wave(3,i)*2,4,'6586a6','b6d4de',snow);
    back.line('edf6ef',1,u+4,v,u+7,v+4);
  }
  const haunch=back.at(13,4);
  haunch.oval('5b7e9d',0,0,13,14);
  haunch.oval('b6d2d9',-1,-2,12,13);
  haunch.oval('e7eee5',-3,-5,9,9);
  for(let i=0;i<3;i++)haunch.blade(0,-10+5*i,11,-3+6*i,4,'799db3','afcdd9',snow);
  const hock=12+heel,step=-Math.max(0,6*a.stride);
  p.line(ink,14,x+8,y+11,11,-14,hock+2,step-6);
  p.line('bad1dc',10,x+8,y+11,11,-14,hock+2,step-6);
  p.line(snow,3,x+4,y+10,8,-14,hock-2,step-6);
  paw(p.at(hock,step),true,0);
  const footX=-24+7*wind-11*snap+pawX;
  const footY=-2-15*wind+2*snap-4*(1-enter)+pawY+Math.min(0,6*a.stride);
  p.line(ink,17,x-8,y+1,x-10,y+16,footX,footY-7);
  p.line('8eafc2',13,x-8,y+1,x-10,y+16,footX,footY-7);
  p.line(ice,8,x-11,y+1,x-13,y+15,footX-2,footY-8);
  p.line(snow,3,x-14,y+1,x-16,y+15,footX-5,footY-8);
  paw(p.at(footX,footY),true,snap);

  const mane=back.at(-9,-9);
  for(let i=0;i<6;i++) {
    const u=13+wave(2.8,i)*2+trail(.16)*6,v=-19+i*7;
    mane.blade(-9,v*.5,u,v+i*1.6,10,'416084','a4c8d8',snow);
    mane.line('ebffff',1,-2,v*.5,u-5,v+i);
    if(i>2)icicle(mane,-4,v-3,u*.5,v+12+change*3,4,blue);
  }
  const face=back.at(-21+4*wind-4*snap+4*recoil+neck,-12-7*wind+5*snap+wave(2.5)*2+chin);
  for(const d of sides) {
    const ear=face.at(0,0,d);
    ear.poly(ink,1,-7,13,-23+6*(1-open),14,-6,9,0);
    ear.poly('c6e0e3',4,-7,12,-19+6*(1-open),12,-7,8,-2);
    ear.poly('456a8b',7,-8,11,-15+6*(1-open),10,-6);
  }
  const gape=4+9*wind+3*change+2*wave(3)-3*snap+jaw;
  if(change>.04) {
    for(let i=0;i<4;i++) {
      const u=-7+i*5,v=11+wave(3,i)+5*change;
      icicle(face,u,4,u+3,v+4*change,4,blue);
      face.line('dcfcff',1,u,6,u+2,v-2);
    }
  }
  face.poly(ink,-22,-2,3,-5,5,11,-17,11+gape,-23,7+gape);
  face.poly('255379',-20,1,0,-1,-2,9,-18,8+gape);
  face.poly(blue,-17,4,-1,0,-4,7,-16,7+gape);
  face.line('efffff',1,-12,7+gape,-4,4,0,1);
  face.poly(ink,-23,6+gape,1,5,4,11,-12,15+gape,-22,13+gape);
  face.poly('8fb6ca',-21,8+gape,0,7,1,10,-13,13+gape,-20,12+gape);
  face.line(snow,2,-20,10+gape,-13,11+gape,-6,9+gape*.6);
  for(let i=0;i<4;i++) {
    const u=-20+4*i;
    face.blade(u,8+gape*(1-i*.16),u-1,4+gape*(1-i*.16),2,'5f98b8',ice,snow);
  }
  face.oval(ink,0,-4,14,13);
  face.oval('accdd6',0,-5,13,11);
  face.oval('eff4ec',-2,-8,10,8);
  face.poly(ink,-24,-6,-9,-8,1,1,-7,6,-22,5);
  face.poly('c3dfe1',-22,-5,-10,-6,-1,1,-9,4,-21,3);
  face.line(snow,2,-21,-4,-12,-5,-6,-1);
  face.oval('202740',-22,-3,4,3);
  face.rect('809dbc',-24,-5,4,1);
  for(let i=0;i<3;i++) {
    const u=-18+i*5;
    face.blade(u,3,u-1,8+(i===0?4:0),3,'678ba7',ice,snow);
    face.rect('537591',u+1,0);
  }
  face.poly(ink,-12,-9,-3,-6,6,-10,2,-3,-7,-3);
  face.line(blue,2,-9,-7,-4,-5,0,-6);
  face.rect('ffffdc',-7,-7,2,3);
  face.line(snow,2,-10,-11,-3,-8,6,-12);
  for(let i=0;i<3;i++)face.blade(0,-5+i*4,14+i,1+i*6,6,'4e7c9c','b2d1db',snow);
  icicle(face,1,-11,4,-22-6*change,4,blue);
}

function basalt(p,w,h,light,hot) {
  p.poly(ink,-w,-h*.65,-w*.58,-h,w*.5,-h,w,-h*.5,w,h*.48,w*.55,h,-w*.54,h,-w,h*.43);
  p.poly('4c394b',-w+2,-h*.59,-w*.55,-h+2,w*.48,-h+2,w-2,-h*.45,w-2,h*.43,w*.48,h-2,-w*.5,h-2,-w+2,h*.39);
  p.poly('745361',-w+2,-h*.6,-w*.57,-h+2,w*.42,-h+2,w*.64,-h*.34,0,h*.57,-w+2,h*.3);
  p.poly(light,-w+2,-h*.58,-w*.53,-h+2,w*.47,-h+2,w*.25,-h*.52,-w*.52,-h*.28);
  p.poly('372e43',w*.7,-h*.3,w-2,-h*.45,w-2,h*.35,w*.44,h-2,0,h*.5);
  p.line('eeab70',1,-w*.7,-h*.62,-w*.45,-h+2,w*.24,-h+2);
  p.line(hot,1,-w*.6,h*.53,-w*.15,h*.78,w*.28,h*.6);
}

// Piston travel is measured from the shoulder. The inner plates move
// independently, exposing the furnace just before a vent or eruption.
function forge(a,near) {
  const {kind,wind:w,snap:s,trail,stride}=a;
  switch(kind) {
    case 'melee': return near?{reach:-15*w+16*s,raise:5*w-6*s,elbow:8*w}:{reach:9*w-10*s,raise:6*w};
    case 'rush': return {reach:near?9*w+9*s:-12*w,raise:near?15*w-11*s:-9*stride,elbow:9*s};
    case 'rain': return {reach:9*w-9*s,raise:-10*w-31*s,elbow:-7*w,fingers:4*s,vent:4*w};
    case 'wave': return {reach:-8*w+12*s,raise:19*w,elbow:8*s,vent:7*trail(.08)};
    case 'split': return {reach:11*w+6*s,raise:20*w-26*s,elbow:-8*s,fingers:4*trail(.1)};
    case 'bolt': return near?{reach:-14*w+13*s,raise:10*w-15*s,fingers:3*s}:{raise:8*w,reach:5*w,vent:9*w};
    case 'burst': return {reach:-17*w+8*s,raise:near?7*w-20*s:-12*w-17*s,vent:8*w+6*s,elbow:6*w};
    default: return {};
  }
}

// Offset the two shoulder masses and articulate the fingers separately.
// The upper ledge puts the titan close to the HUD; its arm winds outwards.
export function titan(p,a) {
  const {wave,enter,open,wind,snap,trail,change,flare,recoil}=a;
  const heat=mix('f26032','ffc451',change),hot=mix('ffa039','fff494',change);
  const x=4*wind-4*snap+3*recoil,y=-36+10*(1-enter)+wave(1.7)*1.3-3*wind+6*snap;
  const body=p.at(x,y);
  // Duck under the HUD only where a moving joint approaches the bar
  // and attack caption. Leave room for rounding at every joint.
  function ceiling(u,radius) {
    const edge=a.arenaX+1.3*(x+u)*a.facing-1.3*radius;
    return -82+20*limit((122-edge)/20);
  }
  for(const d of sides) {
    const leg=p.at(5*d*a.stride,-Math.max(0,4*d*a.stride),d);
    leg.line(ink,19,7+d*x,y+6,13,-16,14,-6);
    leg.line('5a4051',15,7+d*x,y+6,13,-16,14,-6);
    leg.line(heat,3,5+d*x,y+8,9,-13,14,-7);
    basalt(leg.at(14,-14),10,9,'956864',hot);
    basalt(leg.at(14,-6),13,6,'8a6056',heat);
    for(let i=0;i<3;i++)leg.line('2e273e',2,6+i*5,-5,4+i*5,-1);
    const s=body.at(0,0,d);
    for(let i=0;i<3;i++) {
      const u=11+i*6,roof=ceiling(d*u,6)-y;
      const v=Math.max(roof+5,-21+2*i-(i===0?15:8)*open-3*change+wave(2,i)*2);
      const chimney=s.at(u,v);
      chimney.poly(ink,-5,16,-5,-4,4,-2,4,19);
      chimney.poly('53394b',-3,15,-3,-2,2,-1,2,12);
      chimney.line(heat,2,-3,-2,2,-1);
      chimney.line('b17a62',1,-3,2,-3,9);
      if(change>.1 || wind>.1) {
        const h=(4+wave(6,i)*2)*(change+wind*.7);
        const bend=Math.max(0,roof-v+2+h);
        chimney.blade(0,1,wave(5,i)*2+bend,Math.max(roof-v,-2-h),4,'aa3932','ff6935',hot);
      }
    }
  }
  basalt(body,24,21,'a46c5c',heat);
  body.oval('2b2034',0,0,15,17);
  body.oval('b6302b',0,1,12,14);
  body.oval(heat,0,1,10+wave(4)*1.5,13);
  body.oval('7b2534',0,1,7,10);
  body.blade(0,11,3*wave(5),-11-3*wind,8,'df4426','ff982c',hot);
  body.blade(0,7,0,-4,4,'ff8434','fff381','fffbc4');
  for(const d of sides){
    const s=body.at(0,0,d);
    const near=d===-1;
    const {reach=0,raise=0,elbow=0,vent=0,fingers=0}=forge(a,near);
    for(let i=0;i<3;i++) {
      const v=-11+9*i+wave(2,i),u=4+i+change*4+3*wind+3*flare+vent;
      s.poly(ink,22,v-5,u,v,u+2,v+7,18,v+6);
      s.poly('80515a',20,v-3,u+2,v+1,u+3,v+5,16,v+4);
      s.line('c38260',1,20,v-3,u+2,v+1);
      s.line(hot,1,u+3,v+6,16,v+5);
    }
    const fistX=(near?34+4*open+5*wind+3*snap:32+3*wind)+reach;
    const fistY=Math.max(ceiling(d*fistX,16)+12-y,raise+5*d*a.stride+(near?13:17)+wave(2,d)*1.6-(near?28:11)*wind+(near?4:-5)*snap-3*flare);
    const palm=Math.min(-y-14,fistY-7*(1-enter));
    s.line(ink,17,16,-10,30+elbow,raise*.3,fistX,palm);
    s.line('613245',12,16,-10,30+elbow,raise*.3,fistX,palm);
    s.line(heat,6,16,-10,30+elbow,raise*.3,fistX,palm);
    s.line(hot,2,16,-10,30+elbow,raise*.3,fistX,palm);
    const shoulder=s.at(23,Math.max(ceiling(d*23,15)+14+6*change-y,-11+wave(2,d)*2-6*wind+5*trail(.13)));
    basalt(shoulder,14,13,'ae7463',heat);
    shoulder.line('38253b',4,-4,-8,1,-2,-3,5,5,9);
    shoulder.line(heat,2,-4,-8,1,-2,-3,5,5,9);
    shoulder.line(hot,1,0,-2,-3,5);
    shoulder.line('32223a',2,0,-1,6,-4,9,-2);
    shoulder.line(heat,1,0,-1,6,-4,9,-2);
    shoulder.line('d38b63',1,4,-7,8,-6,10,-4);
    if(change>.05) {
      const rise=(4+wave(4,d)*2)*change;
      shoulder.blade(3,-7,9,-13-rise,4,'2d233c','933e41','ff8943');
      shoulder.blade(8,-4,13,-10-rise,3,'2d233c','a94c39',hot);
    }
    const hand=s.at(fistX,palm);
    basalt(hand,near?13:11,10,'b1755d',heat);
    for(let i=0;i<3;i++) {
      const v=6+2*wave(2.5,i)-3*wind+2*trail(.06+i*.03);
      basalt(hand.at((i-1)*(7+fingers),v-fingers*2),4,6,'985f57',heat);
    }
    basalt(hand.at(-9,-2),5,6,'b67b60',hot);
  }
  const face=body.at(-3+3*recoil,Math.max(ceiling(-3,18)+16-y,-22-2*wind+4*snap+3*(1-open)));
  for(const d of sides) {
    const s=face.at(0,0,d);
    s.poly(ink,6,4,9,-10,17,-16,14,-3,10,3);
    s.poly('975656',7,2,10,-9,15,-12,12,-4);
    s.line(heat,1,11,-8,15,-12);
  }
  basalt(face,12,12,'bb8369',heat);
  face.poly(ink,-12,-4,-3,-1,11,-5,7,3,-3,5,-11,2);
  face.line(heat,3,-10,-1,-3,2,8,-2);
  face.line(hot,1,-10,-1,-3,2,8,-2);
  face.oval('fffdb9',-4,1,2,2);
  face.line('251c33',3,-8,6,-3,8,4,6);
  face.line(heat,1,-8,6,-3,8,4,6);
  face.line(hot,1,-3,-9,-1,-7,-4,-3);
  for(let i=0;i<3;i++)face.blade(-7+i*5,8,-6+i*5,15-i%2*2,3,ink,'835059','cd7956');
}
