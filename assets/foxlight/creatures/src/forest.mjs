import {stride} from './stride.mjs';
const {sin,cos,PI,max,abs}=Math;
const ink='291833', rim='fff5cf', gold='ffbf54', plum='60345e';
const amber=['a44235','f47d38','ffd45c'], stem=['956176','edb98a',rim];
const mint=['156779','2eddb6','d1ffe1'], lilac=['623c99','ad65da','ffb1ff'];

function mushroom(p,s) {
  const {phase:a,walk,wind,hit,blink}=s;
  const leap=s.jump;
  const push=(walk||s.clip==='attack')?[.2,1,.1,0,0,0,0,0,.1,1,.45,0][s.i]:0;
  const x=hit*10-wind*3, base=-3;
  const y=Math.min(base-8,base-16+sin(a)*1.5+9*wind+5*push-2*leap);
  const knee=x-5-4*wind-3*push+5*leap;
  const foot=x*.6-6*leap+14*hit;
  p.orb(foot,base,7+2*hit,2,stem);
  p.line(x,y,knee,(base+y)/2,'945167',8);
  p.line(knee,(base+y)/2,foot,base-1,'fcc997',6);
  p.orb(x,y+3,8,7,stem);
  p.eye(x+5,y+5,gold,blink);
  p.line(x+3,y+1,x+7,y+3,ink,2);
  const w=15+wind*3+push*2-leap*2;
  p.oval(x,y,w,4,plum);
  for(let i=-4;i<=4;i++) p.line(x+i*2,y-2,x+i*3,y+2,'f99b7c');
  p.orb(x-1,y-5,w-2,9,['9a244d','eb4054','ff8860']);
  p.poly([[x-w,y],[x-10,y-8],[x+10,y-8],[x+w,y],[x+6,y-2],[x-7,y-1]],'e63b4d');
  p.line(x-w,y,x-5,y-2,'ffb677',2);
  for(const [u,v,r] of [[-10,-5,2],[-5,-10,3],[3,-7,2],[9,-4,2],[2,-12,1]])
    p.oval(x+u,y+v,r,r-1,rim);
  p.line(x-6,y-14,x-2,y-14,'ffccd0');
  if(leap>.2) for(const j of [-1,1]) p.dot(j*(5+7*leap),-2-3*leap,gold);
}

function snail(p,s) {
  const {phase:a,walk,wind,hit}=s;
  const x=11+hit*13-wind*7, y=-13+sin(a)*2+wind*5;
  for(let n=0;n<11;n++){
    const u=n*3-18;
    p.orb(u,-3-abs(sin(a-n*.65))*(1+walk),4,2,mint);
  }
  p.line(6,-6,x,y,'226377',9);
  p.line(6,-6,x,y,'67e9bd',5);
  for(const j of [-1,1]){
    const u=x+j*(6-4*wind),v=y-4-(1-wind)*(7+j*sin(a)*2);
    p.line(x,y,u,v,'91f3c1',2);
    p.eye(u,v,'ff953e',s.blink);
  }
  p.orb(x,y,6,5,mint);
  p.line(x+1,y+1,x+5,y,ink);
  p.dot(x+4,y+1,rim);
  const cx=-5+wind*3,cy=-15+sin(a)*1.3;
  p.orb(cx,cy,12,12,['442954','77446c','ba676a']);
  for(let n=0;n<4;n++){
    const u=cx-3+cos(n*3)*3*(1-wind),v=cy+5-n*6,w=12-n*2+wind*3;
    p.oval(u,v,w,4,ink);
    p.oval(u,v,w-1,3,'f7c58c');
    p.oval(u,v-2,w,3,'9b4249');
    p.oval(u-1,v-3,w-2,2,'ef7540');
    p.line(u-w+2,v-3,u-1,v-4,'ffe276');
    p.dot(u+2,v-3,'ffebb5');
  }
}

function jelly(p,s){
  const {phase:a,walk,hit,wind}=s;
  const pulse=sin(a),x=10*hit-4*wind+walk*4*sin(a),y=-32+4*cos(a)+walk*(3*cos(a)-7)-4*wind+4*hit;
  for(let j=-3;j<=3;j++){
    let u=x+j*3,v=y;
    for(let n=1;n<=10;n++){
      const bend=sin(a-.55*n+j)*3;
      const tx=x+(j*3+bend)*(1-wind)*(1-hit)+hit*n*2.35-walk*n*(1.55+.45*cos(a-.35*n));
      const ty=y+(n*2.1-abs(j)*n*.24)*(1-.8*hit)+j*hit;
      p.line(u,v,tx,ty,n===10?rim:j%2?'51e7dc':'e889ff',n<5?2:1);
      u=tx;v=ty;
    }
  }
  const w=15+(3+walk*2)*pulse-4*wind;
  p.orb(x,y-4,w,10-pulse,lilac);
  for(let j=-2;j<=2;j++){
    const u=x+j*w*.36;
    p.line(x+j*2,y-12,u,y-2,'793c9f');
    p.orb(u,y-1+cos(a+j),3,3,mint);
  }
  p.oval(x+3,y-6,5,3,'432663');
  p.eye(x+5,y-6,'7ffff0',s.blink);
  p.line(x-6,y-11,x-3,y-12,rim,2);
  for(let j=0;j<4;j++)p.dot(x-18+j*10,y-16+sin(a+j)*3,j%2?rim:'8fffe9');
}

