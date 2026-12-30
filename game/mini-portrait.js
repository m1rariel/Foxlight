// Local coordinates: soles at y=35, projectile socket (17,17). Only the
// encounter owns world travel, facing and the dangerous portion of each tell.
import { surface, limit, sin, cos, TAU, round, mix, c } from './art.js';
import { miniBossTimings } from './mini-boss.js';

const ink='19172c', ivory='fff1cc', snow='f5ffff';
function ease(x) {
  const t=limit(x);
  return t*t*(3-2*t);
}

// The four clips share end keys. The limb follow-through starts at the end of
// the stroke, before the rest of the body regains its neutral stance.
function motion(m,now) {
  const span=miniBossTimings(m.biome,m.attack,m.read?.turn);
  const phase=Object.hasOwn(span,m.phase)?m.phase:'idle';
  const time=Number.isFinite(m.time)?m.time:0;
  const t=limit(time/span[phase]);
  const warn=phase==='warning', live=phase==='attack', rest=phase==='recover';
  const release=ease(t/Math.min(.46,.105/span.attack));
  // A small preparatory shift starts on the last idle beat, so the
  // warning is already readable on its very first frame.
  const tuck=warn ? .28+.72*ease(t/.92):live?1-release:rest?0:.28*ease((t-.76)/.24);
  const accent=m.attack?.signature;
  const drive=live?release*(accent?1-.62*ease((t-.35)/.65):1):rest?(accent ? .38 : 1)*(1-ease(t/.43)):0;
  const sag=rest?sin(Math.PI*ease(t/.87)):0;
  const beat=live?sin(Math.PI*t):0;
  const cycle=(phase==='idle'?0:warn?1:live?2:3)+t+(accent && live?ease(t):0);
  const age=now-m.hitAt;
  const hurt=age>=0 && age<.16?sin(Math.PI*ease(age/.16)):0;
  return {t,live,rest,tuck,drive,sag,beat,hurt,wave:m.read?.walking ? m.read.stride*TAU/30 : cycle*TAU,
    blink:phase==='idle' && t>.73 && t<.86 || hurt>.55};
}

// A one-pixel silhouette around the assembled figure keeps the interior
// seams coloured and allows thin antennae, feather tips and claws.
function silhouette(b) {
  const edge=c('16172a'),a=b.data;
  for(let i=0;i<a.length;i++) {
    if(a[i]===0 || a[i]===edge) continue;
    if(i%35 && !a[i-1]) a[i-1]=edge;
    if(i%35<34 && !a[i+1]) a[i+1]=edge;
    if(i>=35 && !a[i-35]) a[i-35]=edge;
    if(i<a.length-35 && !a[i+35]) a[i+35]=edge;
  }
}

function jewel(b,x,y,r,shade,mid,light) {
  b.poly(shade,x-r,y,x,y-r,x+r,y,x,y+r+1);
  b.poly(mid,x-r,y,x,y-r,x+1,y,x,y+r);
  b.line(x-r+1,y,x,y-r+1,light);
  b.p(x,y,snow);
}

