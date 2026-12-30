import { mix } from './art.js';

const ink='211b30',sides=[-1,1];
const {abs,cos,sin,PI}=Math;

function bough(p,width,...path) {
  p.line('2a202a',width,...path);
  p.line('704136',width-2,...path);
  p.line('ae6441',width-5,...path);
  for(let i=1;i<path.length;i+=2)path[i]-=1;
  p.line('dda056',1,...path);
}

function leaves(p,x,y,hue,bend) {
  const a=p.at(x,y);
  a.blade(-2,1,6,-9+bend,4,'2b3831',hue,'dce078');
  a.blade(-3,2,10,-2+bend,4,'293834','5b8943',hue);
  a.blade(-2,2,-7,-6,4,'243833','56773f',hue);
  a.line('34462f',2,-4,2,1,3,5,1);
}

// An old pollarded oak. The crooked right arm bears its crown while the
// other pulls new roots through the ground, knuckles first.
export function roots(p,a) {
  const {wave,wind,snap,open,enter,recoil,change,flare,trail}=a;
  const moss=mix('9abc4c','ee9237',change),sap=mix('b3f67b','fff492',change);
  // Lead the punch with one shoulder. A charge walks the outer roots,
  // while magic works up from the roots or down from the crown.
  const punch=a.kind==='melee'?snap-wind:0;
  const step=a.stride;
  const stamp=a.kind==='wave'?snap-wind:0;
  const shake=a.kind==='rain'?wind-snap+trail(.13)*sin(a.progress*PI*5):0;
  const fence=a.kind==='split'?wind-trail(.14):0;
  const aim=a.kind==='bolt'?wind-snap:0;
  const cleave=a.kind==='burst'?snap-wind:0;
  const x=3*wind-5*snap+5*recoil-4*punch+3*aim;
  const y=Math.min(-32,-44+10*(1-enter)+wave(2)*1.6-5*wind+8*snap-4*flare+4*stamp-3*abs(step));
  const chest=p.at(x,y);
  for(const d of sides) {
    const r=p.at(0,0,d);
    for(let i=0;i<3;i++) {
      const tread=i===2?step*d:0;
      const ox=10+i*8+5*tread+3*cleave, arch=-8-i*3+4*trail(.1+i*.04)-5*abs(tread)+2*stamp;
      const foot=-3-7*Math.max(0,tread);
      bough(r,11-i,5+d*x,y+6,7+i*3,arch-6,ox,arch,ox+6,foot);
      r.poly('482d30',ox-3,-4,ox,-10,ox+7,foot-2,ox+15,foot+3,ox-4,foot+3);
      r.line('c98348',2,ox-1,-7,ox+6,foot,ox+10,foot+1);
      r.line(moss,1,ox+1,-9,ox+5,-6);
    }
    const branch=chest.at(0,0,d);
    const spread=17+10*open+4*change+4*shake*d-6*fence+3*cleave;
    const top=Math.max(-91-y+14,-12-11*open-3*wave(2,d)-4*flare+5*d*shake+3*d*punch);
    bough(branch,8,7,-2,18,-11,spread,top,spread-2,top-8);
    bough(branch,6,spread-2,top+2,spread+9,top-1,spread+13,top-7);
    leaves(branch,spread+10,top-6,moss,wave(3,d)*2);
    leaves(branch,spread-3,top-8,moss,wave(3,d+1)*2);
    if(abs(shake)>.04) {
      const u=spread+8+shake*3,v=top+4+5*abs(shake);
      branch.line('5c392e',2,spread+8,top-5,u,v);
      branch.oval(ink,u,v,4,5);
      branch.oval('dd863d',u,v,3,4);
      branch.line(moss,2,u-3,v-2,u+3,v-2);
      branch.rect('fff298',u-1,v,1,2);
    }
    for(let i=0;i<3;i++) {
      const u=spread+2+i*3,v=top+7+i%2*4+2*wave(2,i);
      branch.line('415336',1,u,top,u+wave(2,i)*2,v);
      branch.oval(i===1?sap:moss,u+wave(2,i)*2,v,1,2);
    }
  }

  chest.poly(ink,-20,-12,11,-20,22,-10,14,13,18,28,3,35,-16,31,-12,12);
  chest.poly('633634',-17,-11,12,-17,19,-9,12,12,14,28,-9,30,-10,12);
  for(const d of sides) {
    const s=chest.at(0,0,d);
    s.poly('9f5636',2,-3,13,-12,16,-7,8,12,12,27,6,24,3,9);
    s.line('d8924b',2,14,-9,12,1,6,11,10,23);
    s.line('442932',2,11,-6,5,5,3,16,7,27);
    s.line('e5af62',1,10,6,13,10,13,16);
    const near=d===-1;
    const arm=near || a.both;
    const elbow=23+6*wind+4*d*step-6*d*punch+5*fence;
    const wrist=Math.min(56-d*x,29+7*wind+6*snap+(arm?a.reach:0)+4*cleave-5*d*shake);
    const v=Math.min(-y-15,(arm?a.lift:0)+(near?20:-3)-(near?30:12)*wind+
      (near?6:16)*snap+wave(2.4,d)*2+6*d*punch+8*stamp+8*d*fence-9*aim-6*shake);
    bough(s,14,12,-6,elbow,(near?3:7)+7*d*step-8*fence-6*aim,wrist,v);
    const palm=s.at(wrist,v);
    palm.poly(ink,-6,-8,6,-7,10,2,5,9,-6,7,-9,-2);
    palm.poly('9e5739',-5,-7,5,-5,8,2,3,7,-5,5,-7,-2);
    palm.line('e5a15a',2,-4,-4,2,-5,6,0);
    // Concentric knots on the end grain light up as the fist closes.
    palm.oval('633330',0,0,4,3);
    palm.oval('db9750',0,0,3,2);
    palm.oval(wind>.6?sap:'633330',1,0,1,2);
    palm.line('542d2c',1,-3,2,-5,4,-6,3);
    if(near && abs(aim)>.02)palm.blade(3,0,5+6*abs(aim),-3,4,ink,'d18a3d',sap);
    for(let i=0;i<3;i++) {
      const finger=i*5-5,len=7+3*(i%2)-3*trail(.08)-4*abs(punch)+3*fence;
      palm.line('38232c',5,finger,3,finger+i-1,len,finger-2,len+3);
      palm.line('c87d42',2,finger,3,finger+i-1,len,finger-2,len+3);
    }
    leaves(s,18,-8+wave(2,d),moss,wave(2,d));
    leaves(s,12,22,moss,wave(2,d));
  }
  if(change>.05)for(const side of sides){
    const bark=chest.at(0,0,side);
    bark.line('ed8a38',2,1,13,9,8,8,4,14,1);
    bark.line(sap,1,2,13,9,8,8,4,14,1);
    bark.line('f7c54a',1,6,17,10,19,12,16);
  }
  chest.oval('37212d',0,12,6+2*change,10);
  chest.oval('e28134',0,11,4+change,8);
  chest.oval('59302f',1,12,3,6);
  chest.blade(0,18,-1,6-3*wind,4,'774632',moss,sap);
  for(let i=-2;i<=2;i++) {
    const u=i*4;
    chest.blade(u,-6,u-2+wave(3,i)*2,11-abs(i)*3+4*trail(.1),4,'512f2b','936044','c59654');
  }
  const neck=Math.max(-65-y,-14+5*(1-open)+wave(2,.6)-wind*2+4*snap+3*shake);
  const head=chest.at(-4+recoil*3+3*aim-3*step,neck);
  for(const d of sides) {
    const h=head.at(0,0,d);
    bough(h,6,6,-7,13,-15,12,-19-open*4-4*change);
    h.line('e7b35a',2,13,-15,19,-18,20,-23);
    leaves(h,10,-14,moss,wave(3,d));
  }
  head.poly(ink,-15,-9,-4,-15,10,-13,16,-5,12,6,-2,15,-13,7);
  head.poly('915138',-13,-8,-3,-13,9,-11,14,-4,10,5,-3,13,-11,5);
  head.poly('d69754',-11,-7,-4,-11,7,-10,1,-6,-3,4);
  head.poly('562f30',-12,2,-3,5,11,0,9,5,-3,10,-11,5);
  for(const d of sides) {
    const h=head.at(-2,0,d);
    h.poly(ink,1,0,11,-5,9,2,4,4);
    h.line(sap,2,3,1,8,-1);
    h.rect('ffffcb',5,0,2,2);
    h.line('e6b461',2,1,-2,7,-6,12,-7);
    h.blade(8,4,5,12+change*4,3,'58322c','b9804a','e6b661');
  }
  head.line('321e28',2,-8,6,-3,8,4,5);
  head.line(sap,1,-5,6,-2,7,2,5);
  head.blade(-2,-5,-4,5,3,'572f2c','ba7441','edb76b');
  if(change>0)head.blade(-2,-9,-2,-10-11*change,3,'774431','ed7434','ffed81');
}

