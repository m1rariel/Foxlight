import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { mobGravity } from './mob-navigation.js';
import { vertical } from './terrain.js';

function tell(g,m,s,p,ops,move) {
  const a=m.ai;
  a.move=move;
  a.dir=m.dir=Math.sign(g.h.x-m.x)||m.dir||1;
  a.targetX=g.h.x;
  a.targetY=g.h.y-16;
  a.windup=s.windup*p.reaction;
  a.route=null;
  m.progress=null;
  ops.stage(m,'warning');
}

export function marshStep(g,m,s,dt,p,seen,ops) {
  const a=m.ai;
  if(a.jump || p.returning || a.state==='return') return false;
  const can=p.visible && (!m.pack || m.pack.canAttack);
  const frog=m.id==='frog';
  if(a.state==='idle') {
    const gap=Math.abs(g.h.x-m.x);
    if(!can || vertical(g,m,m.y,12,17)!==m.y || g.h.y-m.y>CELL ||
       m.y-g.h.y>(frog?2:1)*CELL || gap>(frog?8:3)*CELL) return false;
    const shoot=frog && (gap>5*CELL || a.nextBubble);
    tell(g,m,s,p,ops,!frog?'lunge':shoot?'bubble':'leap');
    a.follow=false;
    return true;
  }
  if(a.state==='warning') {
    if(!can || m.hurt>0) {ops.finish(m);return true;}
    if(a.time+1e-9<a.windup) return true;
    if(a.move==='bubble') {
      ops.shoot(g,m,'bubble',a.targetX,a.targetY);
      a.duration=.18;
      m.didHit=false;
      a.nextBubble=false;
      ops.stage(m,'attack');
    } else {
      ops.launch(m,s);
      if(frog) {
        const distance=Math.max(4*CELL,Math.min(6*CELL,Math.abs(a.targetX-m.x)+CELL));
        a.duration=.82;
        a.vx=a.dir*distance/a.duration;
        m.vy=-mobGravity*a.duration/2;
        ops.move(g,m,a.vx*dt,0);
        a.nextBubble=true;
      }
    }
    return true;
  }
  if(a.state==='attack') {
    if(a.move==='bubble') {
      if(a.time>=a.duration) ops.finish(m);
    } else if(a.move==='splash') {
      if(a.time>=.2) {
        if(!a.follow && m.hp<=(m.maxHp??s.hp)/2 && can && m.grounded) {
          tell(g,m,s,p,ops,'leap');
          a.follow=true;
        } else ops.finish(m);
      }
    } else if(frog) {
      if(m.grounded && m.vy>=0) {
        a.move='splash';
        ops.stage(m,'attack');
      } else if(a.time<a.duration) ops.move(g,m,a.vx*Math.min(dt,a.duration-a.time),0);
    } else {
      const wall=ops.move(g,m,a.vx*Math.min(dt,Math.max(0,a.duration-a.time+dt)),0,false,true);
      if(wall || a.time>=a.duration) {
        if(!m.didHit) a.move='hide';
        ops.finish(m);
      }
    }
    return true;
  }
  if(a.state==='recover') {
    if(!frog && a.move==='hide') ops.move(g,m,Math.max(-70,Math.min(70,m.home-m.x))*dt,0,true);
    if(a.time>=s.cooldown) {a.move=null;ops.stage(m,'idle');}
    return true;
  }
  return false;
}

export function marshContact(g,m) {
  const h=g.h, a=m.ai;
  if(a.move==='bubble') return false;
  if(a.move==='splash') return Math.abs(h.x-m.x)<=28 && h.y>=m.y-12 && h.y-32<=m.y;
  if(m.id==='frog' && m.vy<=0) return false;
  return Math.abs(h.x-m.x)<18 && h.y>=m.y-17 && h.y-32<=m.y;
}

export function drawMarshAttack(b,m,x,y) {
  const a=m.ai;
  if(!a) return;
  if(m.id==='leech') {
    if(a.move==='hide' && a.state==='recover') {
      b.oval(x,y-2,13,3,'234941');
      b.line(x-10,y-3,x+8,y-3,'7cba76');
      b.r(x+m.dir*5,y-5,2,2,'f5dfa1');
    } else if(m.attacking) {
      blade(b,x-m.dir*6,y-9,x-m.dir*18,y-6,m.dir*3,6,'244342','418b7c','73dfc8');
    }
    return;
  }
  if(m.warning && a.move==='bubble') {
    const r=3+Math.round(6*a.time/a.windup);
    const u=x+m.dir*9;
    b.oval(u,y-11,r+1,r+1,'244238');
    b.oval(u,y-11,r,r,'95cc47');
    b.r(u-2,y-10-r,3,2,'efff9c');
  } else if(m.warning && a.move==='leap') {
    for(const side of [-1,1]) blade(b,x+side*5,y-4,x+side*15,y-2,-side*3,5,'244238','6a973c','bade54');
    blade(b,x+m.dir*10,y-18,x+m.dir*17,y-24,-m.dir*2,4,'244238','95cc47','efff9c');
  } else if(m.attacking && a.move==='splash') {
    const t=a.time/.2;
    for(const side of [-1,1]) for(let i=0;i<5;i++) {
      const u=x+side*Math.round(6+(9+i*3)*t),v=y-2-Math.round((8+i%3*3)*4*t*(1-t));
      b.oval(u,v,2,3,'609e38');
      b.r(u-1,v-2,2,2,'ebff85');
    }
  }
}
