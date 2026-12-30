import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { birdRetreats, aim, runSpeed } from './mob-tactics.js';
import { mobLineOfSight } from './mob-perception.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const committed=m=>m.warning || m.attacking || ['warning','attack'].includes(m.ai?.state);
const living=m=>m.hp>0 && !(m.respawn>0) && !(m.stun>0) && !(m.freeze>0);
function wasps(g,m) {
  return (g.slimes??[m]).filter(other=>other.id==='wasp' && living(other) &&
    (other===m || other.packSense?.visible || other.perception?.visible));
}
function waspTurn(g,m) {
  const peers=wasps(g,m);
  if(peers.some(other=>other!==m && committed(other))) return false;
  peers.sort((a,b)=>(a.ai?.airLast??-Infinity)-(b.ai?.airLast??-Infinity) ||
    Math.abs(a.x-g.h.x)-Math.abs(b.x-g.h.x));
  return peers[0]===m;
}
function steer(g,m,s,dt,perception,ops,x,y,retreat=false) {
  ops.travel(g,m,s,dt,x,y,perception,false,true,retreat);
}
function start(g,m,s,perception,seen,ops,kind) {
  const a=m.ai,h=g.h;
  Object.assign(a,aim(m,h,seen));
  a.airMove=kind;
  if(kind==='dash' || kind==='pass') a.targetY=h.y-8;
  a.airOriginY=m.y;
  a.airRecoverY=h.y-(m.id==='wasp'?3:4)*CELL;
  a.airAway=Math.sign(m.x-h.x)||-a.dir;
  a.startY=m.y;
  a.airLast=g.t??0;
  a.windup=s.windup*perception.reaction;
  m.dir=a.dir;
  a.route=null; m.progress=null;
  ops.stage(m,'warning');
}
function launch(m,s,ops) {
  const a=m.ai,kind=a.airMove;
  ops.launch(m,s);
  a.moveRate=2;
  if(kind==='tail') {
    a.vx=a.vy=0; a.duration=.22;
  } else if(kind==='feint') {
    // Stop short: a false approach never opens a damage window.
    const distance=Math.hypot(a.targetX-m.x,a.targetY-m.y)||1;
    const stop=Math.max(0,distance-30);
    a.duration=Math.min(.18,stop/(1.8*runSpeed));
  } else if(kind==='dash' || kind==='pass') {
    a.vx=a.dir*runSpeed*1.8; a.vy=0;
    a.duration=(Math.abs(a.targetX-m.x)+40)/Math.abs(a.vx);
  } else {
    a.duration=Math.min(.65,Math.hypot(a.targetX-m.x,a.targetY-m.y)/(runSpeed*1.8)+.07);
  }
}

// Returning and unseen patrols retain the shared navigation and perception AI.
export function airStep(g,m,s,dt,perception,seen,ops) {
  if(!['wasp','magpie'].includes(m.id)) return false;
  const a=m.ai,h=g.h,wasp=m.id==='wasp';
  if(perception.returning || a.state==='return') return false;
  if(!perception.engaged && !['warning','attack','recover'].includes(a.state)) return false;
  if(birdRetreats(m) && perception.visible) {
    if(a.state!=='idle') ops.stage(m,'idle');
    a.airMove='flee';
    steer(g,m,s,dt,perception,ops,m.x+(Math.sign(m.x-h.x)||-m.dir)*3*CELL,m.y-CELL,true);
    return true;
  }
  if(a.state==='evade') {
    ops.move(g,m,a.airAway*runSpeed*dt,-45*dt);
    if(a.time>=.16) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='warning') {
    if(!perception.visible || m.pack?.canAttack===false) ops.finish(m);
    else if(a.time>=a.windup) launch(m,s,ops);
    return true;
  }
  if(a.state==='attack') {
    const step=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    const oldY=m.y,dy=a.vy*step;
    const wall=ops.move(g,m,a.vx*step,dy);
    const ceiling=Math.abs((m.y-oldY)-dy)>.01;
    a.moveRate=2;
    if(wall || ceiling || a.time>=a.duration) {
      a.airCycle=(a.airCycle||0)+1;
      ops.finish(m);
    }
    return true;
  }
  if(a.state==='recover') {
    const away=a.airAway||-a.dir||1;
    const ty=Math.min(a.airOriginY??m.y,a.airRecoverY??m.y);
    ops.move(g,m,away*(wasp?70:38)*dt,clamp(ty-m.y,-80*dt,80*dt));
    if(a.time>=s.cooldown) {a.airOrbit=0;ops.stage(m,'idle');}
    return true;
  }
  if(!perception.visible) return false;
  const holding=m.pack?.canAttack===false;
  const dx=Math.abs(h.x-m.x),cycle=a.airCycle||0;
  if(wasp && dx<24 && Math.abs(m.y-(h.y-8))<48 && !holding) {
    a.airAway=Math.sign(m.x-h.x)||-m.dir||1;
    ops.stage(m,'evade');
    return true;
  }
  if(wasp && cycle>0 && (a.airOrbit||0)<.35 && !holding && waspTurn(g,m)) {
    a.airOrbit=(a.airOrbit||0)+dt;
    const wing=a.airDesiredSide||Math.sign(m.x-h.x)||-m.dir;
    const angle=a.airOrbit*8;
    steer(g,m,s,dt,perception,ops,h.x+wing*(44+Math.sin(angle)*12),h.y-56-Math.cos(angle)*12);
    return true;
  }
  let kind=wasp?['sting','dash','feint'][cycle%3]:cycle%2?'dive':'pass';
  if(!wasp && dx<26 && Math.abs(m.y-(h.y-8))<5) kind='tail';
  if(!wasp && !a.airObserved && kind!=='tail') {
    a.airObserve=(a.airObserve||0)+dt;
    ops.move(g,m,0,clamp(h.y-4*CELL-m.y,-28*dt,28*dt));
    if(a.airObserve>=.22) a.airObserved=true;
    return true;
  }
  const targetY=kind==='pass'||kind==='dash'?h.y-8:h.y-3*CELL;
  const lined=kind==='pass'||kind==='dash'?Math.abs(m.y-targetY)<5:true;
  const sideReady=!a.airDesiredSide || Math.sign(m.x-h.x)===a.airDesiredSide;
  const ready=dx<=3*CELL && lined && sideReady && !holding && (!wasp || waspTurn(g,m));
  if(ready) {
    start(g,m,s,perception,seen,ops,kind);
    return true;
  }
  let tx=!wasp && kind==='pass' && !lined?m.x:h.x,ty=targetY;
  if(holding || (wasp && !waspTurn(g,m))) {
    const peers=wasp?wasps(g,m):[];
    const index=peers.indexOf(m);
    const attacker=peers.find(w=>w!==m && committed(w)) || peers.filter(w=>w!==m).sort((a,b)=>(b.ai?.airLast??-Infinity)-(a.ai?.airLast??-Infinity))[0];
    const wing=attacker?-(attacker.ai?.airAway||Math.sign(attacker.x-h.x)||1):index>=0?(index%2?1:-1):Math.sign(m.x-h.x)||1;
    if(wasp) a.airDesiredSide=wing;
    tx=wasp?h.x+wing*5*CELL:m.pack.x;
    ty=wasp?h.y-4*CELL:m.pack.y;
  } else if(wasp && a.airDesiredSide && !sideReady) {
    tx=h.x+a.airDesiredSide*2.5*CELL;
    ty=h.y-5*CELL;
  } else if(wasp && cycle>0) {
    // Orbit between committed approaches, with a readable gap for retaliation.
    const wing=Math.sign(m.x-h.x)||-m.dir;
    tx=h.x+wing*2.5*CELL;
    ty=targetY+Math.sin((g.t||0)*3+(m.phase||0))*8;
  }
  steer(g,m,s,dt,perception,ops,tx,ty);
  return true;
}

