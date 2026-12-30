import { biomeMobStats } from './biome-creatures.js';
import { biomeAction, isBiomeMob } from './mob-biomes.js';
import { mimicStep, mimicContact } from './desert-mimic.js';
import { hunterStep, hunterContact } from './frost-hunters.js';
import { heavyStep, heavyContact } from './frost-heavy.js';
import { frostAirStep, frostAirContact } from './frost-air.js';
import { canopyStep, canopyContact } from './fungal-canopy.js';
import { houndStep, houndContact } from './desert-hound.js';
import { venomStep, venomContact } from './desert-venom.js';
import { ruinsStep, ruinsContact } from './desert-ruins.js';
import { sporeRate } from './spores.js';
import { capStep, capContact } from './fungal-caps.js';
import { mantisStep, mantisContact } from './fungal-mantis.js';
import { moleStep, moleContact } from './fungal-mole.js';
import { jungleAirStep, jungleAirContact } from './jungle-air.js';
import { armorStep, armorContact } from './jungle-armor.js';
import { marshStep, marshContact } from './jungle-marsh.js';
import { shoot } from './jungle-shots.js';
import { mobWidth as width, mobHeight as height, mobGravity as gravity,
  ceilingGrip, climb, checkProgress, dropAhead, floorAhead, iceUnderfoot, jumpVelocity, waypoint } from './mob-navigation.js';
import { airStep, airContact } from './valley-air.js';
import { forestStep, forestContact } from './valley-forest.js';
import { thornStep, thornContact } from './valley-thorn.js';
import { vulnerable, wallStun } from './poise.js';
import { observeHero } from './mob-observation.js';
import { birdRetreats, aim, defensiveMove, pursuitPace, rushPace, runSpeed, strideLength } from './mob-tactics.js';
import { CELL } from './grid.js';
import { eliteSpeed, eliteTempo, eliteDodge } from './elite.js';
import { blocked, horizontal, vertical } from './terrain.js';
import { BEACON } from './valley.js';
import { updateMobPerception, healMobOutOfCombat, mobProtected, mobLineOfSight } from './mob-perception.js';

// #206: approved first-version actions; light reactions belong to #85.
const rows = {
  hedgehog:[3,.7,'roll',3], wasp:[2,.4,'sting',3,true], boar:[5,1,'charge',5,false,'sound'],
  magpie:[2,.7,'sweep',4,true], stump:[4,.9,'claw',2,false,'ambush'],
  frog:[3,.7,'jump',4], leech:[2,.6,'lunge',2,false,'ambush'], heron:[3,.8,'drop',3,true],
  crab:[5,.9,'claw',2], dragonfly:[2,.6,'line',4,true], doll:[4,.9,'overhead',2,false,'sound'],
  amanita:[3,.6,'hop',1], snail:[5,.9,'shell',1], jelly:[3,.8,'tentacles',3,true],
  mantis:[4,.6,'sickles',3,false,'ambush'], mole:[3,.7,'uppercut',1,false,'sound'],
  puffball:[3,1,'spores',2],
  mimic:[15,.3,'lunge',2,false,'ambush'], scorpion:[4,.7,'point',2], cobra:[3,.6,'stretch',3],
  vulture:[3,.8,'dive',4,true], scarab:[5,.9,'ball',4], hound:[4,.6,'jump',3,false,'sound'],
  ibex:[5,.8,'charge',5], owl:[3,.6,'dive',4,true], golem:[6,1.1,'slam',3,false,'sound'],
  leopard:[4,.6,'jump',4], bat:[2,.6,'sweep',4,true,'sound'], centipede:[4,.7,'stretch',3],
};
// The original pools in rows also determined combat classes. Keep those
// classes stable when tuning the number of hits with each biome's equipment.
const pools={
  boar:7,
  leech:3, crab:10, dragonfly:3, doll:5,
  amanita:4, snail:16, jelly:4, mantis:7, mole:4, puffball:4,
  scorpion:7, cobra:5, vulture:6, scarab:12, hound:7,
  ibex:15, owl:5, golem:13, leopard:9, bat:5, centipede:11,
};
export const mobStats = Object.freeze({...Object.fromEntries(Object.entries(rows).map(([id,r]) => [id,Object.freeze({
  hp:id==='mimic'?3*pools.scarab:pools[id]??r[0], legacyHp:r[0],
  windup:r[1], action:r[2], reach:r[3]*CELL, fly:!!r[4], sense:r[5] || 'sight',
  heavy:r[0]>=5, damage:id==='mimic'?1.75:r[0]>=5?2:1, cooldown:id==='puffball' ? 1.8 : r[1]<=.4 ? .6 : r[1]>=.7 ? 1.5 : 1,
})])),...biomeMobStats});