function cap(p,r,h,a,small=false) {
  const hue=mix('8751b7','cf386f',a.change);
  p.oval(ink,0,0,r,7);
  p.oval('8e477f',0,0,r-2,6);
  for(let i=-6;i<=6;i++)p.line(i%2?'f6acbb':'c97ba3',1,i,5,r*i/7,-3);
  const top=p.at(0,-h*.44);
  top.oval(ink,0,0,r,h*.64);
  top.oval('542e70',0,0,r-2,h*.64-1);
  top.oval(hue,-2,-1,r-5,h*.58);
  top.oval(mix('c174ca','f67593',a.change),-r*.17,-h*.2,r*.57,h*.37);
  top.oval('f8b1cc',-r*.28,-h*.33,r*.29,h*.16);
  if(!small) {
    for(const d of sides) {
      const s=top.at(0,0,d);
      s.poly('6d377e',6,-h*.43,17,-h*.38,r-3,1,r-7,5,16,0);
      s.line('f890be',1,10,-h*.42,20,-h*.21,r-5,2);
      for(const [x,y,w] of [[.65,-.11,3],[.83,.02,2],[.45,.08,2],[.33,-.29,3]]) {
        s.oval('914375',x*r,y*h+1,w+1,w);
        s.oval('ffddbd',x*r,y*h,w,w-1);
        s.rect('fff8ce',x*r-1,y*h-1,2);
      }
    }
    top.blade(0,h*.19,0,-h*.33,6,'6d366b','fff1b9','fffad9');
    top.blade(0,h*.12,0,-h*.22,3,'702967','de487e','fa93b4');
  }
  for(let i=-4;i<=4;i++){
    const x=i*r/5,y=1-abs(i)*.88;
    p.oval('53275f',x,y,r/8,3);
    p.oval(i%2?'e979ac':'ffadbd',x,y-1,r/8,2);
    p.line('ffe5be',1,x-r/12,y,x,y+1,x+r/12,y);
  }
}