// Called only after shared protection, concealment and line-of-sight checks.
export function airContact(g,m) {
  if(!['wasp','magpie'].includes(m.id) || !m.ai?.airMove) return undefined;
  const a=m.ai,h=g.h;
  if(a.airMove==='feint' || a.airMove==='flee') return false;
  if(a.airMove==='tail') return (h.x-m.x)*a.dir>=-6 &&
    (h.x-m.x)*a.dir<=34 && h.y>=m.y-17 && h.y-32<=m.y;
  return undefined;
}

export function drawAir(b,m,x,feet,cam,g,trails=true) {
  if(!['wasp','magpie'].includes(m.id) || m.respawn>0 || m.hp<=0 || m.stun>0 || m.freeze>0) return;
  const a=m.ai;
  if(!a?.airMove) return;
  const dir=a.dir||m.dir||1,wasp=m.id==='wasp',color=wasp?'ffe07a':'e7e8f5';
  if(m.warning) {
    const pulse=Math.floor((a.time||0)*16)%2;
    blade(b,x-dir*10,feet-14,x-dir*(15+pulse*3),feet-20,dir*2,4,'46345c','967ba6',color);
    blade(b,x-dir*10,feet-14,x-dir*(17+pulse*3),feet-12,-dir*2,4,'46345c','967ba6',color);
    if(a.airMove==='tail') {
      blade(b,x+dir*9,feet-9,x+dir*27,feet-5,dir*3,6,'443051','8877ae','d5b6ed');
      blade(b,x+dir*27,feet-5,x+dir*23,feet-12,dir*2,4,'443051','8877ae',color);
    } else if(Number.isFinite(a.targetX) && Number.isFinite(a.targetY) &&
        mobLineOfSight(g,m.x,m.y-8,a.targetX,a.targetY-8)) {
      const tx=a.targetX-cam,ty=a.targetY-8;
      b.line(tx-3,ty,tx+3,ty,color);
      b.line(tx,ty-3,tx,ty+3,color);
    }
  } else if(m.attacking) {
    if(a.airMove==='tail') {
      const lift=Math.round(7*Math.sin(Math.PI*a.time/a.duration));
      for(const i of [0,4,8]) blade(b,x-dir*8,feet-5,x+dir*(33-i),feet-7-lift+i,dir*6,6,'362949','806a9a',i?'bfa6d5':color);
    } else {
      const speed=Math.hypot(a.vx,a.vy)||1;
      if(trails) for(let i=0;i<3;i++) b.line(x-a.vx/speed*(12+i*4),feet-8-a.vy/speed*(12+i*4),
        x-a.vx/speed*(18+i*4),feet-8-a.vy/speed*(18+i*4),i? '887590':color);
      if(wasp && a.airMove!=='feint') blade(b,x+dir*8,feet-6,x+dir*16,feet-3,-dir*2,5,'64364d','e1953e','fff1b5');
    }
  }
}
