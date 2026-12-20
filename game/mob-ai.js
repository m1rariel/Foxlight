import { CELL } from './grid.js';
import { blocked, horizontal, vertical, solid } from './terrain.js';
import { BEACON } from './valley.js';

// #206: approved first-version actions; light reactions belong to #85.
const rows = {
  hedgehog:[3,.7,'roll',3], wasp:[2,.6,'sting',3,true], boar:[5,1,'charge',5,false,'sound'],
  magpie:[2,.7,'sweep',4,true], stump:[4,.9,'claw',2,false,'ambush'],
  frog:[3,.7,'jump',4], leech:[2,.6,'lunge',2,false,'ambush'], heron:[3,.8,'drop',3,true],
  crab:[5,.9,'claw',2], dragonfly:[2,.6,'line',4,true], doll:[4,.9,'overhead',2,false,'sound'],
  amanita:[3,.6,'hop',1], snail:[5,.9,'shell',1], jelly:[3,.8,'tentacles',3,true],
  mantis:[4,.6,'sickles',3,false,'ambush'], mole:[3,.7,'uppercut',1,false,'sound'],
  puffball:[3,1,'spores',2],
  mimic:[5,.8,'lunge',2,false,'ambush'], scorpion:[4,.7,'point',2], cobra:[3,.6,'stretch',3],
  vulture:[3,.8,'dive',4,true], scarab:[5,.9,'ball',4], hound:[4,.6,'jump',3,false,'sound'],
  ibex:[5,.8,'charge',5], owl:[3,.6,'dive',4,true], golem:[6,1.1,'slam',3,false,'sound'],
  leopard:[4,.6,'jump',4], bat:[2,.6,'sweep',4,true,'sound'], centipede:[4,.7,'stretch',3],
};
export const mobStats = Object.freeze(Object.fromEntries(Object.entries(rows).map(([id,r]) => [id,Object.freeze({
  hp:r[0], windup:r[1], action:r[2], reach:r[3]*CELL, fly:!!r[4], sense:r[5] || 'sight',
  heavy:r[0]>=5, damage:r[0]>=5?2:1, cooldown:r[0]>=5?1.5:1,
})])));
const width=12, height=17, gravity=520;
const stationary = ['claw','overhead','point','slam','stretch','tentacles','uppercut','spores'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function safe(g,m,x=m.x) {
  return (x+width>=0 && x-width<=270) || (g.lit && Math.abs(x-BEACON)<82+width);
}
function clear(g,x,y,tx,ty) {
  const n=Math.max(1,Math.ceil(Math.hypot(tx-x,ty-y)/4));
  for(let i=1;i<=n;i++) if(solid(g,x+(tx-x)*i/n,y+(ty-y)*i/n)) return false;
  return true;
}
function sees(g,m,s) {
  const h=g.h;
  return !g.noclip && !(g.respawn>0) && h.hp>0 && !(h.shadow>0) && !safe(g,m,h.x) &&
    Math.hypot(h.x-m.x,h.y-16-(m.y-height/2))<=(s.sense==='ambush'?3:6)*CELL &&
    clear(g,m.x,m.y-height/2,h.x,h.y-16);
}
function stage(m,state) {
  m.ai.state=state; m.ai.time=0;
  m.warning=state==='warning'; m.attacking=state==='attack';
}
function move(g,m,dx,dy,step=false,ledge=false) {
  const oldX=m.x, oldY=m.y;
  let next=horizontal(g,m,clamp(m.x+dx,g.map.west+width,g.map.east-width),width,height);
  // Only a supported, clear one-block step is traversable; never climb walls.
  if(step && m.x+dx>=g.map.west+width && m.x+dx<=g.map.east-width &&
      next!==m.x+dx && vertical(g,m,m.y,width,height)===m.y &&
      !blocked(g,m.x,m.y-CELL,width,height) && !blocked(g,m.x+dx,m.y-CELL,width,height)) {
    m.y-=CELL;
    next=horizontal(g,m,clamp(m.x+dx,g.map.west+width,g.map.east-width),width,height);
  }
  if(ledge && !solid(g,next+Math.sign(dx)*width,m.y+2) &&
      (m.id==='ibex' || !solid(g,next+Math.sign(dx)*width,m.y+CELL+2))) next=oldX;
  if(!safe(g,m,next) || safe(g,m,oldX)) m.x=next;
  if(safe(g,m,m.x) && !safe(g,m,oldX)) m.x=oldX;
  if(!safe(g,m,oldX) && g.lit && (oldX-BEACON)*(m.x-BEACON)<0) m.x=oldX;
  const wanted=m.y+dy;
  const bound=vertical(g,m,wanted,width,height);
  m.y=dy>=0?Math.min(wanted,bound):Math.max(wanted,bound);
  m.y=clamp(m.y,g.map.top+height,g.map.bottom);
  if(m.y!==wanted) m.vy=0;
  m.grounded=vertical(g,m,m.y,width,height)===m.y;
  m.ai.moving=m.ai.moving || Math.abs(m.x-oldX)+Math.abs(m.y-oldY)>.01;
  return Math.abs(m.x-oldX)<Math.abs(dx)-.01;
}
function finish(m) { stage(m,'recover'); }
function launch(g,m,s) {
  const a=m.ai,h=g.h;
  a.dir=Math.sign(h.x-m.x)||m.dir||1; m.dir=a.dir;
  a.startX=m.x; a.startY=m.y; a.targetX=h.x; a.targetY=h.y-8;
  const distance=Math.hypot(h.x-m.x,h.y-8-m.y)||1;
  a.vx=a.dir*180; a.vy=0; a.duration=s.reach/180;
  if(['sting','line','dive'].includes(s.action)) {
    a.vx=(h.x-m.x)/distance*180; a.vy=(h.y-8-m.y)/distance*180;
    a.duration=s.reach/180;
  }
  if(s.action==='drop') { a.vx=0; a.vy=200; a.duration=s.reach/200; }
  if(s.action==='overhead') a.vx=a.dir*CELL/.14;
  if(['jump','hop'].includes(s.action)) { a.duration=.66; a.vx=a.dir*s.reach/a.duration; m.vy=-gravity*a.duration/2; }
  if(stationary.includes(s.action)) a.duration=.28;
  a.pulsed=false;
  m.didHit=false; stage(m,'attack');
}
function contact(g,m,s) {
  const a=m.ai,h=g.h,dx=(h.x-m.x)*a.dir;
  if(m.didHit || safe(g,m,h.x) || safe(g,m) || !clear(g,m.x,m.y-8,h.x,h.y-16)) return false;
  const verticalOverlap=h.y>=m.y-height && h.y-32<=m.y;
  if(s.action==='spores') return !a.pulsed && Math.hypot(h.x-m.x,h.y-16-(m.y-8))<=s.reach;
  if(s.action==='tentacles') return Math.abs(h.x-m.x)<=14 && h.y>=m.y && h.y-32<=m.y+s.reach;
  if(s.action==='uppercut') return dx>=-6 && dx<=s.reach+6 && h.y>=m.y-s.reach && h.y-32<=m.y;
  if(['point','overhead','slam'].includes(s.action))
    return Math.abs(dx-s.reach)<16 && verticalOverlap;
  if(['claw','stretch'].includes(s.action)) return dx>=-6 && dx<=s.reach+6 && verticalOverlap;
  if(s.action==='ball') return dx>=-6 && dx<=CELL+18 && verticalOverlap;
  if(['jump','hop'].includes(s.action) && m.vy<=0) return false;
  return Math.abs(h.x-m.x)<18 && verticalOverlap;
}
function advance(g,m,s,dt) {
  const a=m.ai,h=g.h;
  a.time+=dt; a.moving=false;
  m.hurt=Math.max(0,(m.hurt||0)-dt);
  const frozen=m.freeze>0; m.freeze=Math.max(0,(m.freeze||0)-dt);
  if(frozen) { a.time-=dt; m.attacking=m.warning=false; return false; }
  if(m.hurt>0 && ['attack','warning'].includes(a.state)) finish(m);
  m.attacking=a.state==='attack'; m.warning=a.state==='warning';
  const visible=sees(g,m,s);
  if(g.t>=m.heard?.until || safe(g,m,h.x) || h.shadow>0 || g.noclip) m.heard=null;
  const away=Math.hypot(m.x-m.home,m.y-(m.homeY??m.y))>10*CELL;
  if(away && a.state!=='recover' && a.state!=='return') stage(m,'return');
  if(a.state==='warning') {
    if(!visible) finish(m);
    else if(a.time>=s.windup) launch(g,m,s);
  } else if(a.state==='attack') {
    let wall=false;
    const activeStep=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    if(!stationary.includes(s.action))
      wall=move(g,m,a.vx*activeStep,s.fly?a.vy*activeStep:0,false,m.id==='ibex');
    if(s.action==='overhead' && a.time<=.14) move(g,m,a.vx*dt,0,true);
    if(a.time>=a.duration || wall) finish(m);
  } else {
    if(a.state==='recover' && a.time>=s.cooldown) stage(m,'idle');
    if(a.state!=='recover') {
      let tx=m.home,ty=m.homeY??m.y;
      if(a.state==='return' && Math.abs(tx-m.x)<8 && (!s.fly||Math.abs(ty-m.y)<8)) stage(m,'idle');
      if(a.state!=='return' && visible) {
        tx=h.x; ty=h.y-40;
        if(['heron','jelly'].includes(m.id)) ty=h.y-3*CELL;
        if(['magpie','bat'].includes(m.id)) ty=h.y-8;
        if(m.id==='owl') tx=h.x-(h.face||1)*2*CELL;
        if(m.id==='magpie' && m.hp<=1) { tx=m.x-Math.sign(h.x-m.x)*3*CELL; ty=m.y-CELL; }
        if(m.id==='dragonfly') ty=h.y-2*CELL;
      } else if(a.state!=='return' && s.sense==='sound' && m.heard) tx=m.heard.x;
      const patrolling=a.state==='idle' && !visible && !(s.sense==='sound' && m.heard) &&
        s.sense!=='ambush' && (m.patrolDir===-1 || m.patrolDir===1);
      if(patrolling) {
        if((m.x-m.home)*m.patrolDir>=9*CELL) m.patrolDir*=-1;
        tx=m.home+m.patrolDir*9*CELL;
      }
      let direction=patrolling?m.patrolDir:Math.abs(tx-m.x)>5?Math.sign(tx-m.x):0;
      const retreat=m.id==='magpie' && m.hp<=1;
      const range=stationary.includes(s.action)?s.reach:3*CELL;
      const lined=(m.id!=='heron'||(Math.abs(h.x-m.x)<14 && m.y<h.y-24)) &&
        (m.id!=='jelly'||(Math.abs(h.x-m.x)<=14 && Math.abs(m.y-ty)<6)) &&
        (m.id!=='owl'||((m.x-h.x)*(h.face||1)<-CELL)) &&
        (!['dragonfly','magpie','bat'].includes(m.id)||Math.abs(m.y-ty)<6);
      const supported=s.fly || vertical(g,m,m.y,width,height)===m.y;
      const ready=visible && supported && !retreat && a.state!=='return' && Math.abs(h.x-m.x)<=range && lined;
      if(ready) { stage(m,'warning'); m.dir=Math.sign(h.x-m.x)||m.dir||1; }
      else if(s.sense!=='ambush' || a.state==='return') {
        const speed=s.heavy?24:42;
        m.dir=direction||m.dir||1;
        const dx=patrolling?direction*Math.min(speed*dt,Math.abs(tx-m.x)):direction*speed*dt;
        if(!patrolling || supported) {
          const stopped=move(g,m,dx,s.fly?clamp(ty-m.y,-speed,speed)*dt:0,!s.fly,(patrolling&&!s.fly)||m.id==='ibex');
          if(patrolling && stopped) m.patrolDir*=-1;
        }
      }
    }
    if(a.state==='recover' && s.fly) {
      const ty=(s.action==='sting'?a.startY-CELL:m.homeY)??m.y;
      move(g,m,clamp(m.home-m.x,-42,42)*dt,clamp(ty-m.y,-60,60)*dt);
    }
    if(a.state==='recover' && m.id==='leech') move(g,m,clamp(m.home-m.x,-70,70)*dt,0,true);
  }
  // Ground bodies continue to fall during every state, including recovery.
  if(!s.fly) {
    const dy=(m.vy||0)*dt+gravity*dt*dt/2;
    m.vy=(m.vy||0)+gravity*dt;
    move(g,m,0,dy);
  }
  if(m.knock) { move(g,m,m.knock*dt,0); m.knock*=Math.exp(-dt*8.6); }
  const hit=a.state==='attack' && contact(g,m,s);
  if(a.state==='attack' && s.action==='spores') a.pulsed=true;
  return hit;
}

// Substeps preserve collision and contact for frame stalls without skipping tells.
export function tickMob(g,m,dt) {
  const s=mobStats[m.id];
  if(!s || !Number.isFinite(dt) || dt<=0 || m.respawn>0 || m.hp<=0) return false;
  if(!m.ai) { m.ai={state:'idle',time:0,moving:false}; m.warning=m.attacking=false; }
  let hit=false;
  for(let remaining=dt;remaining>1e-8;) {
    const step=Math.min(remaining,1/120); remaining-=step;
    hit=advance(g,m,s,step)||hit;
  }
  return hit;
}
export function mobPose(m,now) {
  const a=m.ai;
  if(!a) return {state:'idle',seconds:now};
  return {state:a.state==='warning'?'tell':a.state==='attack'?'attack':a.moving?'move':'idle',seconds:a.time};
}