function boar(b,{tuck,drive,sag,hurt,wave,blink},m,scale) {
  // The ground dash is sampled by distance. Each planted hoof travels
  // backwards eight pixels over the supporting half of a sixteen-pixel gait.
  const run=Math.abs(m.x-(m.attack?.startX??m.x))/(16*scale);
  const bounce=drive*sin(run*TAU);
  const y=round(20+3*tuck+drive+2*sag+sin(wave)-bounce-hurt);
  const x=Math.max(12,round(14-2*tuck+drive-2*hurt));
  function hoof(front,near) {
    const z=run+(front ? .45:0)+(near?0:.5),step=z-Math.floor(z);
    const offset=step<.5?4-16*step:16*step-12;
    const foot=Math.max(3,round((front?22:8)+(near?1:-3)+drive*offset));
    const heel=round((near?34:32)-drive*5*Math.max(0,-sin(z*TAU)));
    const hip=x+(front?6:-6),knee=round((foot+hip)/2)+(front?-2:2);
    b.line(hip,y+3,knee,y+8,ink,5);
    b.line(knee,y+8,foot,heel-1,ink,4);
    b.line(hip,y+3,knee,y+8,near?'914132':'542b37',3);
    b.line(knee,y+8,foot,heel-2,near?'cf7542':'834339',2);
    b.r(foot-1,heel-1,4,2,ink);b.r(foot,heel-1,2,1,'be8d68');
  }
  hoof(false,false);hoof(true,false);
  b.line(x-9,y+2,2,y-2,'944934',2);
  b.line(2,y-2,4,y-5+2*sin(wave),'edac66',2);
  b.oval(x,y+1,11,7,'58303a');
  b.oval(x-1,y,10,6,'a84932');
  b.oval(x-3,y-1,7,4,'d66e37');
  hoof(false,true);hoof(true,true);
  // Shoulder ruff in three overlapping layers, with pale sun stripes.
  for(let i=0;i<5;i++) {
    const u=x-7+i*4,v=y-Math.min(5,i*2);
    const tip=Math.max(1,u-4-round(drive*2)),top=v-5-round(1.5*sin(i*.9+wave)-tuck);
    b.poly('59283a',u-3,v+4,tip,top,u+4,v-1,u+3,v+6);
    b.poly('a9412c',u-2,v+1,tip+1,top+1,u+3,v-1,u+2,v+3);
    b.line(tip+1,top+1,u+2,v-2,'ffaf4f');
    b.line(u-1,v+1,u,v+3,'e16a31');
  }
  for(let i=0;i<3;i++)b.line(x-8+i*3,y-1,x-7+i*3,y+1-i%2,'ffb861');
  const u=x+8,v=y+round(2*tuck+drive+sag);
  b.poly('542337',u-5,v-4,u-7,v-11+3*tuck,u,v-7,u+1,v-3);
  b.line(u-5,v-8+2*tuck,u-3,v-5,'f08c64',2);
  b.poly('743137',u-4,v-5,u+3,v-6,u+9,v+2,u+7,v+6,u-2,v+5,u-6,v+1);
  b.poly('c45d31',u-4,v-5,u+2,v-5,u+7,v+1,u+1,v,u-3,v+3);
  b.line(u-3,v-5,u+2,v-4,'ffbc5d',2);
  b.line(u-1,v-2,u+4,v,ink,3);
  if(!blink)b.r(u+1,v-2,3,2,'ffb326');
  if(!blink)b.p(u+2,v-2,snow);
  b.r(u+6,v+1,4,4,'4e2735');b.r(u+6,v+1,4,1,'dc8571');b.p(u+8,v+3,ink);
  b.poly('d6a477',u-2,v+2,u+2,v+4,u+8,v-2,u+6,v+4,u+2,v+6);
  b.line(u+2,v+4,u+8,v-2,ivory);b.line(u+3,v+4,u+6,v+2,ivory);
  b.line(u-6,v-2,u-4,v+4,'412536',2);
  jewel(b,u-4,v+3,2,'90502e','ffbc45',ivory);
}

