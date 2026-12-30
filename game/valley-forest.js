import { countdown } from './countdown.js';
import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { horizontal, solid, vertical } from './terrain.js';
import { aim } from './mob-tactics.js';
import { iceUnderfoot } from './mob-navigation.js';

// #224. All coordinates belong to the combat action, never to terrain edits.
const meleeOverlap=(h,m)=>h.y>=m.y-17 && h.y-32<=m.y;
const permitted=(m,p)=>p.visible && !p.returning && (!m.pack || m.pack.canAttack);

function tell(g,m,s,p,seen,ops,move,windup,reverse=false) {
  const a=m.ai;
  if(a.walkVx) {a.slide=a.walkVx;a.walkVx=0;}
  ops.stage(m,'warning');
  Object.assign(a,aim(m,g.h,seen));
  if(reverse) a.dir=-m.dir;
  m.dir=a.dir;
  a.move=move;
  a.windup=windup*(p.reaction??1);
  a.startX=m.x; a.startY=m.y;
  if(move==='roots') {
    a.rootX=g.h.x;
    a.rootY=vertical(g,g.h,g.h.y+6*CELL);
    if(!Number.isFinite(a.rootY)) a.rootY=null;
  }
}

function begin(m,s,ops) {
  const a=m.ai,move=a.move;
  if(move==='wake') {m.didHit=false;ops.finish(m);return;}
  ops.launch(m,s);
  if(move!=='charge') {a.vx=0;a.vy=0;}
  a.duration=({tusks:.2,uppercut:.28,wake:.01,claw:.3,wave:.65,roots:.38})[move]??a.duration;
  if(move==='wave') {a.waveX=m.x+a.dir*14;a.waveY=m.y;a.waveStopped=false;}
  if(move!=='wake') a.forestAttacks=(a.forestAttacks||0)+1;
}

export function forestStep(g,m,s,dt,p,seen,ops) {
  if(!['boar','stump'].includes(m.id)) return false;
  const a=m.ai;
  a.barkDelay=countdown(a.barkDelay||0,dt);
  if(!p.engaged) a.awake=false;
  if(p.returning || a.state==='return' || a.jump) return false;

  if(a.state==='shell' && a.move==='bark') {
    if(!p.engaged || a.time>=.55) ops.stage(m,'opening');
    return true;
  }
  if(a.state==='opening' && a.move==='bark') {
    if(a.time>=.65) {a.move=null;ops.stage(m,'idle');}
    return true;
  }
  if(m.id==='stump' && permitted(m,p) && a.awake && seen.flurry && !a.barkDelay &&
      ['idle','warning'].includes(a.state)) {
    a.move='bark';a.barkDelay=2.4;ops.stage(m,'shell');
    return true;
  }
  if(a.state==='warning' && a.move) {
    if(!permitted(m,p)) {if(a.move==='wake')a.awake=false;a.doubleCharge=0;ops.finish(m);}
    else if(a.time+1e-9>=a.windup) begin(m,s,ops);
    return true;
  }
  if(a.state==='attack' && a.move) {
    const active=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    if(a.move==='charge') {
      const wanted=m.x+a.vx*active,wall=horizontal(g,m,wanted,12,17);
      if(ops.move(g,m,a.vx*active,0)) {
        a.doubleCharge=0;
        a.slide=0;
        if(Math.abs(wall-wanted)>.01 && Math.abs(wall-m.x)<.01) ops.wallStun(m);
        else ops.finish(m);
        return true;
      }
    } else if(a.move==='wave' && !a.waveStopped) {
      const next=a.waveX+a.dir*100*active;
      if(solid(g,next,a.waveY-3) || !solid(g,next,a.waveY+2)) a.waveStopped=true;
      else a.waveX=next;
    }
    if(a.time+1e-9>=a.duration) {
      if(a.move==='charge' && s.heavy && m.grounded && iceUnderfoot(g,m)) a.slide=a.vx*.6;
      if(a.move==='charge' && a.doubleCharge && permitted(m,p)) {
        a.doubleCharge=0;
        tell(g,m,s,p,seen,ops,'charge',.55,true);
      } else ops.finish(m);
    }
    return true;
  }
  if(a.state==='recover' && a.move) {
    if(a.time+1e-9>=(a.move==='wake'?.35:s.cooldown)) {a.move=null;ops.stage(m,'idle');}
    return true;
  }
  if(a.state!=='idle' || !permitted(m,p) || vertical(g,m,m.y,12,17)!==m.y ||
      g.h.y-m.y>CELL || m.y-g.h.y>(m.id==='boar'?2*CELL:CELL)) return false;
  const gap=Math.abs(g.h.x-m.x);
  if(m.id==='boar') {
    if(gap>(seen.still?s.reach:3*CELL)) return false;
    const count=a.forestAttacks||0;
    const move=gap<=36 && (count%3===2 || g.h.y<m.y-CELL)?'uppercut':gap<=22?'tusks':'charge';
    a.doubleCharge=move==='charge' && m.hp<(m.maxHp??s.hp)*.3?1:0;
    tell(g,m,s,p,seen,ops,move,move==='charge'?s.windup:move==='tusks'?.45:.7);
  } else {
    if(gap>3*CELL) return false;
    const move=!a.awake?'wake':['claw','wave','roots'][(a.forestAttacks||0)%3];
    if(move==='wake') a.awake=true;
    tell(g,m,s,p,seen,ops,move,move==='wake'?.4:move==='wave'?.7:move==='roots'?1:s.windup);
  }
  m.progress=null;a.route=null;a.replan=0;
  return true;
}