// A bell that inhales, folds its veil around the face, then opens all at
// once. The underside and tendrils follow the bell with different inertia.
export function spores(p,a) {
  const {wave,wind,snap,change,open,enter,recoil,trail,flare}=a;
  // The veil drags behind the hand, the bell breathes before a jump.
  const slap=a.kind==='melee'?snap-wind:0;
  const leap=a.kind==='rush'?sin(PI*a.progress)*snap:0;
  const thread=a.kind==='wave'?wind-snap:0;
  const shower=a.kind==='rain'?snap-wind:0;
  const twins=a.kind==='split'?wind+snap:0;
  const spit=a.kind==='bolt'?snap-wind:0;
  const puff=a.kind==='burst'?wind-snap:0;
  const y=-43+wave(2.6)*3+15*(1-enter)-7*wind+7*snap-3*flare-9*leap+3*thread;
  const body=p.at(wave(1.8)*2+4*recoil-6*slap+4*spit,y);
  for(let i=-4;i<=4;i++){
    const u=i*4,tip=u*(1.45-.19*puff)+wave(2.8,i*.7)*4+5*(1-enter)*Math.sign(i)+8*slap+13*leap;
    const v=Math.min(-y-3,33-abs(i)*2+wave(3,i)*3-5*trail(.16)+6*wind+
      7*thread*sin(i+a.progress*PI*2)-7*leap+5*shower);
    for(const [col,w] of [[ink,5],['905892',3],['e09abe',1]]) {
      body.line(col,w,u,4,u*1.4,15,tip-2,23,tip,v);
    }
    body.oval('ffd9ab',tip,v,1,2);
  }
  for(const d of sides) {
    const s=body.at(0,0,d);
    const arm=d<0 || a.both;
    const u=11+15*open-9*wind+6*snap+(arm?a.reach:0)-5*d*slap+4*twins;
    const v=8-9*wind+wave(3,d)*4+6*trail(.12)+(arm?a.lift:0)+7*d*a.stride+5*d*slap-10*twins;
    if(twins>.04)cap(s.at(u,v-5),4+6*twins,4+7*twins,a,true);
    s.line(ink,6,5,-5,15,7,u,v);
    s.line('ecc7cf',3,5,-5,15,7,u,v);
    s.oval('fff2d8',u,v,3,4);
    for(let i=-1;i<=1;i++)s.line('fee1da',1,u+2*i,v,u+3*i+3,v-5);
    s.poly('693c82',8,-14,18,-10,17,2,22,16+wave(2,d)*3,10,11);
    s.line('c78bc3',2,13,-10,15,3,21,14);
    for(let i=0;i<3;i++) {
      const x=20+i*5,h=4+i*3+wave(3,i+d)*2;
      s.line('fba7bc',1,x,-16,x-1,-16+h);
      s.oval('ffe7bd',x-1,-16+h,1,1);
    }
  }
  body.poly(ink,-9,-14,9,-14,8,4,19,15,8,23,0,26,-12,22,-19,15,-7,4);
  body.poly('965798',-7,-12,7,-12,6,4,17,15,5,22,-9,20,-16,15,-5,5);
  for(let i=-2;i<=2;i++) {
    const v=22-abs(i)*3+3*trail(.09*abs(i));
    body.blade(i*2,0,i*8+wave(3,i)*2,v,6,'633576','c379aa','f8c5cb');
  }
  body.line('ffe5ba',2,-10,-4,-6,1,0,5,6,1,10,-4);
  body.blade(0,3,0,14,4,'562859','e14386','fff8be');
  const face=body.at(-1,-8+recoil*3);
  face.oval('ffddcb',0,0,10,11);
  face.oval('42274f',0,-1,9,9);
  for(const d of sides){
    const s=face.at(0,0,d);
    s.line('f995b1',2,2,0,6,-2);
    s.rect('fff9be',3,0,2,2+2*wind);
    s.line('ffc6be',1,6,2,5,5);
    s.blade(10,-6,12+4*snap,10+wave(3,d)*2,4,'835486','e4afcf','ffe3cd');
  }
  face.rect('f2aac6',-1,5,3);
  if(abs(spit)>.02) {
    face.oval('702454',-3,5,2+4*abs(spit),2+3*abs(spit));
    face.oval('fff4c4',-4,5,1+2*abs(spit),2);
  }
  const pivot=Math.max(-66-y,-13+wave(2,.9)*2+3*recoil+3*slap-3*shower);
  const hat=body.at(-a.reach*.45+4*slap+5*leap,pivot);
  const radius=17+17*open-6*wind+5*snap+2*change+a.lift*.26+5*shower-5*puff+3*leap;
  const height=Math.min((102+y+pivot)/1.08,15+10*open+5*wind-7*snap-4*shower+5*puff-4*leap);
  if(change>.05) {
    for(const d of sides) {
      const side=hat.at(0,0,d),v=-8-(13+wave(3,d)*3)*change;
      side.line('f3a8b8',3,14,-9,21,v);
      cap(side.at(21,v),6+5*change,7+3*change,a,true);
    }
  }
  cap(hat,radius,height,a);
  // Pearl chains are suspended from the scallops, with a travelling glint.
  for(const d of sides) {
    const h=hat.at(0,0,d);
    for(let i=0;i<7;i++) {
      const u=radius*(.30+.092*i),v=1+sin(PI*i/6)*(5+wave(3,d)*2)-i*.65;
      h.oval('803d76',u,v,1,2);
      h.oval(wave(4,-i*.6)>.72?'fff9d4':'ffb8c1',u,v,1,1);
    }
  }
}