function mushroom(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const puff=drive*(1+.35*sin(wave*3)*beat);
  const x=17+round(1.5*sin(wave)-1.5*hurt),y=round(15+3*tuck-1.6*puff+3*sag+cos(wave));
  const r=Math.min(x-1,round(12-2*tuck+2*puff));
  // Curled mycelial feet stay rooted as the bell inflates.
  for(let i=0;i<5;i++) {
    const u=5+i*6,v=i%2?33:32,k=round(u+2*cos(i+wave));
    b.line(x,24,k,29,'452d59',5);b.line(k,29,u,v,'452d59',4);
    b.line(x,24,k,29,'ac649d',3);b.line(k,29,u,v,'f3afc7',2);
    b.r(u-1,v,3,1,'ffe4cc');
  }
  b.poly('804573',x-6,y+3,x+7,y+3,22,28,25,31,11,30,13,25);
  b.poly('d78bb0',x-5,y+3,x+4,y+3,20,26,22,29,13,28);
  b.line(x-3,y+6,15,27,'ffcebc',3);
  // Scalloped veil and dangling, luminous droplets.
  for(let i=-2;i<=2;i++) {
    const u=x+i*5,v=y+8+round(2*sin(wave+i));
    b.line(x+i*4,y+2,u,v,'874470',2);
    b.oval(u,v,1,2,'62dbbc');b.p(u,v-1,snow);
  }
  b.oval(x,y+1,r,5,'502552');
  for(let i=-5;i<=5;i++) {
    const u=x+i*(r-1)/5;
    b.line(x+i,y+5,u,y+1,i%2?'ec87a2':'ae467c',2);
    b.p(u,y+2,'ffd8a7');
  }
  b.poly('76205b',x-r,y+2,x-r+2,y-5,x-5,y-10,x+3,y-11,x+r-3,y-6,x+r,y+2);
  b.oval(x-1,y-4,r-3,6,'bc3475');
  b.oval(x-3,y-6,5,3,'eb5a83');
  b.line(x-6,y-9,x,y-10,'ffb899');
  for(let i=-3;i<=3;i++) {
    const u=x+i*(r-2)/3,v=y-round(1.5*cos(i*2));
    b.oval(u,v,2,2,'852663');b.line(u-1,v+1,u+1,v+1,'f88594');
  }
  for(const [dx,dy,size] of [[-8,-4,2],[-2,-7,2],[6,-5,2],[2,-3,1],[10,-2,1],[-5,-2,1]]) {
    const u=x+dx*r/14;
    b.oval(u,y+dy,size,size,'6c306b');b.oval(u,y+dy-1,size,1,'76e4bc');
    b.p(u-1,y+dy-1,snow);
  }
  const face=y+7;
  b.oval(x,face,6,3,'412346');
  for(const d of [-1,1]) {
    b.oval(x+d*3,face,1,blink?0:1,'79ffe2');
    if(!blink)b.p(x+d*3,face-1,snow);
  }
  b.oval(x,face+2,1,round(puff),ink);b.p(x,face+2,'ff9fa9');
}

function sandworm(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const drop=round(tuck*20-4*drive+4*sag+sin(wave));
  // The tapering tail curls towards the viewer. Each chitin ring overlaps
  // the one below, exposing a turquoise seam on the stretching side.
  for(let i=0;i<=7;i++) {
    const u=Math.max(1+Math.min(7,2+i),round(5+i*2+4*cos(wave+i*.66)-2*hurt));
    const v=round(31-i*2.2+drop*i/7),r=Math.min(7,2+i);
    b.oval(u,v,r,3,'4e2534');
    b.oval(u,v-1,r-1,2,'ac4931');
    b.line(u-r+1,v-1,u-1,v+1,'e49345',2);
    b.line(u-r+2,v-2,u,v,'ffe09a');
    b.r(u+2,v,2,1,'46c8bd');
  }
  const x=round(19+3*cos(wave+4.62)-2*hurt),y=15+drop;
  const open=round(3*drive+beat);
  for(const d of [-1,1]) {
    b.poly('893e36',x-6,y,x-11,y+d*8,x-3,y+d*6,x+2,y+d*3);
    b.line(x-10,y+d*7,x-2,y+d*4,'e49743',2);
    b.line(x-8,y+d*6,x-6,y+d*5,ivory);
    b.poly('754036',x+2,y+d,x+8,y+d*(5+open),x+11,y+d*open,x+8,y+d*2,x+4,y);
    b.line(x+7,y+d*(4+open),x+10,y+d*open,'ffdf9b',2);
    b.line(x+8,y+d*(3+open),x+11,y+d*open,ivory);
  }
  b.oval(x,y,7,6,'572536');b.oval(x-1,y-1,6,5,'c66832');
  b.poly('fabb56',x-7,y-2,x-3,y-7,x+4,y-6,x+7,y-3,x,y-2,x-5,y+2);
  b.line(x-5,y-3,x-2,y-6,ivory);b.r(x-2,y-6,5,1,ivory);
  b.line(x-5,y+1,x+4,y-2,ink,3);
  if(!blink)b.r(x+1,y-2,3,2,'65ffdb');
  b.line(x-3,y+2,x+2,y+4,'eba23f',2);
  jewel(b,x-4,y-2,2,'753139','2bb6ac',snow);
  for(let i=0;i<6;i++) {
    const u=4+i*5,v=33-round(tuck*(2+sin(wave+i)));
    b.oval(u,v,3,1,'aa5d3c');b.line(u-1,v-1,u+2,v-1,'efb359');b.p(u,v-2,ivory);
  }
}

