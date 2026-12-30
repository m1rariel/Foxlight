import { blade } from './mob-attack-art.js';
import { CELL } from './grid.js';
import { birdRetreats, aim, runSpeed } from './mob-tactics.js';
import { mobSupported } from './mob-navigation.js';
import { vertical } from './terrain.js';
import { rollBall, ballOrigin } from './desert-ball.js';
import { inStorm } from './desert-weather.js';

const belongs=m=>m.id==='vulture' || m.id==='scarab';
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const allowed=(m,p)=>p.visible && !p.returning && m.pack?.canAttack!==false;
function tell(g,m,s,p,seen,ops,kind) {
  const a=m.ai;
  Object.assign(a,aim(m,g.h,seen));
  a.ruinsMove=kind;a.ruinsHit=false;a.ruinsOriginY=m.y;
  a.windup=(kind==='ball'?1.1:kind==='head'?.9:kind==='legs'?.7:s.windup)*(p.reaction??1);
  a.route=null;m.progress=null;m.dir=a.dir;
  ops.stage(m,'warning');
}
function finish(m,ops) {
  m.ai.ruinsCycle=(m.ai.ruinsCycle||0)+1;
  m.ai.ruinsWait=0;
  ops.finish(m);
}
function launch(g,m,s,ops) {
  const a=m.ai,kind=a.ruinsMove;
  ops.launch(m,s);
  a.vx=a.vy=0;
  if(kind==='ball') {
    const pushed=(a.ruinsBalls||0)%2===0;
    rollBall(g,m,a.dir,pushed);
    a.ruinsBalls=(a.ruinsBalls||0)+1;
    a.duration=pushed?.55:.2;
    if(pushed) {a.vx=a.dir*runSpeed*.55;a.moveRate=.75;}
  } else if(kind==='dive') {
    const dx=a.targetX-m.x,dy=a.targetY-m.y,d=Math.hypot(dx,dy)||1;
    a.vx=dx/d*runSpeed*1.8;a.vy=dy/d*runSpeed*1.8;
    a.duration=Math.min(.9,(d+22)/(runSpeed*1.8));a.moveRate=2;
  } else if(kind==='sweep') {
    a.vx=a.dir*runSpeed*1.8;a.duration=4*CELL/Math.abs(a.vx);a.moveRate=2;
  } else a.duration=kind==='head'?.24:.32;
}

export function ruinsStep(g,m,s,dt,p,seen,ops) {
  if(!belongs(m)) return false;
  const a=m.ai,h=g.h,bird=m.id==='vulture';
  if(p.returning || a.state==='return' || a.jump) return false;
  // A wounded bird breaks even an already committed approach, then gains height.
  if(p.visible && birdRetreats(m)) {
    if(a.state!=='evade') {a.away=Math.sign(m.x-h.x)||-m.dir||1;ops.stage(m,'evade');}
    a.ruinsMove='retreat';
    ops.travel(g,m,s,dt,m.x+a.away*3*CELL,m.y-CELL,p,false,true,true);
    return true;
  }
  if(bird && a.state==='evade') ops.stage(m,'idle');
  if(!bird && a.state==='shell') {
    a.ruinsMove='shell';
    if(!p.engaged || a.time>=.55) ops.stage(m,'opening');
    return true;
  }
  if(!bird && a.state==='opening') {
    if(a.time>=.65) ops.stage(m,'idle');
    return true;
  }
  if(a.state==='warning') {
    if(!allowed(m,p) || m.hurt>0) finish(m,ops);
    else if(a.time>=a.windup) launch(g,m,s,ops);
    return true;
  }
  if(a.state==='attack') {
    const step=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    const dy=a.vy*step,oldY=m.y;
    const wall=a.vx || dy?ops.move(g,m,a.vx*step,dy,false,!bird):false;
    const stopped=wall || Math.abs(m.y-oldY-dy)>.01;
    if(stopped || a.time>=a.duration) finish(m,ops);
    return true;
  }
  if(a.state==='recover') {
    if(bird) {
      const away=Math.sign(m.x-h.x)||-a.dir;
      ops.move(g,m,away*34*dt,clamp((a.ruinsOriginY??m.homeY??m.y)-m.y,-70*dt,70*dt));
    }
    if(a.time>=s.cooldown) ops.stage(m,'idle');
    return true;
  }
  if(!p.visible || !p.engaged) return false;
  if(m.pack?.canAttack===false) {
    ops.travel(g,m,s,dt,m.pack.x,m.pack.y,p,false,true,false);return true;
  }
  if(!bird && !a.defenseDelay && (seen.flurry || m.hp<=(m.maxHp??s.hp)*.5)) {
    a.defenseDelay=2.4;a.ruinsMove='shell';ops.stage(m,'shell');return true;
  }
  const gap=Math.abs(h.x-m.x),height=Math.abs(h.y-m.y);
  if(!bird) {
    if(mobSupported(g,m) && height<=CELL && gap<=6*CELL) {
      const cycle=a.ruinsCycle||0;
      const kind=gap<=2.25*CELL?(cycle%2?'legs':'head'):'ball';
      tell(g,m,s,p,seen,ops,kind);return true;
    }
    ops.travel(g,m,s,dt,h.x,h.y,p,false,mobSupported(g,m),false);
    return true;
  }
  a.ruinsWait=(a.ruinsWait||0)+dt;
  const busy=h.action?.tool===0 || (g.slimes??[]).some(other=>other!==m && other.hp>0 && !other.respawn &&
    (other.warning || other.attacking) && Math.abs(other.x-h.x)<8*CELL);
  const cycle=a.ruinsCycle||0;
  const sweep=cycle%2===1 || (cycle%6===4 && inStorm(g,m));
  const ready=gap>20 && gap<=5*CELL && (sweep?height<24:m.y<h.y-32);
  if(ready && (busy || a.ruinsWait>=1.8)) {
    tell(g,m,s,p,seen,ops,sweep?'sweep':'dive');return true;
  }
  // Circle on one side; retain a diagonal approach rather than hovering overhead.
  const side=Math.sign(m.x-h.x)||-m.dir||1;
  const ty=sweep?h.y-8:h.y-4*CELL;
  const tx=h.x+side*(3*CELL+Math.sin((g.t||0)*2+(m.phase||0))*CELL);
  ops.travel(g,m,s,dt,tx,ty,p,false,true,false);
  return true;
}

