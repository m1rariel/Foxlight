import { drawGrab } from './mob-attack-art.js';
import { drawEliteFrame } from './elite-art.js';
import { particleCount, mimicBarOffset } from './combat-feedback.js';
import { CELL } from './grid.js';
import { mobGravity } from './mob-navigation.js';
import { solid } from './terrain.js';
import { runSpeed, aim } from './mob-tactics.js';
import { landmarks } from './landmarks.js';
import { inStorm } from './desert-weather.js';

export { daySeconds as mimicDay } from './calendar.js';
export function ruinAt(g,x) {
  if(!g.mapSpec)return;
  return landmarks(g.map,g.mapSpec.seed).ruins.find(r=>Math.abs(r.x-x)>=6*CELL && Math.abs(r.x-x)<=14*CELL)?.x;
}
export function availableRuin(g,x) {
  const ruin=ruinAt(g,x);
  if(ruin===undefined || (g.encounters.ruinUntil?.[ruin]??0)>g.clock) return;
  if(g.chests?.some(c=>Math.abs(c.x-x)<20) || Math.abs(g.recipeSites?.cache?.x-x)<20) return;
  if(!g.slimes.some(m=>m.id==='mimic' && m.hp>0 && m.respawn<=0 && m.ruin===ruin)) return ruin;
}
export const mimicPhase=m=>m.hp>(m.maxHp??15)*.6?1:m.hp>=(m.maxHp??15)*.3?2:3;
const sequences=[null,['bite','jump','tongue','lid'],['triple','feint','behind'],['rush','bite','combo']];
function warning(g,m,p,seen,ops,move,left) {
  const a=m.ai;
  Object.assign(a,aim(m,g.h,seen));
  m.dir=a.dir;a.mimicMove=move;a.left=left;a.move=move==='tongue'?'grab':move;
  a.windup=mimicPhase(m)===3?.25:.3;
  a.route=null;m.progress=null;
  ops.stage(m,'warning');
}
function launch(g,m,s,ops) {
  const a=m.ai,k=a.mimicMove;
  ops.launch(m,s);
  a.moveRate=2.4;a.duration=.2;a.vx=0;
  if(k==='rush') {a.vx=a.dir*runSpeed*2.7;a.duration=6*CELL/Math.abs(a.vx);}
  if(['triple','jump','combo','behind'].includes(k)) {
    a.duration=k==='jump'?.54:k==='combo'?.33:.4;
    m.vy=-mobGravity*a.duration/2;
    const beyond=k==='behind'?a.dir*36:0;
    const speed=runSpeed*2.7;
    a.vx=Math.max(-speed,Math.min(speed,(a.targetX+beyond-m.x)/a.duration));
  }
  g.sounds?.push('snap');
}
function rest(m,ops,time) {
  m.ai.rest=time;
  m.ai.left=0;
  ops.finish(m);
}
export function mimicStep(g,m,s,dt,p,seen,ops) {
  const a=m.ai,h=g.h,phase=mimicPhase(m);
  if(!m.awake) {
    if(!Number.isFinite(m.hitAt)) {
      if(!p.visible) {a.stormWake=0;return true;}
      if(Math.abs(h.x-m.x)>24 && inStorm(g,m)) {
        a.stormWake=(a.stormWake||0)+dt;
        if(a.stormWake<.25)return true;
      }
    }
    m.awake=true;
    g.sounds?.push('rattle');
  }
  if(p.returning || a.state==='return') return false;
  const allowed=p.visible && m.pack?.canAttack!==false;
  if(a.phase!==phase) {a.phase=phase;a.cycle=0;}
  if(a.state==='shell') {
    if(a.time>=.6) rest(m,ops,.35);
    return true;
  }
  if(a.state==='warning') {
    if(!allowed) rest(m,ops,.45);
    else if(a.time>=a.windup-1e-9) {
      if(a.mimicMove==='lid') ops.stage(m,'shell');
      else if(a.mimicMove==='feint') warning(g,m,p,seen,ops,'behind',1);
      else launch(g,m,s,ops);
    }
    return true;
  }
  if(a.state==='attack') {
    const step=Math.max(0,Math.min(dt,a.duration-a.time+dt));
    const wall=a.vx && ops.move(g,m,a.vx*step,0,false,a.mimicMove==='rush');
    a.moveRate=2.4;
    if(wall) a.vx=0;
    const jumping=['jump','combo','behind','triple'].includes(a.mimicMove);
    if((wall&&!jumping) || (a.time>=a.duration && (!jumping || solid(g,m.x,m.y+1)))) {
      if(a.left>1 && allowed) warning(g,m,p,seen,ops,a.mimicMove,a.left-1);
      else rest(m,ops,a.mimicMove==='tongue'&&!m.didHit?1.2:a.mimicMove==='combo'?1.5:.6);
    }
    return true;
  }
  if(a.state==='recover') {
    if(a.time>=(a.rest??.6)-1e-9) ops.stage(m,'idle');
    return true;
  }
  if(!allowed || a.jump || !solid(g,m.x,m.y+1)) return false;
  const moves=sequences[phase],k=moves[a.cycle%moves.length];
  const range=k==='tongue'?7*CELL:k==='bite'||k==='lid'?36:6*CELL;
  if(Math.abs(h.x-m.x)>range || Math.abs(h.y-m.y)>2*CELL) {
    ops.travel(g,m,s,dt,h.x,h.y,p,false,true,false);return true;
  }
  a.cycle++;
  warning(g,m,p,seen,ops,k,k==='triple'?3:k==='combo'?4:1);
  return true;
}
export function mimicContact(g,m) {
  const a=m.ai,dx=(g.h.x-m.x)*a.dir,dy=g.h.y-m.y;
  if(dy<-17 || dy>32)return false;
  if(a.mimicMove==='tongue') return dx>=0 && dx<=7*CELL*Math.min(1,a.time/.12);
  if(a.mimicMove==='bite') return dx>=-6 && dx<=36;
  if(a.mimicMove==='rush') return Math.abs(dx)<18;
  return m.vy>=0 && Math.abs(dx)<19;
}
export function drawDisguise(b,x,y,t) {
  const phase=t%3.6, twitch=phase>3.15?Math.round(Math.sin(phase*48)):0;
  x+=twitch;
  b.r(x-12,y-13,24,13,'301d35');b.r(x-10,y-11,20,9,'844333');
  b.r(x-11,y-5,22,2,'b4723c');
  const lid=y-17-(phase>3.3?2:0);
  b.r(x-12,lid,24,7,'301d35');b.r(x-10,lid+1,20,4,'aa633a');
  for(const d of [-8,7]) b.r(x+d,lid+1,2,5,'d4a054');
  b.r(x-2,y-12,5,5,'d5a14b');b.p(x,y-10,'41212d');
}