function ice(b,x,y,u,v,w) {
  const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1;
  const a=x+dx*.35,h=y+dy*.35,n=dy*w/len,k=-dx*w/len;
  b.poly('36428a',x,y,a+n,h+k,u,v,a-n,h-k);
  b.poly('659bea',x,y,a+n,h+k,u,v);
  b.poly('aeedff',a+n,h+k,u,v,a,h);
  b.line(a+n,h+k,u,v,snow);b.line(a,h,x,y,'89e9fc');
}
function glacier(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const x=17-round(hurt+drive),y=round(17+2*tuck+3*sag+sin(wave));
  for(const d of [-1,1]) {
    const foot=17+d*8;
    b.line(x+d*5,y+6,foot,31,'283062',7);
    b.poly('4771b2',foot-4,34,foot-2,28,foot+2,28,foot+5,34);
    for(let i=-1;i<=1;i++)b.line(foot+i*3,32,foot+i*3+1,34,'bcf3fa',2);
    const arm=x+d*(9+drive-2*tuck),elbow=y+4+3*tuck-5*drive;
    b.line(x+d*5,y,arm,elbow,'2e396c',6);
    b.oval(arm,elbow,4,4,'497cbe');
    for(let i=0;i<3;i++) {
      ice(b,arm+d*(i-1),elbow+2,arm+d*(i-1)*2,Math.min(34,elbow+7+i%2),2);
      ice(b,x+d*6,y+5,x+d*(5+3.5*i),y-10+3*i-4*tuck+sin(wave+i),4);
    }
  }
  b.oval(x,y+4,8,8,'273467');
  for(let i=0;i<3;i++) {
    const v=y+10-i*3;
    b.poly(i%2?'5785bd':'749ddd',x-6,v-3,x,v,x+6,v-3,x+5,v,x,v+3,x-5,v);
    b.line(x-5,v-3,x,v,'a8e7f8');
  }
  ice(b,x,y-1,x-1,Math.max(1,y-14-tuck*3),5);
  b.poly('93d4f1',x-8,y-3,x-4,y-8,x+2,y-5,x+8,y-8,x+6,y+1,x,y+6);
  b.poly('24254f',x-7,y-3,x,y-1,x+6,y-4,x+4,y+2,x,y+5,x-4,y+2);
  for(const d of [-1,1]) {
    b.line(x+d,y-2,x+d*6,y-5,snow,2);
    if(!blink)b.line(x+d*2,y,x+d*4,y-1,'6fffff');
  }
  // The muzzle opens into the three real shard trajectories.
  const r=round(2+tuck+drive*(1+beat*sin(wave*4)));
  jewel(b,17,17,r,'3b68bd','65eaff',snow);
}

