import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { horizontal, solid, vertical } from './terrain.js';
import { iceUnderfoot, dropAhead } from './mob-navigation.js';
import { aim, runSpeed } from './mob-tactics.js';
import { sporeRate } from './spores.js';

const belongs=m=>m.id==='ibex' || m.id==='golem';
const allowed=(m,p)=>p.visible && !p.returning && m.pack?.canAttack!==false;
const overlap=(h,m)=>h.y>=m.y-17 && h.y-32<=m.y;

function tell(g,m,s,p,seen,ops,kind,repeat=false) {
  const a=m.ai,face=m.dir||1;
  Object.assign(a,aim(m,g.h,seen));
  if(kind==='kick') a.dir=face;
  a.heavyMove=kind;a.heavyRepeat=repeat;
  a.windup=({charge:.8,horn:.8,kick:.8,slam:1.1,rock:1.2,sweep:1.25})[kind]*(p.reaction??1);
  a.heavyDistance=Math.max(5,Math.min(9,Math.ceil(Math.abs(a.targetX-m.x)/CELL)+1))*CELL;
  a.route=null;a.slide=0;a.walkVx=0;a.heavyBrake=0;m.progress=null;m.dir=a.dir;
  ops.stage(m,'warning');
}
function begin(g,m,s,ops) {
  const a=m.ai;
  ops.launch(m,s);
  a.vx=a.vy=0;
  a.duration=({horn:.3,kick:.26,slam:.7,rock:.25,sweep:.5})[a.heavyMove]??.5;
  if(a.heavyMove==='charge') {
    a.vx=a.dir*runSpeed*1.8;a.moveRate=2;
    a.duration=a.heavyDistance/Math.abs(a.vx);
    a.heavyTravel=0;
  }
  if(a.heavyMove==='slam') {
    a.heavyWaveX=m.x+a.dir*16;a.heavyWaveY=m.y;a.heavyWaveStopped=false;
  }
  if(a.heavyMove==='rock') ops.shoot(g,m,'rock',a.targetX,a.targetY);
}
function finish(m,ops) {
  m.ai.heavyCycle=(m.ai.heavyCycle||0)+1;
  ops.finish(m);
}

export function heavyStep(g,m,s,dt,p,seen,ops) {
  if(!belongs(m)) return false;
  const a=m.ai,h=g.h;
  if(p.returning || a.state==='return') {a.heavyRepeat=false;a.heavyBrake=0;return false;}
  if(a.jump) return false;
  if(a.state==='warning' && a.heavyMove) {
    if(!allowed(m,p)) {a.heavyRepeat=false;finish(m,ops);}
    else if(a.time+1e-9>=a.windup) begin(g,m,s,ops);
    return true;
  }
  if(a.state==='attack' && a.heavyMove) {
    const active=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    if(a.heavyMove==='charge') {
      const dx=a.dir*Math.min(Math.abs(a.vx)*active*sporeRate(m),Math.max(0,a.heavyDistance-a.heavyTravel)),before=m.x,wanted=before+dx;
      const boundary=horizontal(g,m,wanted,12,17);
      if(ops.move(g,m,dx,0,false,true)) {
        a.heavyRepeat=false;a.heavyBrake=0;
        if(Math.abs(boundary-wanted)>.01) ops.wallStun(m);
        else finish(m,ops);
        return true;
      }
      a.heavyTravel+=Math.abs(m.x-before);
    } else if(a.heavyMove==='slam' && !a.heavyWaveStopped) {
      const next=a.heavyWaveX+a.dir*140*active;
      if(solid(g,next,a.heavyWaveY-3) || !solid(g,next,a.heavyWaveY+2)) a.heavyWaveStopped=true;
      else a.heavyWaveX=next;
    }
    if(a.time+1e-9>=a.duration || (a.heavyMove==='charge' && a.heavyTravel>=a.heavyDistance-1e-9)) {
      if(a.heavyMove==='charge' && m.grounded) a.heavyBrake=a.vx*.6;
      finish(m,ops);
    }
    return true;
  }
  if(a.state==='recover' && a.heavyMove) {
    if(a.heavyBrake) {
      const speed=a.heavyBrake,decay=(iceUnderfoot(g,m)?180:700)*dt;
      a.heavyBrake=Math.sign(speed)*Math.max(0,Math.abs(speed)-decay);
      if(ops.move(g,m,(speed+a.heavyBrake)*dt/2,0,false,true)) a.heavyBrake=0;
    }
    if(a.time>=s.cooldown && !a.heavyBrake) {
      if(a.heavyRepeat && allowed(m,p)) tell(g,m,s,p,seen,ops,'charge',false);
      else {a.heavyMove=null;ops.stage(m,'idle');}
    }
    return true;
  }
  if(a.state!=='idle' || !allowed(m,p) || vertical(g,m,m.y,12,17)!==m.y) return false;
  const gap=Math.abs(h.x-m.x),dy=h.y-m.y;
  if(dy>CELL || dy<-2*CELL) return false;
  if(m.id==='ibex') {
    if(gap>9*CELL) return false;
    const direction=Math.sign(h.x-m.x);
    // Approach a fissure through the shared route/jump solver rather than
    // winding up a run that can only stop at its lip. The solver checks the
    // complete arc and refuses a low ceiling.
    for(let x=m.x;direction && direction*(h.x-x)>0;x+=direction*CELL) {
      if(dropAhead(g,{x,y:m.y},direction)) {
        ops.travel(g,m,s,dt,h.x,h.y,p,false,true,false);return true;
      }
    }
    const behind=(h.x-m.x)*(m.dir||1)<0;
    const kind=behind && gap<=42?'kick':gap<=42?'horn':'charge';
    tell(g,m,s,p,seen,ops,kind,kind==='charge' && m.hp<=(m.maxHp??s.hp)*.3);
  } else {
    if(gap>8*CELL) return false;
    const kind=gap>4*CELL?'rock':(a.heavyCycle||0)%2?'sweep':'slam';
    tell(g,m,s,p,seen,ops,kind);
  }
  return true;
}

