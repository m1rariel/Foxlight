import { blade } from './mob-attack-art.js';
import { solid, vertical } from './terrain.js';
import { runSpeed } from './mob-tactics.js';

function warn(m,hero,gap,reaction,repeat) {
  const a=m.ai;
  a.move=repeat || gap>30?'roll':'bite';
  a.repeat=repeat;
  a.dir=m.dir=Math.sign(hero.x-m.x)||m.dir||1;
  a.targetX=hero.x;
  a.targetY=hero.y;
  a.windup=(repeat?.4:.7)*reaction;
}

// Navigation remains shared. A second pass costs another visible warning
// and remains subject to the pack budget, even after a missed roll.
export function thornStep(g,m,s,dt,p,seen,{stage,finish,move,wallStun}) {
  const a=m.ai,h=g.h;
  if(a.jump || a.state==='return') return false;
  if(a.state==='shell' || a.state==='opening') return false;
  if(p.visible && seen.flurry && !a.defenseDelay && a.state!=='attack') {
    stage(m,'shell');
    a.defenseDelay=2.4;
    return true;
  }
  if(a.state==='attack') {
    if(a.move==='bite') {
      if(a.time>=.18) finish(m);
      return true;
    }
    const dx=a.dir*runSpeed*1.8*Math.min(dt,Math.max(0,a.duration-a.time+dt));
    if(move(g,m,dx,0,false,true)) {
      if(solid(g,m.x+a.dir*12.1,m.y-1) || solid(g,m.x+a.dir*12.1,m.y-16)) wallStun(m);
      else finish(m);
    } else if(a.time>=a.duration) {
      const every=[4,2,1,1][g.rules?.mode??1];
      if(!a.repeat && ((a.rollApproaches??1)-1)%every===0 && p.visible && Math.abs(h.x-m.x)<=72 && (!m.pack || m.pack.canAttack)) {
        warn(m,h,0,p.reaction,true);
        stage(m,'warning');
      } else finish(m);
    }
    return true;
  }
  if(a.state==='warning') {
    if(!p.visible) finish(m);
    else if(a.time>=a.windup) {
      // Only launched primary rolls advance the optional-combo cadence.
      if(a.move==='roll' && !a.repeat)a.rollApproaches=(a.rollApproaches??0)+1;
      a.duration=72/(runSpeed*1.8);
      a.startX=m.x;
      m.didHit=false;
      stage(m,'attack');
    }
    return true;
  }
  if(a.state==='recover' && a.time>=s.cooldown) stage(m,'idle');
  const gap=Math.abs(h.x-m.x);
  if(a.state!=='idle' || !p.visible || gap>48 || Math.abs(h.y-m.y)>16 ||
     (m.pack && !m.pack.canAttack) || vertical(g,m,m.y,12,17)!==m.y) return false;
  warn(m,h,gap,p.reaction,false);
  stage(m,'warning');
  return true;
}

export function thornContact(g,m) {
  const dx=(g.h.x-m.x)*m.ai.dir;
  if(m.ai.move==='bite') return dx>=-4 && dx<=32 && g.h.y>=m.y-17 && g.h.y-32<=m.y;
}

export function drawThorn(b,m,x,y) {
  const a=m.ai;
  if(!a) return;
  const d=m.dir||1;
  if(a.state==='shell' || (m.attacking && a.move==='roll')) {
    const angle=a.state==='shell'?0:(m.x-a.startX)/13;
    b.oval(x,y-13,14,13,'512e45');
    b.oval(x,y-14,12,11,'975240');
    for(let i=0;i<10;i++){
      const t=angle+i*Math.PI/5,c=Math.cos(t),s=Math.sin(t);
      const u=x+Math.round(c*10),v=y-13+Math.round(s*10);
      b.line(u,v,x+Math.round(14*c+3*s),y-13+Math.round(13*s-3*c),'ffca81',2);
      if(i%2===0) {
        b.oval(u,v,3,3,'a61e49');
        b.oval(u-1,v-1,1,1,'ff96a3');
      }
    }
    if(m.attacking) b.line(x-14*d,y-3,x-23*d,y-4,'ffcb86');
  } else if(m.warning && a.move==='roll') {
    for(let i=0;i<(a.repeat?2:1);i++) {
      const u=x+d*(18+i*6+Math.round(3*a.time/a.windup));
      for(const sign of [-1,1]) b.line(u,y-12,u-d*4,y-12+sign*4,'ffcf66',2);
    }
  } else if((m.warning || m.attacking) && a.move==='bite') {
    const open=m.warning?5:Math.round(5*Math.abs(1-2*a.time/.18));
    for(const sign of [-1,1]) blade(b,x+16*d,y-10,x+d*(m.warning?24:31),y-10+sign*open,d*sign*3,5,'582936','bb6b47','fff3c0');
  }
}