function leaf(b,x,y,u,v,w) {
  const a=(x+u)/2,h=(y+v)/2,k=u>x?1:-1;
  b.poly('226342',x,y,a-k*w,h-w,u,v,a+k*w,h+w);
  b.poly('82ba45',x,y,a-k*w,h-w,u,v);
  b.line(x,y,u,v,'c7e75e');
}
function grove(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const x=17+round(-3*tuck+2*drive-2*hurt+sin(wave)),y=round(16+2*sag+cos(wave));
  for(const d of [-1,1]) {
    for(let i=0;i<3;i++) {
      const root=17+d*(4+i*3);
      b.line(x,y+7,root,33-i,'562d2e',3);
      b.line(x,y+6,root,33-i,'ac6033',2);
      b.line(x,y+6,root-1,32-i,'ecaa4a');
    }
    const elbow=17+d*(10+2*tuck),v=y+4-6*tuck+2*drive;
    const hand=17+d*(13-5*tuck-9*drive),p=round(27-16*tuck-10*drive+sin(wave+d)*2);
    b.line(x,y+2,elbow,v,'402738',5);b.line(elbow,v,hand,p,'302337',4);
    b.line(x,y+1,elbow,v,'955337',3);b.line(elbow,v,hand,p,'567b35',3);
    b.line(elbow-1,v,hand-1,p,'a5d354');
    leaf(b,elbow,v,elbow+2*d,v-6+sin(wave),2);
    for(let i=-1;i<=1;i++)b.line(hand,p,hand+i*2,p+3-6*drive,'e8af60',2);
  }
  b.oval(x,y+5,6,8,'713837');
  for(let i=-1;i<=1;i++)b.line(x+4*i,y+1,x+i*2,28,i?'a96233':'d6823f',2);
  for(let i=-3;i<=3;i++) {
    const h=Math.max(1,y-13+Math.abs(i)*2+sin(wave+i)*2);
    leaf(b,x,y-2,Math.max(1,x+i*3+2*cos(wave+i)),h,2);
  }
  b.poly('e2a74e',x-7,y-6,x-3,y-4,x,y-7,x+3,y-4,x+7,y-6,x+5,y+3,x,y+7,x-5,y+3);
  b.poly('56312f',x-6,y-4,x,y-1,x+6,y-4,x+4,y+2,x,y+5,x-4,y+2);
  b.line(x,y-6,x,y-2,'ffdd84',2);
  for(const d of [-1,1]) {
    if(!blink)b.line(x+d*2,y,x+d*4,y-1,'dfff52',2);
    b.line(x+d*2,y+3,x+d*5,y+1,'fff1ab');
  }
  jewel(b,x,y-5,2,'8b2928','ff6f38','ffdf73');
  const bud=round(2+2*drive+beat*sin(wave*2));
  b.oval(17,17,bud,bud,'295232');b.oval(17,17,bud-1,bud-1,'91d04c');b.p(17,17,ivory);
}

function prism(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const x=17-round(hurt),y=17+round((1-drive)*1.5*sin(wave)+sag*2);
  // Two counter-rotating split halos. Their vanes flatten into the beam.
  for(let i=0;i<8;i++) {
    const a=i*TAU/8+(i%2?1:-1)*(.21*sin(wave)+.35*tuck);
    const r=11.5-3*tuck+drive*(.3+.2*beat*sin(wave*2))-sag;
    const u=x+cos(a)*r,v=y+sin(a)*r*(1-.32*drive);
    const p=x+cos(a+.25)*9,q=y+sin(a+.25)*9;
    b.line(p,q,u,v,'673f95',3);
    b.line(p,q,u,v,'ffc778');
    jewel(b,round(u),round(v),i%2?2:3,'582e9b',i%2?'dd77fc':'5babff','ffe0ff');
  }
  b.poly('4d2d82',x-10,y,x,y-13,x+10,y,x,y+13);
  b.poly('9270ed',x-10,y,x,y-13,x,y+3);
  b.poly('d9acff',x-10,y,x,y-13,x-4,y-1);
  b.poly('6e53d3',x,y+3,x+10,y,x,y+13);
  b.line(x-9,y,x,y-12,snow);b.line(x,y+12,x+9,y,'7df4ff');
  for(const d of [-1,1]) {
    b.line(x-7,y+d*3,x,y+d*8,'ffce84',2);
    b.line(x,y+d*8,x+7,y+d*3,'ba684e',2);
    jewel(b,x,y+d*8,2,'692f92','e481ff',snow);
  }
  const h=blink?1:round(5-2*tuck+drive);
  b.poly('28194b',x-9,y,x-3,y-h,x+3,y-h,x+9,y,x+3,y+h+1,x-3,y+h+1);
  if(!blink) {
    b.oval(17,y,4,h-1,'784aea');b.oval(17,y,3,h-2,'41d7fa');
    b.oval(17,y,round(1+drive*beat),h-2,ink);
    b.r(15,y-2,2,2,snow);b.p(19,y+1,'fff9fb');
    if(drive>.1)b.star(17,17,round(beat*3),mix('a965ff',snow,drive));
  }
}