function mantis(p,s){
  const {phase:a,walk,hit,wind}=s;
  const x=3+hit*9-wind*4,y=-25+sin(a)*1.5+4*hit;
  for(let n=0;n<4;n++){
    const j=n%2?1:-1,step=a+n*PI/2;
    const {dx,up}=stride(s,n*3,5);
    const knee=j*(11+n)+dx*.5;
    p.line(-4,-13,knee,-17+cos(step)*2,plum,4);
    p.line(knee,-17+cos(step)*2,j*(16+n)+dx,-1-up,n<2?'2c6969':'56bc92',2);
  }
  p.poly([[-2,-10],[-18,-14],[-24,-24],[-11,-22],[0,-16]],'32776d');
  p.line(-22,-23,-5,-16,'a9df76',3);
  for(let j=0;j<3;j++)p.line(-17+j*4,-20+j*2,-19+j*4,-16+j*2,'274655');
  p.line(-4,-13,x,y,'397867',7);
  p.line(-2,-13,x+2,y,'c3e97d',2);
  for(const j of [-1,1]){
    const u=x+j*5+sin(a+j)*2;
    p.line(x,y-4,u,y-14,'efa45d');
    p.dot(u,y-15,rim);
  }
  p.orb(x,y,8,6,['235b60','75b963','e7ef89']);
  p.eye(x+5,y,gold,s.blink);
  p.eye(x-2,y-1,gold,s.blink);
  p.line(x-4,y-4,x+1,y-2,ink,2);
  for(const j of [-1,1]){
    const u=x+6+j*(9-8*wind)*(1-hit)+hit*7,v=y+10+j*3+sin(a+j)*2;
    const tip=u+j*(4-14*wind)*(1-hit)+hit*11,top=v-16+hit*14;
    p.line(x,y+6,u,v,'3a8071',3);
    p.poly([[u-3,v],[u-4,top+6],[tip-3,top],[tip+4,top-3],[tip+3,top+2],[u+2,v]],'da582b');
    p.line(u,v,tip,top,'ffb533',3);
    p.line(u+1,v,tip+2,top,rim);
    p.line(tip-4,top+1,tip+4,top-2,gold,3);
  }
}

function mole(p,s){
  const {phase:a,walk,wind,hit}=s;
  const x=hit*9-3*wind,y=-13+sin(a)*(1+walk)-wind*3;
  for(const j of [-1,1]){
    const {dx,up}=stride(s,j>0?0:6,3);
    p.orb(x+j*8+dx,-3-up,5,2,stem);
  }
  p.orb(x-3,y,14,10,['392747','614062','ab625c']);
  for(let j=0;j<3;j++){
    const u=x-12+j*7+sin(a+j)*2,v=y-10-6*(j%2)-wind*3;
    p.line(u,v,u,y-4,'ffdd9c',3);
    p.orb(u,v-3,4,7,amber);
    for(let n=0;n<5;n++)p.rect(u-2+n%2*3,v-8+n*2,2,2,'843846');
  }
  const v=y-7*wind;
  p.orb(x+8,v,9,7,['442944','835164','c97d60']);
  p.line(x+4,v-1,x+10,v-2,ink,2);
  p.orb(x+16,v-1,4,3,['a83f58','fa8174','ffdb96']);
  for(const j of [-1,1])p.line(x+13,v+1,x+21,v+2+j*2,'ffeec3');
  const u=x+2+hit*12+sin(a)*3;
  p.orb(u,y+5,6,4,['472648','9a5855','d48f68']);
  for(let j=0;j<3;j++)p.line(u+3+j*2,y+4,u+6+j*2+hit*2,y+9-hit*7,rim,2);
}

function puff(p,s){
  const {phase:a,wind,walk,hit}=s;
  const x=hit*5,y=-16+2*cos(a)-wind*4-hit*3;
  for(let n=0;n<6;n++){
    const angle=n*PI/3+PI/6+sin(a+n)*.08;
    const reach=13+7*wind+3*hit+sin(a+n)*2;
    const u=x+cos(angle)*reach,v=Math.min(-2,y+sin(angle)*reach);
    const dx=sin(angle)*6,dy=-cos(angle)*6;
    p.poly([[x,y],[x+dx+cos(angle)*8,y+dy+sin(angle)*8],[u,v],[x-dx+cos(angle)*8,y-dy+sin(angle)*8]],'994999');
    p.line(x,y,u,v,'ff95bf',2);
    p.dot(u,v,rim);
    if(n===0||n===2){
      const {dx,up}=stride(s,n===0?0:6,4);
      const toe=walk?(n===0?14:-14)+dx:u+cos(angle)*4;
      p.line(u,v,toe,-2-up,'b969a5',3);
    }
  }
  p.orb(x,y,10+wind*2-hit*3,10+wind-hit*2,['745185','d6a17f','fff6b8']);
  for(let i=0;i<8;i++)p.oval(x+7*cos(i*PI/4),y+7*sin(i*PI/4),1,1,plum);
  p.orb(x+3,y,4+wind*2,4+hit*2,lilac);
  p.eye(x+4,y,'87ffff',s.blink);
  if(s.clip==='attack'&&s.i>=2&&s.i<10)for(let n=0;n<11;n++){
    const r=9+(s.i-2)*2.5;
    p.oval(x+r*cos(n*2.4),y+r*.6*sin(n*2.4),n%2,n%2,n%2?gold:rim);
  }
}
export default [mushroom,snail,jelly,mantis,mole,puff];
