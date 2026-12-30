import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { solid, blocked } from './terrain.js';
import { mobGravity, mobSupported } from './mob-navigation.js';
import { mobProtected } from './mob-perception.js';

// Use the same neighbourhood as the pack call. Anger shortens the pause,
// without changing damage, attack slots or the position last heard.
export const callRange=20*CELL;
export function lostHound(g,dead) {
  for(const m of g.slimes) {
    if(m.id==='hound' && m.hp>0 && !m.respawn &&
       Math.hypot(m.x-dead.x,m.y-dead.y)<=callRange)
      m.angryUntil=g.t+4;
  }
}

function tell(g,m,p,ops,kind) {
  const a=m.ai;
  a.houndMove=kind;
  a.dir=m.dir=Math.sign(g.h.x-m.x)||m.dir||1;
  a.targetX=g.h.x;a.targetY=g.h.y;
  a.windup=(kind==='bite'?(a.second?.35:.4):.6)*p.reaction;
  a.route=null;m.progress=null;
  ops.stage(m,'warning');
}

// Only cross over a target when the pack can leave its escape side open.
function canFlank(g,m,dir) {
  const x=g.h.x+dir*26;
  return m.pack && dir!==m.pack.exit && m.pack.role==='pursue' &&
    Math.abs(x-m.x)<=5*CELL && !mobProtected(g,x) && solid(g,x,m.y+1) &&
    !blocked(g,x,m.y,12,17) && !blocked(g,m.x,m.y,12,60);
}

export function houndStep(g,m,s,dt,p,seen,ops) {
  const a=m.ai,h=g.h;
  if(p.returning || a.state==='return' || a.jump) return false;
  const ready=p.visible && m.pack?.canAttack!==false;
  if(a.state==='warning') {
    if(!ready) {a.second=false;ops.finish(m);return true;}
    if(a.time+1e-9<a.windup) return true;
    ops.launch(m,s);
    const flank=a.houndMove==='flank';
    if(a.houndMove==='bite') {
      // Leaps, flanks and second bites do not advance primary-bite cadence.
      if(!a.second)a.biteApproaches=(a.biteApproaches??0)+1;
      a.duration=.18;a.vx=0;m.vy=0;
    } else {
      a.duration=flank?.82:.62;
      a.vx=(a.targetX+(flank?a.dir*26:0)-m.x)/a.duration;
      m.vy=-mobGravity*a.duration/2;
    }
    return true;
  }
  if(a.state==='attack') {
    if(a.houndMove!=='bite') {
      const step=Math.min(dt,Math.max(0,a.duration-a.time+dt));
      if(step) ops.move(g,m,a.vx*step,0);
      if(!m.grounded || m.vy<0) return true;
    } else if(a.time<a.duration) return true;
    const every=[4,2,1,1][g.rules?.mode??1];
    if(a.houndMove==='bite' && !a.second && ((a.biteApproaches??1)-1)%every===0 && ready &&
       Math.abs(h.x-m.x)<=38 && Math.abs(h.y-m.y)<=CELL) {
      a.second=true;
      tell(g,m,p,ops,'bite');
    } else {
      a.second=false;
      a.closeNext=a.houndMove!=='bite';
      ops.finish(m);
    }
    return true;
  }
  if(a.state==='recover') {
    if(a.time<=.18 && a.dir && a.houndMove!=='flank')
      ops.move(g,m,-a.dir*114*dt,0,false,true);
    if(a.time+1e-9>=(m.angryUntil>g.t?.6:s.cooldown)) ops.stage(m,'idle');
    return true;
  }
  if(!ready || a.state!=='idle') return false;
  const dx=h.x-m.x;
  if(Math.abs(h.y-m.y)>2*CELL || !mobSupported(g,m)) return false;
  if(Math.abs(dx)>3*CELL || (a.closeNext && Math.abs(dx)>36)) {
    ops.travel(g,m,s,dt,h.x,h.y,p,false,true,false);
    return true;
  }
  const flank=!a.closeNext && canFlank(g,m,Math.sign(dx));
  tell(g,m,p,ops,flank?'flank':a.closeNext || Math.abs(dx)<=36?'bite':'leap');
  return true;
}

export function houndContact(g,m) {
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  if(h.y<m.y-17 || h.y-32>m.y) return false;
  if(a.houndMove==='bite') return dx>=-4 && dx<=38;
  return a.houndMove==='leap' && m.vy>=0 && Math.abs(dx)<20;
}

export function drawHound(b,m,x,y,now) {
  const a=m.ai;
  if(!a) return;
  if(m.angryUntil>now) {
    for(const d of [-1,1]) blade(b,x+d*5,y-20,x+d*10,y-26,d*2,4,'752d3d','ff7846','ffbd60');
  }
  if(!m.warning && !m.attacking) return;
  const d=a.dir,r=m.warning?Math.round(8*a.time/a.windup):9;
  if(a.houndMove==='flank') {
    for(let i=0;i<5;i++) b.p(x+d*(7+i*4),y-22-i*(7-i),'ffd995');
    return;
  }
  const tip=x+d*(m.attacking && a.houndMove==='bite'?35:13+r);
  for(const sign of [-1,1]) {
    const gap=sign*(m.warning?7:2);
    blade(b,x+d*8,y-10,tip,y-10+gap,d*sign*3,6,'472039','bc603b','ffad5a');
    for(let i=0;i<3;i++) {
      const u=tip-d*(2+i*4),v=y-10+gap;
      blade(b,u,v,u-d,v-sign*(i?3:5),d,3,'89423a','efb469','fff0bb');
    }
  }
}