function furnace(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const y=round(20+3*tuck-3*drive+2*sag+sin(wave)),x=17-round(hurt*2);
  const heat=limit(.15+.65*tuck+.82*drive+.12*beat*sin(wave*4));
  const magma=mix('b1322a','fff473',heat);
  for(const d of [-1,1]) {
    const u=x+d*6;
    b.line(u,y+4,17+d*9,31,'38233a',6);
    b.oval(17+d*9,32,4,2,'533048');
    for(let i=-1;i<=1;i++)b.line(17+d*9+i*3,32,17+d*9+i*3,34,'dc6742',2);
    const top=y-10-round(2*cos(wave+d)+3*tuck);
    b.line(u,y,u+d*3,top,'352036',5);
    for(let i=0;i<3;i++) {
      const v=top+3*i;
      b.line(u+d*3-2,v,u+d*3+2,v,i?'a4463d':'fc7b36',2);
      b.r(u+d*3-1,v,3,1,magma);
    }
    for(let i=-1;i<=1;i++) {
      const tip=Math.max(1,top-round((2+2*heat+sin(wave*3+i+d))*(i ? .65:1)));
      b.poly('fd5126',u+d*3-2,top,u+d*3+i*2,tip,u+d*3+2,top);
      b.line(u+d*3,top,u+d*3+i,tip+2,magma);
    }
    const fist=17+d*(12-2*tuck),v=round(26-12*tuck+3*drive+sin(wave+d));
    b.line(u,y,fist,v,'342139',5);b.oval(fist,v,3,3,'793347');
    b.line(fist-2,v-2,fist+1,v-3,'ce6644',2);
    for(let i=-1;i<=1;i++)b.line(fist+i*2,v,fist+i*2,v+2,i?ink:magma);
  }
  b.oval(x,y+2,10,9,'292138');b.oval(x,y,9,8,'613046');
  b.oval(x,y,7,6,'ac4238');b.oval(x,y+2,6,5,'ff6531');
  b.oval(x,y+2,5,4,magma);
  for(let i=-2;i<=2;i++) {
    const u=x+i*2;
    b.line(u,y+1,u,y+5-round(Math.abs(i)),'5a2230');
    b.p(u+1,y+2,ivory);
  }
  b.poly('36233b',x-9,y-7,x-3,y-10,x+3,y-10,x+9,y-7,x+6,y,x,y+2,x-6,y);
  for(const d of [-1,1]) {
    b.line(x+d*2,y-5,x+d*7,y-8,'a04845',3);
    b.line(x+d*2,y-6,x+d*7,y-9,'ee7442');
    if(!blink)b.line(x+d*2,y-2,x+d*5,y-4,'ffde54',2);
    b.line(x+d*6,y+5,x+d*7,y+1,'ffd489',2);
  }
  jewel(b,x,y-7,2,'9f3233',magma,ivory);
}

