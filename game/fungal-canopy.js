import { blade } from './mob-attack-art.js';
import { dashProtected } from './vitals.js';
import { CELL } from './grid.js';
import { ceilingGrip, mobSupported } from './mob-navigation.js';
import { solid } from './terrain.js';
import { mobProtected, mobLineOfSight } from './mob-perception.js';
import { applyCondition } from './conditions.js';
import { cloud, sporeRate } from './spores.js';
import { aim } from './mob-tactics.js';

export function snailDamage(m,power) {
  const shell=m.ai?.state==='shell' || (m.attacking && m.ai?.canopyMove==='push');
  const total=(m.shellRemainder||0)+power*(shell?20:140);
  m.shellRemainder=total%100;
  return Math.floor(total/100);
}

function trail(g,m) {
  const a=m.ai;
  if(!solid(g,m.x,m.y+1) || Math.abs(m.x-(a.trailX??m.x))<7 && a.trailY===m.y) return;
  a.trailX=m.x;a.trailY=m.y;
  (g.slimeTrail??=[]).push({x:m.x,y:m.y,life:2});
}
export function tickTrail(g,dt) {
  if(!g.slimeTrail?.length) return;
  const players=[g,...(g.guests??[])];
  g.slimeTrail=g.slimeTrail.filter(t=>{
    t.life-=dt;
    if(t.life<=0 || !solid(g,t.x,t.y+1)) return false;
    for(const player of players) {
      const h=player.h;
      if(!player.noclip && !dashProtected(h) && h.grounded && Math.abs(h.x-t.x)<10 && Math.abs(h.y-t.y)<3 &&
         !mobProtected(player,h.x) && mobLineOfSight(player,t.x,t.y-2,h.x,h.y-2)) applyCondition(h,'slow');
    }
    return true;
  });
}
export function drawTrail(b,g,cam) {
  for(const t of g.slimeTrail??[]) {
    const x=Math.round(t.x-cam),y=Math.round(t.y);
    b.r(x-4,y-2,9,2,'6b9270');b.r(x-2,y-2,Math.ceil(t.life*2),1,'cef297');
  }
}

function warn(m,g,s,p,seen,ops,kind) {
  const a=m.ai;
  Object.assign(a,aim(m,g.h,seen));
  m.dir=a.dir;a.route=null;m.progress=null;
  a.canopyMove=kind;a.windup=s.windup*p.reaction*
    (m.id==='jelly' && kind==='pulse' && m.plantLit===false ? .75 : 1);
  ops.stage(m,'warning');
}

function snail(g,m,s,dt,p,seen,ops) {
  const a=m.ai,dy=g.h.y-m.y;
  trail(g,m);
  a.gripping=ceilingGrip(g,m) && !(m.attacking && a.canopyMove==='drop');
  if(a.gripping) m.vy=0;
  if(a.state==='shell') {
    if(a.time>=(m.plantLit===true ? .95 : .65)) ops.stage(m,'opening');
    return true;
  }
  if(a.state==='opening') {
    if(a.time>=.5) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='recover') {
    if(a.time>=s.cooldown*(m.plantLit===true ? .6 : 1)) {
      ops.stage(m,'shell');
      if(m.hp<=.25*(m.maxHp??s.hp)) cloud(g,m.x,m.y-9,'poison',24);
    }
    return true;
  }
  if(a.state==='warning') {
    if(!p.visible || m.pack?.canAttack===false || (a.canopyMove==='drop' && !a.gripping)) ops.finish(m);
    else if(a.time>=a.windup) {
      ops.launch(m,s);
      if(a.canopyMove==='drop') {a.gripping=false;m.vy=56;a.duration=1;}
    }
    return true;
  }
  if(a.state==='attack') {
    if(a.canopyMove==='drop') {
      if(m.grounded || a.time>=a.duration) ops.finish(m);
    } else {
      const d=Math.min(Math.max(0,CELL-Math.abs(m.x-a.startX)),Math.abs(a.vx)*dt*sporeRate(m));
      if(ops.move(g,m,a.dir*d,0,false,true) || a.time>=a.duration) ops.finish(m);
    }
    return true;
  }
  if(!p.visible || m.pack?.canAttack===false) return false;
  const gap=Math.abs(g.h.x-m.x);
  if(a.gripping && dy>CELL && gap<=CELL) warn(m,g,s,p,seen,ops,'drop');
  else if(Math.abs(dy)<=CELL && gap<=3*CELL && (a.gripping || mobSupported(g,m)))
    warn(m,g,s,p,seen,ops,'push');
  else if(m.plantLit===false && p.engaged && a.state==='idle') {
    // Keep terrain climbing and collision in the shared movement planner.
    ops.travel(g,m,s,dt*1.25,g.h.x,g.h.y,p,false,true,false);
  } else return false;
  return true;
}

