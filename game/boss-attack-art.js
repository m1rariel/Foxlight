import { Screen, limit, mod, TAU } from './art.js';
import { arenaFloor, bossMax, danger, attackAge, warning, attackFrame } from './boss-fight.js';
import { drawPattern, markAttack } from './boss-pattern-art.js';

const {sin,cos,round}=Math;
const ink='291e37';
const ground=new Screen(61,32),storm=new Screen(101,140);

function leaf(b,x,y,d,color) {
  b.poly('204036',x,y,x+d*3,y-5,x+d*9,y-6,x+d*5,y);
  b.poly(color,x,y-1,x+d*4,y-4,x+d*8,y-5,x+d*4,y-1);
  b.r(x+3*d,y-3,2,1,'e5f89d');
}

function flower(b,x,y,color,r) {
  for(let i=0;i<5;i++) {
    const u=x+cos(i*TAU/5)*r,v=y+sin(i*TAU/5)*r;
    b.oval(u,v,r,r,'63334d');
    b.oval(u,v-1,r-1,r-1,color);
  }
  b.oval(x,y,r-1,r-1,'ffe174');
  b.r(x-1,y-1,2,1,'fff9cc');
}

function roots(b,t,lift,phase) {
  for(const i of [-2,-1,0,1,2]) {
    const d=i%2?-1:1,x=30+11*i;
    const h=round((27-Math.abs(i)*4+sin(t*7+i)*3)*lift);
    const knee=x+d*4,tip=x+round(sin(t*5+i)*4),y=30-h;
    const middle=30-round(.55*h);
    for(const [width,color] of [[8,ink],[6,'794036'],[3,'c17b46']]) {
      b.line(x,31,knee,middle,color,width);
      b.line(knee,middle,tip,y,color,width-2);
    }
    b.poly('efb969',tip-2,y+2,tip+d*3,y-4,tip+2,y+2);
    if(h>8) leaf(b,knee,middle,-d,phase===2?'efab4f':'90c65d');
    if(phase===2) b.r(x-2,middle+2,2,3,'ffda69');
  }
}

function spores(b,t,lift,phase) {
  const cap=phase===2?'d84e90':'9361bf';
  for(let i=0;i<3;i++) {
    const x=12+i*18,y=29-round((i===1?14:9)*lift);
    b.oval(x,29,4,30-y,'7e547d');
    b.r(x-1,y,3,30-y,'ffdeb7');
    b.oval(x,y,9,5,ink);
    b.oval(x,y-1,8,4,cap);
    b.r(x-6,y+1,13,2,'ef9ccc');
    b.r(x-4,y-4,4,2,'fff4d9');
    b.r(x+3,y-2,2,2,'ffe4b0');
  }
  for(let i=0;i<(phase===2?15:10);i++) {
    const f=mod(t*1.3+i*.37,1);
    const u=6+(i*23)%49+sin(i+6*f)*4,v=28-(7+19*lift)*f;
    const r=f>.8?1:2;
    b.oval(u,v,r+1,r+1,'542d64');
    b.oval(u,v,r,r,phase===2?'ff95c1':'d497f5');
    b.p(u,v-1,'fffbd2');
  }
}

function sand(b,t,lift,phase) {
  // Broken coils reveal scenery through the eye of the storm.
  const bands=phase===2?9:7;
  for(let i=0;i<bands;i++) {
    const k=mod(i/bands+t*.57,1),y=135-k*128;
    const x=50+sin(k*7+t*5)*8,span=(12+22*k)*(.55+.45*lift);
    for(let j=0;j<12;j++) {
      const a=t*9+k*6+j*.29;
      const u=x+cos(a)*span,v=y+sin(a)*5-j*.6;
      const w=x+cos(a+.29)*span,z=y+sin(a+.29)*5-(j+1)*.6;
      b.line(u,v,w,z,'8a4636',j<3?2:5);
      b.line(u,v-1,w,z-1,j<5?'d98946':'f4af54',j<3?1:3);
      if(j>6)b.line(u,v-2,w,z-2,phase===2?'fff3c5':'ffe092');
    }
  }
  for(let i=0;i<36;i++) {
    const u=mod(i*31+t*(47+i%5*15),100);
    const v=134-mod(i*17+t*36,128)+sin(i+t*9)*3;
    b.r(u,v,2+i%4,2,'a4573b');
    b.r(u+1,v,2,1,'ffe49d');
  }
}

