import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { aim, runSpeed } from './mob-tactics.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { applyCondition } from './conditions.js';
import { solid } from './terrain.js';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const radius=4*CELL;
function begin(g,m,s,perception,seen,ops,kind) {
  const a=m.ai;
  Object.assign(a,aim(m,g.h,seen));
  if(kind==='angle') a.targetY=g.h.y-32;
  a.jungleMove=kind;
  a.jungleOriginY=m.y;
  a.jungleAway=Math.sign(m.x-g.h.x)||-a.dir;
  a.jungleHit=false;
  a.windup=s.windup*perception.reaction;
  a.route=null;m.progress=null;m.dir=a.dir;
  ops.stage(m,'warning');
}
function launch(m,s,ops) {
  const a=m.ai,kind=a.jungleMove;
  // Both species commit to the point shown during their tell.
  const dx=a.targetX-m.x,dy=a.targetY-m.y,d=Math.hypot(dx,dy)||1;
  ops.launch(m,s);
  a.moveRate=2;
  if(kind==='flash') {a.vx=a.vy=0;a.duration=.28;}
  else if(kind==='lunge') {
    a.vx=a.dir*runSpeed*1.8;a.vy=0;
    a.duration=Math.min(.4,(Math.abs(dx)+18)/Math.abs(a.vx));
  } else {
    a.vx=dx/d*runSpeed*1.8;a.vy=dy/d*runSpeed*1.8;
    a.duration=Math.min(.75,(d+18)/(runSpeed*1.8));
  }
}
function flash(g,m) {
  const h=g.h,a=m.ai;
  if(a.pulsed) return;
  a.pulsed=true;
  if(g.noclip || g.respawn>0 || h.hp<=0 || mobProtected(g,h.x) || mobProtected(g,m.x) ||
    Math.hypot(h.x-m.x,h.y-16-(m.y-8))>radius ||
    !mobLineOfSight(g,m.x,m.y-8,h.x,h.y-16)) return;
  applyCondition(h,'blind');
  if(h.shadow>0) return;
  // A flash reveals only this observed position, not subsequent hidden movement.
  for(const other of g.slimes??[]) {
    if(other===m || other.hp<=0 || other.respawn>0 || mobProtected(g,other.x) ||
      Math.hypot(other.x-m.x,other.y-m.y)>10*CELL ||
      !mobLineOfSight(g,other.x,other.y-8,h.x,h.y-16)) continue;
    other.heard={x:h.x,y:h.y,until:g.t+1.8};
  }
}

export function jungleAirStep(g,m,s,dt,perception,seen,ops) {
  if(!['heron','dragonfly'].includes(m.id)) return false;
  const a=m.ai,h=g.h,bird=m.id==='heron';
  if(perception.returning || a.state==='return') return false;
  if(!perception.engaged && !['warning','attack','recover'].includes(a.state)) return false;
  if(a.state==='evade') {
    ops.move(g,m,a.jungleAway*runSpeed*dt,-90*dt);
    if(a.time>=.22) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='warning') {
    if(!perception.visible || m.pack?.canAttack===false) {a.jungleSecond=false;ops.finish(m);}
    else if(a.time>=a.windup) launch(m,s,ops);
    return true;
  }
  if(a.state==='attack') {
    if(a.jungleMove==='flash') flash(g,m);
    const step=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    const oldY=m.y,dy=a.vy*step;
    const wall=ops.move(g,m,a.vx*step,dy);
    const stopped=wall || Math.abs(m.y-oldY-dy)>.01;
    a.moveRate=2;
    if(stopped || a.time>=a.duration) {
      if(!bird && a.jungleMove==='dash' && a.jungleSecond && !wall && perception.visible && m.pack?.canAttack!==false) {
        // The follow-up has its own stationary tell; it never turns mid-flight.
        begin(g,m,s,perception,seen,ops,'angle');
        a.jungleSecond=false;
      } else {
        a.jungleStuck=bird && !a.jungleHit;
        a.jungleCycle=(a.jungleCycle||0)+1;
        a.jungleSecond=false;
        ops.finish(m);
      }
    }
    return true;
  }
  if(a.state==='recover') {
    // A missed beak remains lodged, giving a real stationary retaliation window.
    if(!a.jungleStuck) {
      const ty=Math.min(a.jungleOriginY??m.y,m.homeY??m.y);
      ops.move(g,m,(a.jungleAway||1)*(bird?34:60)*dt,clamp(ty-m.y,-85*dt,85*dt));
    }
    if(a.time>=s.cooldown) {a.jungleStuck=false;ops.stage(m,'idle');}
    return true;
  }
  if(!perception.visible) return false;
  const dx=Math.abs(h.x-m.x),dy=Math.abs(h.y-8-m.y),holding=m.pack?.canAttack===false;
  if(dx<24 && dy<30 && !holding) {
    a.jungleAway=Math.sign(m.x-h.x)||-m.dir||1;
    a.jungleMove='evade';ops.stage(m,'evade');return true;
  }
  const cycle=a.jungleCycle||0;
  const grounded=solid(g,m.x,m.y+1);
  const kind=bird?(grounded && dx<=3*CELL?'lunge':'dive'):cycle%3===2?'flash':'dash';
  const ty=bird?h.y-4*CELL:h.y-2*CELL+Math.sin((g.t||0)*3+(m.phase||0))*CELL;
  const low=kind==='lunge';
  const ready=!holding && dx<=(kind==='flash'?radius-8:3*CELL) &&
    (low?dy<24:bird?m.y<h.y-32:Math.abs(m.y-ty)<20);
  if(ready) {
    begin(g,m,s,perception,seen,ops,kind);
    a.jungleSecond=!bird && kind==='dash' && cycle%3===1;
    return true;
  }
  let tx=bird?aim(m,h,seen).targetX:h.x+(Math.sign(m.x-h.x)||-m.dir||1)*2.5*CELL;
  let targetY=ty;
  if(holding) {tx=m.pack.x;targetY=m.pack.y;}
  ops.travel(g,m,s,dt,tx,targetY,perception,false,true,false);
  return true;
}