export function drawMimic(b, m, x, y, t, options={}) {
  const a = m.ai;
  if(options.bars!==false) {
    const bar=y-mimicBarOffset(m);
    b.r(x - 25, bar, 50, 6, "351e32");
    b.r(x - 24, bar + 1, Math.ceil(48 * Math.min(1, m.hp / (m.maxHp ?? 15))), 4, "df7244");
    for (const n of [14, 29]) b.r(x - 24 + n, bar + 1, 1, 4, "ffdf82");
    if(options.elite!==false)drawEliteFrame(b,m,x-25,bar,50,6);
  }
  if(!a || m.stun>0 || m.freeze>0)return;
  if(a.state==='shell') { drawDisguise(b,x,y,0);return; }
  if(!m.attacking && !m.warning)return;
  const d=a.dir;
  if(a.mimicMove==='tongue') {
    if(m.warning) for(let i=1;i<=7;i++) b.p(x+d*CELL*i,y-11,'ff8b84');
    else if(!m.didHit) drawGrab(b,x,y,x+d*Math.round(7*CELL*Math.min(1,a.time/.12)),y-10,t,m);
  }
  if(m.warning) {
    b.star(x+9*d,y-19,2+Math.round(3*a.time/a.windup),'fff59d');
    if(a.mimicMove==='feint') b.star(x-9*d,y-20,3,'e6b66b');
  } else {
    for (let i = 0; i < 4; i++) {
      const u = x - d * (7 + 8 * i), v = y - 6 - Math.round(9 * Math.abs(Math.sin(t * 14 + i)));
      if(i<particleCount(options.particles,4)) {
        b.oval(u, v, 2, 3, "ffb842");
        b.p(u, v - 1, "fff59d");
      }
      if (a.vx && options.trails!==false) b.line(u, v + 6, u - 7 * d, v + 6, "dd8246");
    }
  }
}