const sequence=['threads','fan','seeds','pulse'];
function jelly(g,m,s,dt,p,seen,ops) {
  const a=m.ai,h=g.h,kind=a.canopyMove;
  if(a.state==='warning') {
    if(!p.visible || m.pack?.canAttack===false) ops.finish(m);
    else if(a.time>=a.windup) {
      ops.launch(m,s);
      if(kind==='seeds') (g.sporeSeeds??=[]).push({x:m.x,y:m.y,vx:0,vy:32,gravity:320,left:.75,kind:'poison'});
    }
    return true;
  }
  if(a.state==='attack') {
    if(kind==='seeds') ops.move(g,m,0,-90*dt*sporeRate(m));
    if(a.time>=a.duration) {a.canopyCycle=((a.canopyCycle||0)+1)%sequence.length;ops.finish(m);}
    return true;
  }
  if(a.state==='recover') {
    if(kind==='pulse' && a.time<=.6) ops.move(g,m,0,48*dt);
    if(a.time>=s.cooldown) ops.stage(m,'idle');
    return true;
  }
  if(!p.visible || m.pack?.canAttack===false) return false;
  const next=sequence[a.canopyCycle||0];
  const reach=next==='pulse'?2*CELL:Math.max(3,Math.min(5,Math.round((h.y-m.y)/CELL)))*CELL;
  if(Math.abs(h.x-m.x)>14 || Math.abs(h.y-m.y-reach)>8) {
    ops.travel(g,m,s,dt,h.x,h.y-reach,p,false,true,false);
  } else {
    a.threadLength=reach;
    warn(m,g,s,p,seen,ops,next);
  }
  return true;
}

export function canopyStep(g,m,s,dt,p,seen,ops) {
  if(p.returning || m.ai.state==='return') return false;
  return (m.id==='snail'?snail:jelly)(g,m,s,dt,p,seen,ops);
}

export function canopyContact(g,m) {
  const a=m.ai,dx=Math.abs(g.h.x-m.x),dy=g.h.y-m.y;
  if(m.id==='snail') return dx<18 && dy>=-17 && dy<=32;
  if(a.canopyMove==='pulse') return Math.hypot(dx,dy-8)<=44;
  if(a.canopyMove==='seeds' || dy<0 || dy>32+a.threadLength) return false;
  return dx<=(a.canopyMove==='fan'?10+Math.min(dy,a.threadLength)*.55:14);
}

export function drawCanopy(b,m,x,y) {
  const a=m.ai;
  if(!a) return;
  const kind=a.canopyMove;
  if(a.state==='shell') {
    b.oval(x,y-9,13,9,'925842');b.oval(x,y-10,10,7,'e4aa60');b.oval(x,y-9,6,4,'95583f');
    return;
  }
  if(a.state==='recover' && kind==='pulse') {b.line(x-7,y-9,x+7,y-9,'655276');return;}
  if(!m.warning && !m.attacking) return;
  const t=m.warning?a.time/a.windup:1,ink=m.attacking?'fffbc2':'b6eeeb';
  if(kind==='drop') {
    for(let i=-2;i<=2;i++) b.r(x+4*i,y+Math.floor((t*42+17*i+40)%25),2,2,'e4c08c');
  } else if(kind==='push') {
    blade(b,x+11*m.dir,y-15,x+11*m.dir,y-1,-m.dir*6,6,'754638','d09245','ffe9ab');
  } else if(kind==='pulse') {
    for(let i=0;i<16;i++) {
      const r=12+32*t,angle=i*Math.PI/8+t;
      b.star(x+Math.round(r*Math.cos(angle)),y-8+Math.round(r*Math.sin(angle)),1+Math.floor(2*t),ink);
    }
  } else if(kind==='seeds') {
    for(const i of [-1,0,1]) b.oval(x+5*i,y+3,2,2,'a7e65b');
  } else if(kind==='threads'||kind==='fan') {
    const length=Math.round(a.threadLength*(.2+.8*t));
    for(let i=-2;i<=2;i++) {
      const end=x+i*(kind==='fan'?Math.round(length*.275):5);
      const sway=Math.sin(a.time*8+i)*3;
      blade(b,x+i*4,y-4,end,y+length,sway,3,'543c76','8da9cb',ink);
      b.oval(end,y+length,1,2,ink);
    }
  }
}