function frost(b,t,lift,phase) {
  for(let i=0;i<7;i++) {
    const x=6+i*8,d=i%2?1:-1;
    const h=round((14+(i*7)%15+sin(t*10+i)*2)*lift);
    const u=x+d*round((phase===2?6:4)*lift),y=30-h;
    b.poly('283956',x-6,32,x-4,y+7,u,y-2,x+5,32);
    b.poly('468fc0',x-4,31,x-3,y+7,u,y,x+4,31);
    b.poly(phase===2?'7ceaf4':'a4d6fa',x-3,30,x-3,y+7,u,y,x+1,24);
    b.line(x-3,y+7,u,y,'efffff');
    if(h>9) {
      b.line(x+1,29,u,y+1,'d6faff');
      const f=mod(t*(phase===2?2.4:1.8)-i*.17,1);
      const px=x+1+(u-x-1)*f,py=29-(h-2)*f;
      b.r(px-1,py,3,1,'ffffff');
      if(f>.82)b.star(u,y,2,'ffffff');
    }
  }
}

function vines(b,t,lift,phase) {
  for(const d of [-1,1]) {
    let u=30+d*22,v=31;
    for(let i=1;i<=9;i++) {
      const f=i/9,a=f*4.5+t*2;
      const x=30+d*(19-11*f+sin(a)*7*lift),y=31-f*25*lift;
      b.line(u,v,x,y,'193338',7);
      b.line(u,v,x,y,'377a57',5);
      b.line(u-d,v,x-d,y,'a7db67',2);
      if(i%3===1) leaf(b,x,y,i===4?d:-d,'72c754');
      u=x;v=y;
    }
    flower(b,u,v,phase===2?'fc686c':'dc6092',2+round(lift*2));
  }
}

function fire(b,t,lift,phase) {
  for(let i=0;i<7;i++) {
    const x=6+i*8;
    const h=(14+6*sin(i*5+t*14)+7*(i%2))*lift;
    const tip=x+sin(i+t*8)*4,y=31-h;
    b.poly('932a35',x-6,31,x-4,y+6,tip,y-3,x+2,y+6,x+5,31);
    b.poly('ff642e',x-4,31,x-2,y+5,tip,y,x+4,31);
    b.poly(phase===2?'fff3a9':'ffca44',x-3,31,x,31-h*.63,x+2,31);
    const f=mod(i*.29+t*2,1);
    b.oval(x+4*f,29-lift*92*f*(1-f),2,2,'d74326');
    b.r(x+4*f-1,28-lift*92*f*(1-f),2,2,'ffed87');
  }
}

function eclipse(b,t,lift,phase) {
  const r=round(4+8*lift),y=phase===2?24-10*lift:10+7*lift;
  const rim=phase===2?'c3abff':'ffe598';
  for(let i=0;i<8;i++){
    const a=TAU*i/8+t*2,len=r+5+(i%2?7:2)*lift;
    b.line(30,y,30+cos(a)*len,y+sin(a)*len,phase===2?'804cb8':'ef9646',3);
    b.line(30,y,30+cos(a)*(len-1),y+sin(a)*(len-1),'fff4c4');
  }
  b.oval(30,y,r+1,r+1,ink);
  b.oval(30,y,r,r,rim);
  b.oval(30+round(3*cos(t*4)),y-1,r-2,r-2,phase===2?'392954':'9064a3');
  for(let i=0;i<12;i++) {
    const a=i*TAU/12+(phase===2?-t:t)*3;
    const u=30+(r+10)*cos(a),v=y+(r+2)*sin(a);
    b.poly(ink,u-3,v,u,v-5,u+3,v,u,v+5);
    b.poly(rim,u-2,v,u,v-3,u+2,v,u,v+3);
    b.p(u,v,'ffffff');
  }
}

