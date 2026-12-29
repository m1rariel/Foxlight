import { CELL } from './grid.js';
import { vertical } from './terrain.js';
import { mobLineOfSight } from './mob-perception.js';
import { cloud, fungalNeighbor, volley, sporeRate, palette } from './spores.js';
import { mobGravity } from './mob-navigation.js';

const colors=['slow','fatigue','vulnerable'];
const ready=(m,p)=>p.visible && m.pack?.canAttack!==false;
function aim(g,m) {
  const a=m.ai,h=g.h;
  a.targetX=h.x;a.targetY=h.y-12;
  a.dir=m.dir=Math.sign(h.x-m.x)||m.dir||1;
}

export function capStep(g,m,s,dt,p,seen,ops) {
  const a=m.ai,jumper=m.id==='amanita';
  if(p.returning || a.state==='return' || a.jump) return false;
  if(a.state==='idle') {
    if(!ready(m,p) || vertical(g,m,m.y,12,17)!==m.y) return false;
    const ally=!jumper && (g.slimes??[]).some(n=>fungalNeighbor(n,m) &&
      Math.hypot(n.x-m.x,n.y-m.y)<80 && mobLineOfSight(g,m.x,m.y-9,n.x,n.y-9));
    const move=jumper?'hop':ally && !a.lastBoost?'open':a.nextArc?'arc':'pulse';
    if(Math.abs(g.h.x-m.x)>(move==='pulse'||jumper?3:7)*CELL ||
      Math.abs(g.h.y-m.y)>(jumper?3:2)*CELL) return false;
    a.move=move;
    if(move==='arc') a.arcKind=colors[a.colorIndex??0];
    a.route=null;m.progress=null;
    aim(g,m);
    a.windup=s.windup*p.reaction*(jumper && m.hp<=(m.maxHp??s.hp)/2 ? .75 : 1)*
      (!jumper && m.plantLit===true ? 1.35 : 1);
    ops.stage(m,'warning');
    return true;
  }
  if(a.state==='warning') {
    if(!ready(m,p) || m.hurt>0) {ops.finish(m);return true;}
    if(jumper) aim(g,m);
    if(a.time+1e-9<a.windup) return true;
    ops.launch(m,s);
    if(jumper) {
      const high=g.h.vy<0 && !g.h.grounded;
      a.high=high;
      a.duration=high ? .92 : .66;
      m.vy=-mobGravity*a.duration/2;
      a.startX=m.x;
      a.vx=high?0:Math.max(-CELL,Math.min(CELL,a.targetX-m.x))/a.duration;
    } else {
      a.lastBoost=a.move==='open';
      if(a.move==='open') cloud(g,m.x,m.y-9,'boost',80,m);
      if(a.move==='pulse') {
        cloud(g,m.x,m.y-9,'poison',32);
        a.nextArc=true;
      }
      if(a.move==='arc') {
        volley(g,m,a.targetX,a.targetY,a.arcKind);
        a.colorIndex=((a.colorIndex??0)+1)%colors.length;
        a.nextArc=false;
      }
    }
    return true;
  }
  if(a.state==='attack') {
    if(!jumper) {
      if(a.time>=a.duration) ops.finish(m);
    } else if(m.grounded && m.vy>=0) {
      cloud(g,m.x,m.y-8,'poison');
      if(!a.high) a.hops=(a.hops??0)+1;
      if(a.hops===3) {a.hops=0;ops.stage(m,'opening');}
      else ops.finish(m);
    } else if(a.time<=a.duration) {
      const drift=Math.max(0,CELL-Math.abs(m.x-a.startX));
      ops.move(g,m,a.dir*Math.min(drift,Math.abs(a.vx)*sporeRate(m)*dt),0);
    }
    return true;
  }
  if(a.state==='opening') {
    if(a.time+1e-9>=1) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='recover') {
    if(!jumper && a.time<=.55 && a.dir) ops.move(g,m,-a.dir*58*sporeRate(m)*dt,0,false,true);
    const duration=jumper?(m.hp<=(m.maxHp??s.hp)/2 ? .4 : .65)*
      (m.plantLit===true ? 1.5 : m.plantLit===false ? .8 : 1):
      s.cooldown*(m.plantLit===false ? .75 : 1);
    if(a.time+1e-9>=duration) ops.stage(m,'idle');
    return true;
  }
  return false;
}

export function capContact(g,m) {
  if(m.id==='puffball' && m.ai.move!=='pulse') return false;
  return undefined;
}

export function drawCaps(b,m,x,feet) {
  const a=m.ai;
  if(!a) return;
  if(m.id==='amanita') {
    if(m.warning) {
      const t=a.time/a.windup,y=feet-23+Math.round(t*6);
      b.oval(x,y,13-t*3,5,'983c62');
      b.oval(x,y-1,11-t*3,4,'fc7452');
      for(const d of [-1,0,1]) b.r(x+d*6-1,y-3+Math.abs(d),3,2,'ffefb3');
      b.line(x-9,y+4,x+9,y+4,t>.7?'fff99b':'ffb974');
    } else if(a.state==='opening') {
      b.oval(x,feet-5,14,4,'ba4e42');
      for(const d of [-1,1]) b.line(x+d*8,feet-20,x+d*12,feet-24,'ffe39a');
    }
  } else if(m.warning || m.attacking) {
    const t=m.warning?a.time/a.windup:1;
    const color=a.move==='open'?palette.boost:a.move==='arc'?palette[a.arcKind]:palette.poison;
    for(let i=0;i<8;i++) {
      const angle=i*Math.PI/4;
      const r=8+Math.round(t*10);
      const dx=Math.cos(angle),dy=Math.sin(angle);
      b.line(x+dx*6,feet-13+dy*6,x+dx*r,feet-13+dy*r,color,2);
      if(t>.75)b.p(x+dx*(r+2),feet-13+dy*(r+2),'ffffcb');
    }
    if(a.move==='arc') for(let i=0;i<4;i++)
      b.oval(x+a.dir*(10+i*5),feet-20-i*(6-i),2,2,color);
  }
}