// Shared protection and line-of-sight checks run before this hook.
export function jungleAirContact(g,m) {
  if(!['heron','dragonfly'].includes(m.id) || !m.ai?.jungleMove) return undefined;
  const a=m.ai,h=g.h;
  if(['flash','evade'].includes(a.jungleMove)) return false;
  const hit=Math.abs(h.x-m.x)<18 && h.y>=m.y-17 && h.y-32<=m.y;
  if(hit) a.jungleHit=true;
  return hit;
}

export function drawJungleAir(b,m,x,feet,cam,g,trails=true) {
  if(!['heron','dragonfly'].includes(m.id) || m.respawn>0 || m.hp<=0 || m.stun>0 || m.freeze>0) return;
  const a=m.ai;if(!a?.jungleMove) return;
  const dir=a.dir||m.dir||1,color=m.id==='heron'?'dcebd3':'f5eaa1';
  if(m.warning) {
    const spread=8+Math.floor((a.time||0)*12)%3;
    for(const side of [-1,1]) blade(b,x-dir*8,feet-15,x-dir*18,feet-15+side*spread,side*dir*3,5,'2f4350','769d93',color);
    // During a flash the lower wings open as well.
    if(a.jungleMove==='flash') {
      for(const wing of [-1,1]) blade(b,x-dir*12,feet-8,x-dir*22,feet-8+wing*spread,wing*dir*3,4,'5c5552','c4a664','fff3ac');
    } else if(Number.isFinite(a.targetX) && Number.isFinite(a.targetY) &&
      mobLineOfSight(g,m.x,m.y-8,a.targetX,a.targetY-8)) {
      const tx=a.targetX-cam,ty=a.targetY-8;
      b.line(tx-3,ty,tx+3,ty,color);b.line(tx,ty-3,tx,ty+3,color);
    }
  } else if(m.attacking) {
    if(a.jungleMove==='flash') {
      // Local rays leave both sides of the route unobscured.
      for(let i=0;i<8;i++) {
        const angle=i*Math.PI/4,r=16+(a.time||0)*80;
        b.line(x+Math.cos(angle)*r,feet-8+Math.sin(angle)*r,
          x+Math.cos(angle)*(r+8),feet-8+Math.sin(angle)*(r+8),color);
      }
    } else {
      const speed=Math.hypot(a.vx,a.vy)||1;
      if(trails) for(let i=0;i<3;i++) b.line(x-a.vx/speed*(12+i*5),feet-8-a.vy/speed*(12+i*5),
        x-a.vx/speed*(17+i*5),feet-8-a.vy/speed*(17+i*5),i?'7d9e91':color);
      blade(b,x+dir*6,feet-8,x+dir*19,feet-5,-dir*2,5,'493754','b78250',color);
    }
  } else if(a.jungleStuck && a.state==='recover' && a.time<.9) {
    blade(b,x+dir*8,feet-6,x+dir*14,feet,-dir*2,5,'493754','b78250',color);
    b.line(x+dir*10,feet+1,x+dir*18,feet+1,'8d9a71');
  }
}
