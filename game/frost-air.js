import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { runSpeed } from './mob-tactics.js';
import { solid } from './terrain.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';

const belongs=m=>m.id==='owl'||m.id==='bat';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const allowed=(m,p)=>p.visible&&!p.returning&&m.pack?.canAttack!==false;
const waveSpeed=150, waveRange=8*CELL;

function tell(g,m,p,ops,kind,follow=false) {
  const a=m.ai;
  ops.stage(m,'warning');
  a.frostAirMove=kind;a.frostAirFollow=follow;
  a.targetX=g.h.x;a.targetY=g.h.y-16;
  a.dir=m.dir=Math.sign(a.targetX-m.x)||m.dir||1;
  a.windup=({dive:.7,spin:.55,feathers:1,swoop:.6,wave:.85})[kind]*(p.reaction??1);
  a.route=null;m.progress=null;
}
function relay(g,m) {
  const h=g.h;
  if(h.shadow>0 || g.noclip || h.hp<=0 || mobProtected(g,h.x) ||
    !mobLineOfSight(g,m.x,m.y-8,h.x,h.y-16)) return;
  for(const other of g.slimes??[]) {
    if(other===m || other.id!=='bat' || other.hp<=0 || other.respawn>0 || mobProtected(g,other.x) ||
      Math.hypot(other.x-m.x,other.y-m.y)>10*CELL ||
      !mobLineOfSight(g,other.x,other.y-8,h.x,h.y-16)) continue;
    other.heard={x:h.x,y:h.y,until:g.t+1.8};
  }
}
function launch(g,m,s,ops) {
  const a=m.ai,kind=a.frostAirMove;
  ops.launch(m,s);
  const dx=a.targetX-m.x,dy=a.targetY-(m.y-8),length=Math.hypot(dx,dy)||1;
  a.vx=dx/length*runSpeed*1.8;a.vy=dy/length*runSpeed*1.8;
  a.frostAirOriginX=m.x;a.frostAirOriginY=m.y;
  a.duration=Math.min(.8,(length+24)/(runSpeed*1.8));a.moveRate=2;
  if(kind==='feathers'||kind==='wave') {
    a.vx=a.vy=0;a.moveRate=1;
    a.duration=kind==='wave'?waveRange/waveSpeed:.25;
    a.frostAirAngle=Math.atan2(dy,dx);
    if(kind==='feathers') {
      const angle=Math.atan2(a.targetY-(m.y-14),dx);
      for(const spread of [-.22,0,.22]) ops.shoot(g,m,'feather',m.x+Math.cos(angle+spread)*128,m.y-14+Math.sin(angle+spread)*128);
    } else relay(g,m);
  }
}
function ceilingFeet(g,m) {
  for(let y=m.y-18;y>=g.map.top;y-=4)
    if(solid(g,m.x,y)) return Math.floor(y/CELL)*CELL+CELL+17;
  return Math.max(g.map.top+32,m.homeY??m.y);
}

export function frostAirStep(g,m,s,dt,p,seen,ops) {
  if(!belongs(m)) return false;
  const a=m.ai,h=g.h,owl=m.id==='owl';
  if(p.returning || a.state==='return') return false;
  const noise=m.heard;
  if(!owl && noise?.until>g.t) {
    a.frostAirEarsUntil=g.t+.8;
    a.frostAirEarDir=Math.sign(noise.x-m.x)||m.dir||1;
  }
  if(a.state==='warning') {
    if(!allowed(m,p)) {a.frostAirFollow=false;ops.finish(m);}
    else if(a.time+1e-9>=a.windup) launch(g,m,s,ops);
    return true;
  }
  if(a.state==='attack') {
    const step=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    const moving=!['feathers','wave'].includes(a.frostAirMove);
    const oldY=m.y;
    const oscillation=a.frostAirMove==='swoop'?Math.sin(a.time*12)*35:0;
    const dy=(a.vy+oscillation)*step;
    const wall=moving&&ops.move(g,m,a.vx*step,dy);
    const stopped=moving&&(wall||Math.abs(m.y-oldY-dy)>.01);
    if(stopped || a.time+1e-9>=a.duration) {
      if(owl && a.frostAirMove==='dive' && !a.frostAirFollow &&
        (a.frostAirCycle||0)%3===0 && !wall && allowed(m,p)) {
        tell(g,m,p,ops,'spin',true);
      } else {
        a.frostAirFollow=false;a.frostAirCycle=(a.frostAirCycle||0)+1;
        ops.finish(m);
      }
    }
    return true;
  }
  if(a.state==='recover') {
    const ty=owl?Math.min(m.homeY??h.y-64,h.y-64):ceilingFeet(g,m);
    ops.move(g,m,0,clamp(ty-m.y,-85*dt,85*dt));
    if(a.time+1e-9>=s.cooldown && (owl || Math.abs(ty-m.y)<2 || a.time>=2)) ops.stage(m,'idle');
    return true;
  }
  if(a.state!=='idle') return false;
  if(!p.engaged) return false;
  if(!p.visible) {
    if(!owl && Number.isFinite(p.targetX))
      ops.travel(g,m,s,dt,p.targetX,ceilingFeet(g,m),p,false,true,false);
    return true;
  }
  const holding=m.pack?.canAttack===false;
  const cycle=a.frostAirCycle||0;
  const kind=owl?['dive','spin','feathers'][cycle%3]:cycle%2?'wave':'swoop';
  const behind=(m.x-h.x)*(h.face||1)<-CELL;
  const dx=Math.abs(h.x-m.x),dy=Math.abs(h.y-16-(m.y-8));
  const ready=!holding && dx<=6*CELL && dy<=(kind==='feathers'||kind==='wave'?5*CELL:4*CELL) &&
    (kind!=='swoop'||Math.abs(m.y-(h.y-8))<6) &&
    (!owl || kind!=='dive' || behind);
  if(ready) {tell(g,m,p,ops,kind);return true;}
  let tx=owl?h.x-(h.face||1)*2.5*CELL:h.x+(Math.sign(m.x-h.x)||1)*3*CELL;
  let ty=owl?h.y-4*CELL:kind==='swoop'?h.y-8+Math.sin((g.t||0)*4)*4:h.y-2*CELL+Math.sin((g.t||0)*4)*CELL;
  if(holding) {tx=m.pack.x;ty=m.pack.y;}
  ops.travel(g,m,s,dt,tx,ty,p,false,true,false);
  return true;
}