const stationary = ['claw','overhead','point','slam','stretch','tentacles','uppercut','spores'];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function safe(g,m,x=m.x) {
  return mobProtected(g,x,width);
}
function stage(m,state) {
  m.ai.state=state; m.ai.time=0;
  m.warning=state==='warning'; m.attacking=state==='attack';
}
function move(g,m,dx,dy,step=false,ledge=false) {
  const oldX=m.x, oldY=m.y;
  let next=horizontal(g,m,clamp(m.x+dx,g.map.west+width,g.map.east-width),width,height);
  // Ordinary steps need support and headroom. Wall grip is handled separately.
  if(step && m.x+dx>=g.map.west+width && m.x+dx<=g.map.east-width &&
      next!==m.x+dx && vertical(g,m,m.y,width,height)===m.y &&
      !blocked(g,m.x,m.y-CELL,width,height) && !blocked(g,m.x+dx,m.y-CELL,width,height)) {
    m.y-=CELL;
    next=horizontal(g,m,clamp(m.x+dx,g.map.west+width,g.map.east-width),width,height);
  }
  if(ledge && !floorAhead(g,next+Math.sign(dx)*width,m.y,m.id==='ibex'?2:CELL+2)) next=oldX;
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
function launch(m,s) {
  const a=m.ai;
  a.startX=m.x; a.startY=m.y;
  const dx=a.targetX-m.x,dy=a.targetY-m.y;
  const distance=Math.hypot(dx,dy)||1;
  const pace=rushPace(m,s);
  const speed=pace?pace.speed*runSpeed:180;
  a.vx=a.dir*speed; a.vy=0; a.duration=s.reach/speed;
  if(['sting','line','dive'].includes(s.action) || m.id==='magpie') {
    a.vx=dx/distance*speed; a.vy=dy/distance*speed;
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
  if(m.didHit || safe(g,m,h.x) || safe(g,m) || !mobLineOfSight(g,m.x,m.y-8,h.x,h.y-16)) return false;
  const action=isBiomeMob(m)?biomeAction:actions[m.id];
  const custom=action?.contact(g,m,s);
  if(custom!==undefined) return custom;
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
function travel(g,m,s,dt,tx,ty,perception,patrolling,supported,retreat) {
  const a=m.ai;
  const pace=perception.visible?pursuitPace(m,s,m.observation):null;
  const speed=(pace?runSpeed*pace.speed:s.heavy?24:42)*sporeRate(m)*eliteSpeed(m);
  a.moveRate=pace && pace.rate*sporeRate(m)*eliteSpeed(m);
  const pursuing=perception.engaged || perception.returning;
  const detour=pursuing && !retreat && (s.fly?
    (a.route?.length || !mobLineOfSight(g,m.x,m.y-8,tx,ty-8) || a.obstructed):
    supported && Math.abs(ty-m.y)>CELL);
  const point=detour && waypoint(g,m,tx,ty,s.fly,dt);
  if (!detour) { a.route=null; a.replan=0; }
  const goalX=point?point.x:tx,goalY=point?point.y:ty;
  const direction=patrolling?m.patrolDir:Math.abs(goalX-m.x)>(point?1:5)?Math.sign(goalX-m.x):0;
  m.dir=direction||m.dir||1;
  let dx=direction*Math.min(speed*dt,Math.abs(goalX-m.x));
  if (s.heavy && supported && iceUnderfoot(g,m)) {
    // Reversing a heavy creature on ice takes time, even at walking speed.
    const vx=a.walkVx||0;
    a.walkVx=vx+clamp(direction*speed-vx,-100*dt,100*dt);
    dx=a.walkVx*dt;
  } else a.walkVx=0;
  if(!patrolling || supported || a.gripping) {
    const heading=Math.sign(dx);
    const cliff=!s.fly && supported && heading && dropAhead(g,m,heading);
    const leap=cliff && pursuing && heading===direction && jumpVelocity(g,m,direction);
    if (leap) {
      a.jump=leap.vx; m.vy=leap.vy;
    } else if (cliff) {
      a.walkVx=0;
      if (patrolling) m.patrolDir*=-1;
    } else {
      let dy=s.fly?clamp(goalY-m.y,-speed*dt,speed*dt):0;
      if (s.fly && pace && dx && dy) {
        const scale=Math.max(1,Math.hypot(dx,dy)/(speed*dt));
        dx/=scale; dy/=scale;
      }
      const stopped=move(g,m,dx,dy,!s.fly && supported,patrolling&&!s.fly&&!a.gripping);
      if (stopped) a.walkVx=0;
      a.obstructed=stopped || (s.fly && Math.abs(goalY-m.y)>1 && !a.moving);
      if (patrolling && stopped) m.patrolDir*=-1;
      if (pursuing && stopped && climb(g,m,direction,speed*dt)) {
        a.gripping=true;
        move(g,m,0,-speed*dt);
      }
    }
  }
  if (pursuing && !a.jump) checkProgress(m,dt,tx,ty);
}

const ops={shoot,move,stage,finish,launch,travel,wallStun};
const air={step:airStep,contact:airContact};
const forest={step:forestStep,contact:forestContact};
const marsh={step:marshStep,contact:marshContact};
const jungleAir={step:jungleAirStep,contact:jungleAirContact};
const armor={step:armorStep,contact:armorContact};
const caps={step:capStep,contact:capContact};
const venom={step:venomStep,contact:venomContact};
const ruins={step:ruinsStep,contact:ruinsContact};
const canopy={step:canopyStep,contact:canopyContact};
const frostHeavy={step:heavyStep,contact:heavyContact};
const frostAir={step:frostAirStep,contact:frostAirContact};
const hunters={step:hunterStep,contact:hunterContact};
const actions={mimic:{step:mimicStep,contact:mimicContact},leopard:hunters,centipede:hunters,ibex:frostHeavy,golem:frostHeavy,owl:frostAir,bat:frostAir,snail:canopy,jelly:canopy,hound:{step:houndStep,contact:houndContact},scorpion:venom,cobra:venom,vulture:ruins,scarab:ruins,
  amanita:caps,puffball:caps,mantis:{step:mantisStep,contact:mantisContact},
  mole:{step:moleStep,contact:moleContact},heron:jungleAir,dragonfly:jungleAir,crab:armor,doll:armor,
  frog:marsh,leech:marsh,wasp:air,magpie:air,boar:forest,stump:forest,hedgehog:{step:thornStep,contact:thornContact}};

function advance(g,m,s,dt,night) {
  const a=m.ai,h=g.h;
  a.time+=dt; a.moving=false; a.moveRate=0;
  m.hurt=Math.max(0,(m.hurt||0)-dt);
  const frozen=m.freeze>0; m.freeze=Math.max(0,(m.freeze||0)-dt);
  if (frozen || m.stun>0) {
    if(m.observation) observeHero(m,h,{engaged:true,visible:false},dt);
  }
  if(frozen) { a.time-=dt; m.attacking=m.warning=false; return false; }
  if (m.stun>0) {
    m.warning=m.attacking=false;
    if(m.knock) {move(g,m,m.knock*dt,0);m.knock*=Math.exp(-dt*8.6);}
    if (!s.fly) {
      const dy=(m.vy||0)*dt+gravity*dt*dt/2;
      m.vy=(m.vy||0)+gravity*dt;
      move(g,m,0,dy);
    }
    return false;
  }
  if(m.hurt>0 && vulnerable(m,s) && ['attack','warning'].includes(a.state)) finish(m);
  // Accelerate preparation and recovery without shortening ballistic flight.
  if(a.state==='warning' || a.state==='recover')a.time+=dt*(eliteTempo(m)-1);
  m.attacking=a.state==='attack'; m.warning=a.state==='warning';
  const noise=m.packSense?.moleNoise??m.heard;
  if(m.id==='mole' && noise?.until>g.t) a.moleNoise=noise;
  const perception=m.packSense ?? updateMobPerception(g,m,dt,night,{fly:s.fly});
  m.packSense=null;
  const visible=perception.visible;
  const seen=observeHero(m,h,perception,dt);
  if(visible && a.state==='idle' && !a.jump && !a.buried && !a.hiddenSand &&
      (m.id!=='mimic' || m.awake) && eliteDodge(m,h,g.t)) {
    const away=Math.sign(m.x-h.x)||-m.dir;
    move(g,m,away*runSpeed*1.25*dt,0,false,!s.fly);
    a.moveRate=1.25;
    completeMotion(g,m,s,dt);
    return false;
  }
  const retreat=visible && birdRetreats(m);
  a.defenseDelay=Math.max(0,(a.defenseDelay||0)-dt);
  if(!perception.engaged) a.defenseDelay=0;
  if(retreat && a.state==='warning') stage(m,'idle');
  const defense=visible && !a.defenseDelay && !a.jump &&
    (a.state==='idle' || a.state==='warning') && defensiveMove(m,seen,s);
  if(defense) {
    stage(m,defense);
    a.defenseDelay=2.4;
    a.away=Math.sign(m.x-h.x)||-m.dir;
  }
  if (!visible) m.progress=null;
  if(perception.returning && a.state!=='recover' && a.state!=='return') stage(m,'return');
  const action=isBiomeMob(m)?biomeAction:actions[m.id];
  const handled=action?.step(g,m,s,dt,perception,seen,ops);
  if(!handled) ordinaryStep(g,m,s,dt,perception,seen,retreat);
  completeMotion(g,m,s,dt);
  const hit=a.state==='attack' && contact(g,m,s);
  if(a.state==='attack' && s.action==='spores') a.pulsed=true;
  healMobOutOfCombat(m,dt,m.maxHp??s.hp);
  return hit;
}

function ordinaryStep(g,m,s,dt,perception,seen,retreat) {
  const a=m.ai,h=g.h,visible=perception.visible;
  a.gripping=ceilingGrip(g,m);
  if (a.gripping) m.vy=0;
  if (a.jump) {
    if (m.hurt>0 || move(g,m,a.jump*dt,0)) a.jump=0;
  } else if(a.state==='shell' || a.state==='evade') {
    const shell=a.state==='shell';
    if(!shell) move(g,m,a.away*runSpeed*dt,0,false,true);
    if(!perception.engaged || a.time>=(shell ? .55 : .16)) stage(m,'opening');
  } else if(a.state==='opening') {
    if(a.time>=.65) stage(m,'idle');
  } else if(a.state==='warning') {
    if(!visible) finish(m);
    else if(a.time>=a.windup) launch(m,s);
  } else if(a.state==='attack') {
    let wall=false;
    const activeStep=Math.min(dt,Math.max(0,a.duration-(a.time-dt)));
    if(!stationary.includes(s.action))
      wall=move(g,m,a.vx*activeStep*sporeRate(m),s.fly?a.vy*activeStep*sporeRate(m):0,false,
        !s.fly && m.id!=='boar' && !['jump','hop'].includes(s.action));
    if(s.action==='overhead' && a.time<=.14) move(g,m,a.vx*dt,0,true);
    if(a.time>=a.duration || wall) {
      if (!wall && s.heavy && !stationary.includes(s.action) && m.grounded && iceUnderfoot(g,m))
        a.slide=a.vx*.6;
      finish(m);
    }
  } else {
    if(a.state==='recover' && a.time>=s.cooldown) stage(m,'idle');
    if(a.state!=='recover') {
      let tx=m.home,ty=m.homeY??m.y;
      if(a.state==='return' && Math.abs(tx-m.x)<8 && (!s.fly||Math.abs(ty-m.y)<8)) stage(m,'idle');
      if(a.state!=='return' && visible) {
        tx=h.x; ty=s.fly?h.y-40:h.y;
        if(['heron','jelly'].includes(m.id)) ty=h.y-3*CELL;
        if(['magpie','bat'].includes(m.id)) ty=h.y-8;
        if(m.id==='owl') tx=h.x-(h.face||1)*2*CELL;
        if(m.id==='heron') tx=aim(m,h,seen).targetX;
        if(retreat) { tx=m.x+(Math.sign(m.x-h.x)||-m.dir)*3*CELL; ty=m.y-CELL; }
        if(m.id==='dragonfly') ty=h.y-2*CELL;
      } else if(a.state!=='return' && perception.engaged) {tx=perception.targetX;ty=perception.targetY;}
      if(!perception.engaged && !perception.returning && a.state==='return') stage(m,'idle');
      const withdrawing=m.perception.withdraw>0;
      if (withdrawing) tx=m.perception.shelterX;
      const patrolling=!withdrawing && a.state==='idle' && !perception.engaged && !perception.returning &&
        s.sense!=='ambush' && (m.patrolDir===-1 || m.patrolDir===1);
      if(patrolling) {
        if((m.x-m.home)*m.patrolDir>=9*CELL) m.patrolDir*=-1;
        tx=m.home+m.patrolDir*9*CELL;
      }

      const longCharge=s.action==='charge' && seen.still;
      // The uppercut reaches the hero's near edge before the bodies overlap.
      const range=longCharge?s.reach:s.action==='uppercut'?s.reach+6:stationary.includes(s.action)?s.reach:3*CELL;
      const lined=(m.id!=='heron'||(Math.abs(h.x-m.x)<14 && m.y<h.y-24)) &&
        (m.id!=='jelly'||(Math.abs(h.x-m.x)<=14 && Math.abs(m.y-ty)<6)) &&
        (m.id!=='owl'||((m.x-h.x)*(h.face||1)<-CELL)) &&
        (!['dragonfly','magpie','bat'].includes(m.id)||Math.abs(m.y-ty)<6);
      const supported=s.fly || vertical(g,m,m.y,width,height)===m.y;
      const heightOK=s.fly || (h.y-m.y<=CELL && m.y-h.y<=
        (['jump','hop','uppercut'].includes(s.action)?2*CELL:CELL));
      const holding=visible && m.pack && !m.pack.canAttack;
      if(holding && !retreat) {
        tx=m.pack.x;
        ty=m.pack.y;
      }
      const ready=visible && !holding && heightOK && (supported || a.gripping) && !retreat && a.state!=='return' && Math.abs(h.x-m.x)<=range && lined;
      if(ready) {
        m.progress=null; a.route=null; a.replan=0;
        if (a.walkVx) { a.slide=a.walkVx; a.walkVx=0; }
        stage(m,'warning');
        Object.assign(a,aim(m,h,seen));
        m.dir=a.dir;
        a.startY=m.y;
        a.windup=s.windup*perception.reaction;
      }
      else if(s.sense!=='ambush' || a.state==='return' || perception.searching || withdrawing) {
        travel(g,m,s,dt,tx,ty,perception,patrolling,supported,retreat);
      }
    }
    if(a.state==='recover' && s.fly) {
      const ty=s.action==='sting' && Number.isFinite(a.startY) ? a.startY-CELL : m.homeY??m.y;
      move(g,m,clamp(m.home-m.x,-42,42)*dt,clamp(ty-m.y,-60,60)*dt);
    }
    if(a.state==='recover' && m.id==='leech') move(g,m,clamp(m.home-m.x,-70,70)*dt,0,true);
  }
}

function completeMotion(g,m,s,dt) {
  const a=m.ai;
  if (a.slide) {
    if (!m.grounded || !iceUnderfoot(g,m) || move(g,m,a.slide*dt,0,false,true)) a.slide=0;
    else a.slide=Math.sign(a.slide)*Math.max(0,Math.abs(a.slide)-320*dt);
  }
  // Ground bodies continue to fall during every state, including recovery.
  if(!s.fly && !a.gripping) {
    const dy=(m.vy||0)*dt+gravity*dt*dt/2;
    m.vy=(m.vy||0)+gravity*dt;
    move(g,m,0,dy);
    if(m.grounded) a.jump=0;
  }
  if(m.knock) { move(g,m,m.knock*dt,0); m.knock*=Math.exp(-dt*8.6); }
  if(a.moving && a.moveRate) a.stride=(a.stride||0)+dt*a.moveRate*runSpeed/strideLength;

}

// Substeps preserve collision and contact for frame stalls without skipping tells.
export function tickMob(g,m,dt,night=false) {
  const s=mobStats[m.id];
  if(!s || !Number.isFinite(dt) || dt<=0 || m.respawn>0 || m.hp<=0) return false;
  if(!m.ai) { m.ai={state:'idle',time:0,moving:false}; m.warning=m.attacking=false; }
  let hit=false;
  for(let remaining=dt;remaining>1e-8;) {
    const step=Math.min(remaining,1/120); remaining-=step;
    hit=advance(g,m,s,step,night)||hit;
  }
  return hit;
}
export function mobPose(m,now) {
  const a=m.ai;
  if(!a) return {state:'idle',seconds:now};
  if (a.state==='warning') return {state:'tell',seconds:a.time/a.windup*12/(m.id==='mimic'?40:18)};
  if (a.state==='attack') {
    if(isBiomeMob(m))return {state:'attack',seconds:.5*a.time/a.duration};
    // The frog sheet peaks at frame five. Drive it from physical flight, then
    // hold the landing pose while the acid spreads instead of replaying takeoff.
    if((m.id==='frog' && a.move==='leap') || m.id==='amanita' || a.mantisMove==='jump' || ['leap','flank'].includes(a.houndMove))
      return {state:'attack',seconds:Math.min(10,1+8*a.time/a.duration)/24};
    if(m.id==='frog' && a.move==='splash') return {state:'attack',seconds:(9+2*a.time/.2)/24};
    if(a.mimicMove) return {state:'attack',seconds:.3*Math.min(1,a.time/a.duration)};
    if(a.hunterMove || a.heavyMove || a.frostAirMove || a.canopyMove || a.houndMove || a.venomMove || a.ruinsMove || a.mantisMove || a.moleMove || m.id==='puffball' || a.jungleMove || m.id==='leech' || m.id==='crab' || m.id==='doll' || m.id==='frog')
      return {state:'attack',seconds:.5*a.time/a.duration};
    const pace=rushPace(m,mobStats[m.id]);
    const rate=pace?pace.rate*runSpeed/strideLength*12/(m.id==='mimic'?40:24):1;
    return {state:'attack',seconds:a.time*rate};
  }
  if(a.moving && a.moveRate) return {state:'move',seconds:a.stride*12/(m.id==='mimic'?30:15)};
  return {state:a.moving?'move':'idle',seconds:a.time};
}