function crystal(b,t,lift,phase) {
  const color=phase===2?'b0a3ef':'81dce9';
  for (let i=0;i<5;i++) {
    const x=8+i*11,h=4+lift*(14+8*sin(i+t*4)**2);
    b.poly('34324f',x-5,30,x-1,29-h,x+4,30);
    b.poly('625b8d',x-4,30,x-1,29-h,x+2,30);
    b.poly(color,x-2,30,x-1,29-h,x+3,30);
    const glint=round(30-h*(.42+.26*sin(t*7+i)));
    b.line(x-2,glint+2,x+1,glint-1,phase===2?'ef9aff':'63ebeb',2);
    b.line(x-1,29-h,x+1,26,'eff6ff');
  }
}

const attacks={crystal,valley:roots,mushroom:spores,desert:sand,frost,jungle:vines,depths:fire,sky:eclipse};

// Keep the whole damage interval marked, including the dissipating final beat.
// The scratch surface clips each effect to the signalled width and height.
export function drawBossAttack(b,id,m,cx,floor) {
  if(m.intro>0 || !warning(m))return;
  if(m.pattern)return drawPattern(b,m,attackFrame(m),cx,floor);
  const active=danger(m),left=.6-attackAge(m);
  const t=limit(active?1-left/.6:(1.5-left)/.9);
  const lift=active?.4+.6*Math.min(1,t*7,(1-t)*4):.08+.24*t*t;
  const tile=id==='desert'?storm:ground;
  tile.data.fill(0);
  attacks[id](tile,1.5-left,lift,m.phase);
  const w=tile.w-1,h=tile.h;
  markAttack(tile,w,h,active,t);
  const start=round(m.target)-w/2;
  if(id!=='depths' && !(['valley','crystal'].includes(id) && m.phase===2)) {
    b.blit(tile,cx+start,floor-h);
    return;
  }
  // Damage is measured from the floor beneath the hero, not the floor at
  // the attack's centre. Keep the region aligned across every platform edge.
  for(let i=0;i<=w;i++) {
    const x=start+i,top=floor+arenaFloor(id,x,m.phase)-h;
    for(let j=0;j<h;j++) {
      const pixel=tile.data[j*tile.w+i];
      if(pixel)b.p(cx+x,top+j,pixel);
    }
  }
}

export function drawHealingPlant(b,m,x,y,bossX,bossY,t) {
  if(!m.plant)return;
  const bloom=y-24+round(sin(t*3)*2);
  b.line(x,y-1,x,bloom,'204036',6);
  b.line(x-1,y-1,x-1,bloom,'7fc15b',2);
  for(const d of [-1,1])leaf(b,x,y-7+(d<0?0:-4),d,'65b75c');
  const end=bossX-17;
  const arch=f=>bloom+(bossY-41-bloom)*f-15*sin(f*Math.PI);
  let u=x,v=bloom;
  for(let i=1;i<=16;i++) {
    const f=i/16,p=x+(end-x)*f,q=arch(f);
    b.line(u,v,p,q,'213938',4);
    b.line(u,v-1,p,q-1,'669b55',2);
    if(i%4===2)leaf(b,p,q,i%8===2?1:-1,'8ecc69');
    u=p;v=q;
  }
  flower(b,x,bloom,'ff8085',5);
  // The energy reaches the heart on the same two-second beat as the heal.
  if(m.intro>0 || m.hp>=(m.maxHp??bossMax))return;
  const f=limit((m.heal??0)/2);
  for(let i=2;i>=0;i--) {
    const a=f-i*.07;
    if(a<0)continue;
    const p=x+(end-x)*a,q=arch(a);
    b.oval(p,q,5-i,5-i,'267758');
    b.oval(p,q,4-i,4-i,'aff56b');
    b.r(p-1,q-2,2,2,'f6ffd2');
  }
}