function falcon(b,{tuck,drive,sag,hurt,wave,blink,beat}) {
  const fold=tuck+drive;
  const x=17+round(2*drive-2*hurt),y=round(15+2*sin(wave)+4*drive+4*sag);
  // Primaries fold from outside in. The shorter lapis coverts move later.
  for(const d of [-1,1]) {
    const wrist=17+d*(10-5*fold),top=Math.max(3,y-6+round(4*sin(wave+d*.16)-3*fold));
    b.line(x,y+3,wrist,top,'334675',5);
    for(let i=0;i<6;i++) {
      const f=ease(fold*(1.25-i*.05));
      const u=17+d*(16-i*.65-9*f);
      const v=Math.max(2,top+3*i-5+3*cos(wave+i*.5)-f*(i+1));
      const base=x+d*3,h=y+6+i;
      b.poly('293861',base,h,wrist,top+i,u,v,u-d,v+5,base,h+1);
      b.poly(i%2?'82acd6':'adcfe7',base,h,wrist,top+i,u,v,u-d,v+2);
      b.line(wrist,top+i,u,v,snow);
      b.line(wrist,top+i+2,u-d,v+2,'5776b0');
    }
    b.line(x,y+3,wrist,top,'4268a4',4);
    b.line(x+d*2,y+1,wrist,top-1,'ffca6d',2);
    jewel(b,wrist,top,2,'8b4d3b','ffb142',ivory);
    const foot=17+d*(5-2*fold),v=34-round(5*tuck+2*beat);
    b.line(x+d*2,y+8,foot,v-2,'8d573e',3);
    b.line(foot-1,v-2,foot+2,v-1,'ffba57',2);
    b.p(foot+2,v,ivory);b.p(foot-1,v,ivory);
  }
  b.oval(x,y+5,6,8,'334478');
  for(let i=0;i<3;i++) {
    const h=y+9-i*3;
    b.poly(i%2?'93bad9':'d9ecf2',x-5,h-3,x,h-1,x+5,h-3,x,h+3);
    b.line(x-4,h-3,x,h-1,snow);
  }
  b.oval(x,y-1,6,6,'4262a2');
  for(const d of [-1,1]) {
    b.poly('89bfe1',x+d,y-4,x+d*8,y-10+3*fold,x+d*5,y-1,x+d*6,y+4,x,y+3);
    b.line(x+d*2,y-2,x+d*6,y-5,snow,2);
    b.line(x+d,y,x+d*4,y-2,'20203b',3);
    if(!blink)b.r(x+d*3-1,y-1,2,2,'ffca36');
    b.p(x+d*2,y+2,snow);
  }
  jewel(b,x,y-5,2,'752d4a','ed6c35',ivory);
  b.poly('bf6536',x-2,y+1,x+2,y,x+4,y+2,x+1,y+6);
  b.line(x-1,y+1,x+2,y+2,'ffe087',2);
}

const painters={valley:boar,mushroom,desert:sandworm,frost:glacier,jungle:grove,crystal:prism,depths:furnace,sky:falcon};
export function miniPortrait(m,now,scale=1) {
  const pose=motion(m,now);
  return surface(35,36,b=>{
    painters[m.biome](b,pose,m,scale);
    silhouette(b);
  });
}

// Keep one extra centre column so mirroring never shifts the feet.
export function largeMiniPortrait(m,now) {
  const src=miniPortrait(m,now,2);
  const dst=surface(src.w*2+1,src.h*2);
  for(let y=0;y<src.h;y++) {
    const start=2*y*dst.w;
    let i=start;
    for(let x=0;x<src.w;x++) {
      const pixel=src.data[y*src.w+x];
      dst.data[i++]=pixel;
      dst.data[i++]=pixel;
      if(x===17) dst.data[i++]=pixel;
    }
    dst.data.copyWithin(i,start,i);
  }
  return dst;
}