// Shared contact enforces protected zones, line of sight and one hit per move.
export function heavyContact(g,m) {
  if(!belongs(m) || !m.ai?.heavyMove) return undefined;
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  switch(a.heavyMove) {
    case 'charge': return Math.abs(dx)<20 && overlap(h,m);
    case 'horn': return dx>=-6 && dx<=42 && h.y>=m.y-40 && h.y-32<=m.y;
    case 'kick': return dx<=6 && dx>=-42 && overlap(h,m);
    case 'rock': return false;
    case 'sweep': return dx>=-10 && dx<=58 && overlap(h,m);
    case 'slam': return !a.heavyWaveStopped && Math.abs(h.x-a.heavyWaveX)<=13 &&
      h.y>=a.heavyWaveY-8 && h.y-32<=a.heavyWaveY && solid(g,a.heavyWaveX,a.heavyWaveY+2);
    default: return undefined;
  }
}

// The shared poise break exposes the core for the actual stun interval. Retain
// fractions through shellRemainder, already used by other armoured encounters.
export function heavyDamage(m,power) {
  if(m.id!=='golem') return power;
  if(m.stun>0) return power*2;
  const total=(m.shellRemainder||0)+power*50;
  m.shellRemainder=total%100;
  return Math.floor(total/100);
}

export function drawHeavy(b,m,x,feet,cam,g,trails=true) {
  if(!belongs(m) || m.hp<=0 || m.respawn>0) return;
  if(m.id==='golem' && m.stun>0) {
    b.line(x-11,feet-20,x-6,feet-7,'9aafbf',3);
    b.line(x+11,feet-20,x+6,feet-7,'9aafbf',3);
    b.star(x,feet-13,5,'d0fcff');b.star(x,feet-13,2,'ffffff');
    return;
  }
  if(m.freeze>0 || m.stun>0) return;
  const a=m.ai;
  if(!a?.heavyMove || (!m.warning && !m.attacking && !a.heavyBrake)) return;
  const d=a.dir||m.dir||1,w=m.warning,c=w?'e7f8ff':'a7d9ee';
  if(m.id==='ibex') {
    if(a.heavyMove==='charge') {
      if(w) {
        const hoof=Math.floor(a.time*12)%2?3:0;
        b.line(x+d*7,feet-1-hoof,x+d*14,feet-1-hoof,c,2);
        for(let i=0;i<3;i++) b.r(x-d*(6+i*5),feet-1,3,2,'a3bfd0');
      } else if(trails) for(let i=0;i<3;i++) b.line(x-d*(14+i*7),feet-5-i*3,x-d*(20+i*7),feet-5-i*3,c);
    } else if(a.heavyMove==='horn') {
      const lift=w?5:5+Math.round(Math.sin(Math.PI*Math.min(1,a.time/a.duration))*22);
      blade(b,x+d*8,feet-12,x+d*29,feet-12-lift,d*6,8,'324363','779bad',c);
    } else if(a.heavyMove==='kick') {
      const reach=w?15:35;
      for(const offset of [0,5]) {
        blade(b,x-d*5,feet-5-offset,x-d*reach,feet-11-offset,-d*4,6,'31384f','66839b',c);
        b.line(x-d*reach,feet-11-offset,x-d*(reach-1),feet-14-offset,'39445a',4);
      }
    }
    return;
  }
  if(a.heavyMove==='rock') {
    const lift=w?Math.round(8+8*a.time/a.windup):4;
    b.oval(x+d*12,feet-16-lift,6,5,'8ba4b4');
    blade(b,x+d*5,feet-13,x+d*12,feet-16-lift,d*4,8,'30425a','627e96',c);
  } else if(a.heavyMove==='sweep') {
    const reach=w?17:Math.round(18+40*Math.sin(Math.PI*Math.min(1,a.time/a.duration)));
    blade(b,x+d*7,feet-19,x+d*reach,feet-14,-d*4,10,'30425a','627e96',c);
    b.oval(x+d*reach,feet-14,8,6,'30425a');
    b.oval(x+d*reach,feet-15,7,4,'8ba4b4');
    b.line(x+d*(reach-3),feet-18,x+d*(reach+3),feet-18,c,2);
  } else if(a.heavyMove==='slam') {
    if(w) {
      blade(b,x+d*7,feet-13,x+d*16,feet-29,d*4,9,'30425a','627e96',c);
      b.oval(x+d*16,feet-29,7,5,'8ba4b4');
      for(let i=0;i<4;i++) b.r(x+d*(17+13*i),feet-1,7,2,c);
    } else if(!a.heavyWaveStopped) {
      const u=a.heavyWaveX-cam,y=a.heavyWaveY;
      b.oval(u,y-3,13,4,'667c91');
      for(let i=-1;i<=1;i++) b.r(u+i*6,y-8+Math.abs(i)*2,3,6,'c4e5f4');
    }
  }
}