// The caller supplies shared protection, line of sight and one-hit arbitration.
export function frostAirContact(g,m) {
  if(!belongs(m)||!m.ai?.frostAirMove) return undefined;
  const a=m.ai,h=g.h;
  if(a.frostAirMove==='feathers') return false;
  if(a.frostAirMove==='wave') {
    const dx=h.x-m.x,dy=h.y-16-(m.y-8),distance=Math.hypot(dx,dy);
    const angle=Math.atan2(dy,dx)-a.frostAirAngle;
    const deviation=Math.atan2(Math.sin(angle),Math.cos(angle));
    const radius=Math.min(waveRange,a.time*waveSpeed);
    return Math.abs(deviation)<.32 && Math.abs(distance-radius)<=12;
  }
  return Math.abs(h.x-m.x)<18 && h.y>=m.y-17 && h.y-32<=m.y;
}

export function drawFrostAir(b,m,x,feet,cam,g,trails=true) {
  if(!belongs(m)||m.respawn>0||m.hp<=0||m.stun>0||m.freeze>0) return;
  const a=m.ai;if(!a) return;
  const dir=a.dir||m.dir||1,color=m.id==='owl'?'e0f6ff':'b9d5ff';
  if(m.id==='bat' && a.frostAirEarsUntil>g.t) {
    const ear=a.frostAirEarDir||dir;
    blade(b,x-4,feet-14,x-4+ear*5,feet-24,-ear*2,5,'312748','9069ae',color);
    blade(b,x+4,feet-14,x+4+ear*5,feet-24,-ear*2,5,'312748','9069ae',color);
  }
  if(m.warning) {
    for(const wing of [-1,1]) blade(b,x+dir*8,feet-8,x-dir*10,feet-8+wing*8,dir*wing*3,5,'3d426e','7296b8',color);
    b.line(x+dir*3,feet-14,x+dir*7,feet-14,'fff4a7');
    if(a.frostAirMove==='wave') {
      b.line(x+dir*8,feet-12,x+dir*14,feet-16,color);
      b.line(x+dir*8,feet-4,x+dir*14,feet,color);
    }
  } else if(m.attacking && a.frostAirMove==='wave') {
    const angle=a.frostAirAngle??0;
    // Short pixel arcs show the travelling front without filling the cave.
    for(const trail of trails?[0,8,16]:[0]) {
      const r=Math.max(0,Math.min(waveRange,a.time*waveSpeed)-trail);
      if(r<3) continue;
      for(let i=-3;i<3;i++) {
        const u=angle+i*.1,v=u+.1;
        b.line(x+Math.cos(u)*r,feet-8+Math.sin(u)*r,x+Math.cos(v)*r,feet-8+Math.sin(v)*r,color);
      }
    }
  } else if(m.attacking && a.frostAirMove==='spin') {
    const angle=a.time*24;
    for(let i=0;i<4;i++) {
      const u=angle+i*Math.PI/2;
      blade(b,x+Math.cos(u)*12,feet-8+Math.sin(u)*12,x+Math.cos(u+.5)*17,feet-8+Math.sin(u+.5)*17,-3,5,'435585','7499b9',color);
    }
  } else if(trails && m.attacking && a.frostAirMove!=='feathers') {
    for(const y of [-12,-7,-2]) blade(b,x-dir*10,feet+y,x-dir*22,feet+y+3,dir*2,3,'526790','85aabb',color);
  }
}