// Shared contact checks enforce terrain, protected zones and one hit per attack.
export function ruinsContact(g,m) {
  if(!belongs(m) || !m.ai?.ruinsMove) return undefined;
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  if(!['dive','sweep','head','legs'].includes(a.ruinsMove)) return false;
  if(h.y<m.y-17 || h.y-32>m.y) return false;
  const hit=m.id==='vulture'?Math.abs(dx)<20:dx>=-6 && dx<=(a.ruinsMove==='head'?36:42);
  if(hit) a.ruinsHit=true;
  return hit;
}

export function drawRuins(b,m,x,feet,cam,g,trails=true) {
  if(!belongs(m) || m.hp<=0 || m.respawn>0 || m.freeze>0 || m.stun>0) return;
  const a=m.ai;if(!a?.ruinsMove) return;
  const d=a.dir||m.dir||1,c=m.id==='vulture'?'e7d3a3':'d5b579';
  if(m.id==='vulture') {
    if(m.warning) {
      // A ground shadow and hands on the mask announce the committed target.
      const sx=a.targetX-cam;
      const ground=vertical(g,{x:a.targetX,y:a.targetY},a.targetY+12*CELL,1,1);
      const sy=Number.isFinite(ground)?ground:a.targetY;
      b.line(sx-12,sy-1,sx+12,sy-1,'78664b',2);
      blade(b,x-d*8,feet-13,x+d*6,feet-17,-d*3,5,'49313b','a46341',c);
      blade(b,x+d*6,feet-17,x+d*10,feet-11,-d*2,4,'49313b','a46341',c);
    } else if(m.attacking) {
      for(const i of [0,4]) blade(b,x+d*(3+i),feet-7,x+d*(16+i),feet-2,-d*4,5,'473343','9c634b',c);
      if(trails) for(let i=0;i<3;i++) b.line(x-d*(12+i*6),feet-2+i*2,x-d*(17+i*6),feet+i*2,'b49560');
    }
  } else if(a.state==='shell') {
    b.line(x-14,feet-5,x-10,feet-20,c,2);b.line(x-10,feet-20,x+10,feet-20,c,2);
    b.line(x+10,feet-20,x+14,feet-5,c,2);
  } else if(m.warning && a.ruinsMove==='ball') {
    const radius=3+Math.min(1,a.time/a.windup)*4;
    b.oval(ballOrigin(g,m,d)-cam,feet-radius,radius,radius,'bca077');
    blade(b,x+d*6,feet-12,x+d*19,feet-4,-d*4,5,'422338','946240',c);
  } else if(m.warning || m.attacking) {
    const reach=m.attacking?(a.ruinsMove==='head'?32:42):18;
    const lift=a.ruinsMove==='head'?16:3;
    blade(b,x+d*7,feet-12,x+d*reach,feet-lift,d*5,7,'382236','9f5842',c);
    if(a.ruinsMove==='legs') blade(b,x+d*6,feet-4,x+d*reach,feet-13,-d*5,5,'382236','9f5842',c);
  }
}