// Called after the shared didHit, safe-zone and line-of-sight checks.
export function forestContact(g,m,s) {
  if(!['boar','stump'].includes(m.id) || !m.ai?.move) return undefined;
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  switch(a.move) {
    case 'wake': case 'bark': return false;
    case 'tusks': return dx>=-6 && dx<=30 && meleeOverlap(h,m);
    case 'uppercut': return dx>=-6 && dx<=42 && h.y>=m.y-40 && h.y-32<=m.y;
    case 'claw': return dx>=-8 && dx<=s.reach+6 && meleeOverlap(h,m);
    case 'wave': return !a.waveStopped && Math.abs(h.x-a.waveX)<=13 &&
      h.y>=a.waveY-8 && h.y-32<=a.waveY && solid(g,a.waveX,a.waveY+2);
    case 'roots': return a.rootY!==null && Number.isFinite(a.rootY) &&
      solid(g,a.rootX,a.rootY+2) && !solid(g,a.rootX,a.rootY-2) &&
      Math.abs(h.x-a.rootX)<=18 && h.y>=a.rootY-32 && h.y-32<=a.rootY;
    default: return undefined;
  }
}

// Integer damage keeps encounter saves valid and carries blocked fractions.
export function forestDamage(m,power) {
  if(m.id!=='stump' || m.ai?.state!=='shell' || m.ai.move!=='bark') return power;
  const total=(m.shellRemainder||0)+power*50;
  m.shellRemainder=total%100;
  return Math.floor(total/100);
}

export function drawForest(b,m,x,feet,cam,g) {
  if(!['boar','stump'].includes(m.id) || m.hp<=0 || m.respawn>0) return;
  const a=m.ai;
  if(!a) return;
  const d=a.dir||m.dir||1,warning=a.state==='warning',attack=a.state==='attack';
  const pulse=Math.sin((g.t||0)*18)>0?'fff0a0':'f3b357';
  if(m.id==='boar') {
    if(warning) {
      blade(b,x+d*9,feet-6,x+d*(a.move==='charge'?33:22),feet-6,d*3,6,'753e32','dea965',pulse);
      if(a.move==='uppercut') blade(b,x+d*19,feet-6,x+d*22,feet-27,d*6,5,'753e32','dea965',pulse);
      if(a.move==='charge') for(let i=0;i<3;i++) b.r(x-d*(8+i*5),feet-1,3,2,'bb9766');
    }
    if(attack && a.move==='uppercut') {
      const lift=Math.round(Math.sin(Math.PI*Math.min(1,a.time/a.duration))*20);
      blade(b,x+d*10,feet-7,x+d*22,feet-8-lift,d*5,7,'794337','df9c60','fff2cc');
    } else if(attack && a.move==='tusks') blade(b,x+d*9,feet-10,x+d*26,feet-12,d*4,7,'794337','df9c60','fff2cc');
    return;
  }
  if(a.move==='bark' && a.state==='shell') {
    b.oval(x,feet-11,14,12,'583b31');
    for(const offset of [-8,-2,5]) b.line(x+offset,feet-21,x+offset-2,feet-2,'a17a4e',2);
    b.oval(x,feet-24,10,3,'769044');
  }
  if(a.move==='wake' && warning) {
    for(const side of [-1,1]) b.line(x+side*8,feet-12,x+side*14,feet-18,pulse,2);
    b.oval(x,feet-13,5,2,'f3b357');
  }
  if(a.move==='claw' && (warning || attack)) {
    const reach=attack?Math.round(14+Math.sin(Math.PI*a.time/a.duration)*20):17;
    for(let i=0;i<3;i++) blade(b,x+d*9,feet-15+i*4,x+d*(reach-i),feet-17+i*4,-d*3,4,'583b31','ac7347',warning?pulse:'ecdaa8');
  }
  if(a.move==='wave' && (warning || attack)) {
    if(warning) for(let i=0;i<3;i++) b.r(x+d*(14+i*9),feet-2,5,2,pulse);
    else if(!a.waveStopped) {
      const u=a.waveX-cam;
      b.oval(u,a.waveY-3,12,4,'927250');b.oval(u,a.waveY-5,7,3,'d4b573');
    }
  }
  if(a.move==='roots' && a.rootY!==null && Number.isFinite(a.rootY) && (warning || attack)) {
    const u=a.rootX-cam,y=a.rootY;
    for(const side of [-1,1]) {
      b.line(u,y-1,u+side*9,y-4,warning?pulse:'46372b',2);
      b.line(u+side*9,y-4,u+side*17,y-1,warning?pulse:'46372b');
      if(attack) {
        const lift=Math.round(Math.sin(Math.PI*Math.min(1,a.time/a.duration))*30);
        blade(b,u+side*11,y,u+side*7,y-lift,-side*3,7,'46372b','70583a','cb9b58');
        blade(b,u+side*7,y-lift,u+side*14,y-lift-3,-side*2,4,'384335','779342','c3db70');
      }
    }
  }
}