function vine(p,x,y,u,v,k,l) {
  p.line('192938',7,x,y,u,v,k,l);
  p.line('346042',5,x,y,u,v,k,l);
  p.line('87b046',2,x-1,y,u-1,v,k-1,l);
  p.line('dde676',1,x-2,y,u-2,v,k-2,l);
}

// A split jungle orchid. Petal whorls rotate in opposition, the ribs draw
// apart around a double-beating heart and the upper tendrils lash down.
export function heart(p,a) {
  const {wave,wind,snap,change,open,enter,recoil,trail,flare}=a;
  const beat=Math.max(0,wave(5.4))**3+.45*Math.max(0,wave(5.4,-1.55))**6;
  const whip=a.kind==='melee'?snap-wind:0;
  const hook=a.kind==='rush'?wind-snap:0;
  const crawl=a.kind==='wave'?wind-trail(.12):0;
  const poison=a.kind==='rain'?snap-wind:0;
  const jaws=a.kind==='split'?wind-snap:0;
  const dart=a.kind==='bolt'?wind-snap:0;
  const bloom=a.kind==='burst'?snap-wind:0;
  const x=wave(1.7)*2+recoil*4-5*whip+4*hook,y=-42+20*(1-enter)-4*wind+4*snap-2*beat+3*crawl;
  const core=p.at(x,y);
  for(const d of sides) {
    const s=p.at(0,0,d);
    for(let i=0;i<2;i++) {
      const u=12+i*11+wave(2,d+i)*2+7*crawl*sin(i+d+a.progress*PI*2);
      vine(s,x*d,y+4,6+i*9,-16+i*6,u,-3);
      s.line('5e913e',3,u,-3,u+8,-1);
      leaves(s,u,-4,'a6ce51',wave(3,i));
    }
    const side=core.at(0,0,d);
    const arm=d<0 || a.both;
    const elbow=26+wave(2,d)*3+(arm?a.reach:0)+5*d*a.stride+3*jaws;
    const v=-11-10*wind+15*trail(.12)+wave(2,d)*5+(arm?a.lift:0)+5*poison-8*jaws-7*d*whip;
    const tip=elbow+17-6*hook+(arm?4*whip:0);
    vine(side,8,3,elbow,4+11*d*whip+8*crawl,elbow+5,v);
    vine(side,elbow+5,v,elbow+13,v-4+6*hook,tip,v+2);
    side.blade(tip,v,tip-4-7*jaws,v+11-6*hook,4,'373539','ed715b','ffcc7b');
    side.blade(elbow+6,v+5,elbow+13,v+9,4,'2e3930','84a83e','cfde56');
    leaves(side,elbow,3,'a8c541',wave(2,d));
  }
  const pink=mix('e76562','fd4598',change);
  for(let layer=0;layer<2;layer++)for(let i=0;i<10;i++) {
    const angle=i*PI/5+layer*.31+wave(2+layer*.5)*.06+.14*wind-.2*trail(.09)+(layer?1:-1)*.43*bloom;
    const r=16+open*(16-layer*5)-5*wind+4*snap+4*flare+wave(3,i)*1.7+
      (i%2?5:1)*bloom+4*dart*cos(angle)+4*poison*sin(angle);
    const u=cos(angle)*r,v=Math.min(sin(angle)*r,-y*1.08);
    const upper=sin(angle)<-.2;
    core.blade(0,0,u,v*(upper?1.23:.84),layer?7:9,ink,
      layer?pink:'347046',layer?'ffb376':'a4bd43');
    if(layer) {
      core.line('993954',1,u*.37,v*.37,u*.69,v*(upper ? .87 : .58));
      core.oval('fff195',u*.79,v*(upper ? .94 : .65),1,1);
      // Pollen sits on the inner lip and sways with the opening petals.
      if(change>.05){
        const tip=1+.14*change+.08*wave(3,i);
        const rx=u*tip,ry=v*tip*(upper?1.21:.85);
        core.line('fdb361',1,u*.7,v*(upper ? .85 : .56),rx,ry);
        core.oval('962944',rx,ry,2,2);
        core.oval('fff397',rx,ry-1,1,1);
      }
    }
  }
  core.oval(ink,0,0,19,22);
  core.oval('452239',0,0,17,20);
  const w=12+beat*2+change*2+2*wind;
  for(const d of sides) {
    const s=core.at(0,0,d);
    s.oval('ad2950',6,-5,w-6,10);
    s.oval(pink,6,-7,w-7,7);
    s.poly('bd2955',0,-4,w,-6,w-1,4,0,18);
    s.poly('f65767',0,-5,w-2,-6,w-3,3,0,15);
    s.line('ffac78',2,2,-8,5,-12,9,-10);
    for(let i=0;i<3;i++) {
      const u=14-i*2+change*3+3*snap+6*jaws;
      s.blade(19-i*2,-5+6*i,u-6,8+5*i,5,'273732','518d45','c4d35f');
    }
    s.line('601f40',3,2,-2,9,-5);
    s.line('fff194',2,3,-2,7,-4);
    s.rect('fffbd8',4,-3,2,2);
  }
  core.blade(0,14,0,1-4*beat,4,'941741','ff984f','fff799');
  core.blade(0,-7,0,-23-4*change,5,'293d2f','759c37','e5e868');
  core.oval('fff9a2',0,-14,1,2);
  if(abs(dart)>.03)core.blade(-6,4,-12-18*abs(dart),6-4*dart,5,ink,pink,'fff799');
  if(abs(poison)>.03)for(const d of sides){
    const stalk=core.at(0,0,d);
    stalk.line('9fb832',2,8,-11,14,-20,11,-26-5*poison);
    stalk.oval('c2ea43',11,-26-5*poison,3,3+abs(poison)*2);
    stalk.rect('fffba1',10,-28-5*poison,2,2);
  }
}
