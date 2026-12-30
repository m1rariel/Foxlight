import { birdRetreats } from './mob-tactics.js';
import { callRange } from './desert-hound.js';
import { CELL } from './grid.js';
import { mobStats } from './mob-ai.js';
import { mobLineOfSight, mobProtected, updateMobPerception } from './mob-perception.js';
import { hop } from './slime-motion.js';
import { horizontal, vertical } from './terrain.js';

const reserveDelay=[.6,.3,.15,0];
const limits={valley:2,jungle:3,mushroom:3,desert:4,frost:4,crystal:5,depths:5};
const alive=m=>m.hp>0 && !(m.respawn>0);
const side=(h,m)=>Math.sign(m.x-h.x)||1;
const ranged=m=>['ball','spores','stretch','point'].includes(mobStats[m.id]?.action);

function howl(g,caller) {
  if(caller.called) return;
  caller.called=true;
  let answered=false;
  for(const ally of g.slimes) {
    if(ally===caller || ally.id!=='hound' || !alive(ally) || ally.stun>0 || ally.freeze>0 ||
       Math.hypot(ally.x-caller.x,ally.y-caller.y)>callRange ||
       mobProtected(g,ally.x)) continue;
    if(!ally.perception?.visible) ally.heard={x:caller.x,y:caller.y,until:g.t+2};
    ally.called=true;
    answered=true;
  }
  if(answered) {
    caller.howlUntil=g.t+.8;
    g.sounds.push('howl');
  }
}

function clearExit(g,dir) {
  const h=g.h, x=h.x+dir*3*CELL;
  return x>g.map.west+6 && x<g.map.east-6 && horizontal(g,h,x)===x &&
    Number.isFinite(vertical(g,{x,y:h.y},h.y+3*CELL));
}

// Reserve during the tell so a visible windup is a promise. Recovery, waiting,
// and approaches do not get to evict a committed attack.
export function coordinatePack(g,night,dt,views) {
  const h=g.h;
  let members;
  let vacancies=0;
  for(const m of g.slimes) {
    const previous=m.pack;
    m.pack=null;
    m.packSense=null;
    if(!alive(m) || m.stun>0 || m.freeze>0 || m===h.grab?.mob) {
      if(previous?.canAttack || previous?.joinAt!==undefined) vacancies++;
      continue;
    }
    const stats=mobStats[m.id];
    const feetY=m.y-hop(m);
    // Take the same perception sample all participants will use this tick.
    const noise=m.id==='mole' && m.heard?.until>g.t ? m.heard : null;
    const view=views?.get(m) ?? g;
    m.packSense=updateMobPerception(view,m,stats?Math.min(dt,1/120):dt,night,
      stats?{fly:stats.fly}:{feetY,lineOfSight:()=>mobLineOfSight(g,m.x,feetY-17,view.h.x,view.h.y-17)});
    if(noise) m.packSense.moleNoise=noise;
    if(!m.packSense.engaged) m.called=false;
    const active=m.attacking || m.ai?.state==='attack';
    const visible=m.packSense.visible;
    if(!visible && !active && !m.warning) continue;
    const distance=Math.hypot(m.x-view.h.x,feetY-view.h.y);
    const waiting=['recover','opening','shell','evade'].includes(m.ai?.state) ||
      (birdRetreats(m) && !active);
    const priority=active?0:m.warning?1:waiting?3:2;
    (members??=[]).push({m,target:view.h,distance,priority,waiting,previous});
  }
  if(!members) return;
  for(const {m} of members) if(m.id==='hound' && m.packSense.visible) howl(g,m);
  if(members.length===1 && !members[0].previous?.reserve) return;
  const delay=reserveDelay[g.rules?.mode??1];
  const limit=limits[g.map.biomeAt?.(h.x,h.y-1)]??2;
  // Yield the front to approaching ground fighters before starting a tell.
  for(const entry of members) {
    const {m,priority,target:h}=entry;
    if(priority!==2 || !ranged(m)) continue;
    const dir=side(h,m);
    const front=members.find(({m:other,target})=>target.x===h.x && target.y===h.y && !ranged(other) && !mobStats[other.id]?.fly &&
      side(h,other)===dir && Math.abs(other.y-m.y)<17 && (other.x-m.x)*dir>24);
    if(front) {
      entry.waiting=true;
      entry.priority=3;
      entry.rear=front.m.x+dir*24;
    }
  }
  members.sort((a,b)=>a.priority-b.priority ||
    Number(!!a.previous?.reserve)-Number(!!b.previous?.reserve) ||
    (a.previous?.joinAt??Infinity)-(b.previous?.joinAt??Infinity) || a.distance-b.distance);
  const balance=members.reduce((n,{m,target})=>n+side(target,m),0);
  let exit=balance>0?-1:1;
  if(!clearExit(g,exit) && clearExit(g,-exit)) exit=-exit;
  let slots=limit, reserve=0;
  const {m:leader,target}=members[0];
  const flank=-side(target,leader);
  for(const {m,waiting,rear,target:h,previous} of members) {
    const fly=mobStats[m.id]?.fly;
    const dir=side(h,m);
    // A replacement owns the vacated slot during its approach. A different
    // reserve cannot take the same opening or restart the timer each tick.
    const selected=slots>0 && !waiting;
    // A routine recovery rotates the front without a casualty delay.
    let joinAt;
    if(selected && previous?.reserve && !m.warning && !m.attacking) {
      joinAt=previous.joinAt;
      if(joinAt===undefined && vacancies>0) {
        joinAt=g.t+delay;
        vacancies--;
      }
    }
    const canAttack=selected && (joinAt===undefined || g.t+1e-8>=joinAt);
    const index=canAttack?limit-slots:reserve++;
    if(selected) slots--;
    const role=canAttack ? (index===0?'leader':fly?'dive':'pursue') :
      fly?'flank':ranged(m)?'support':index%2?'flank':'feint';
    const distance=role==='support'?7*CELL:role==='feint'?4*CELL+18*Math.cos(g.t*6):5*CELL;
    // Only flyers can cross the formation without blocking the escape lane.
    const wing=fly && !canAttack ? flank : dir;
    m.pack={role,canAttack,exit,reserve:!canAttack && !waiting,joinAt:canAttack?undefined:joinAt,
      x:rear??h.x+wing*(distance+index*26+(wing===exit?CELL:0)),
      y:h.y-(fly?(5+index%3*2)*CELL:0)};
    if(fly && !canAttack && wing!==dir && m.y>h.y-4*CELL) m.pack.x=m.x;
    if(!canAttack && (m.warning || m.attacking || m.ai?.state==='attack')) {
      m.warning=m.attacking=false;
      if(m.ai) {
        m.ai.state='recover';
        m.ai.time=0;
      }
    }
  }
}

// Resolve lateral crowding against terrain. Never move a body through a wall,
// into the protected area, or off a ledge to make room for a neighbour.
function reachable(g,m,target) {
  const y=m.y-hop(m), body={x:m.x,y};
  const next=horizontal(g,body,target,12,17);
  if(next<g.map.west+12 || next>g.map.east-12 || mobProtected(g,next)) return m.x;
  if(m.grounded && !mobStats[m.id]?.fly && vertical(g,{x:next,y},y,12,17)!==y) return m.x;
  return next;
}

const sameRow=(a,b)=>Math.abs(a.y-hop(a)-b.y+hop(b))<17;

export function separatePack(g,views) {
  let first,group;
  for(const m of g.slimes) {
    if(!alive(m) || m.ai?.buried || m===g.h.grab?.mob || !(m.pack || m.perception?.engaged)) continue;
    if(!first) first=m;
    else (group??=[first]).push(m);
  }
  if(!group) return;
  const target=m=>views?.get(m)?.h ?? g.h;
  group.sort((a,b)=>a.x-b.x);
  // Exchange ranks only on contact, with a traversable path in both directions.
  for(let i=1;i<group.length;i++) {
    const a=group[i-1],b=group[i];
    if(b.x-a.x>24 || !sameRow(a,b) || side(target(a),a)!==side(target(b),b)) continue;
    const [inner,outer]=side(target(a),a)>0?[a,b]:[b,a];
    if(!ranged(inner) || ranged(outer) || mobStats[outer.id]?.fly ||
       reachable(g,a,b.x)!==b.x || reachable(g,b,a.x)!==a.x) continue;
    [a.x,b.x]=[b.x,a.x];
    group[i-1]=b;
    group[i]=a;
  }
  // Spread away from the hero first. Propagate any pressure from a wall
  // back through the entire row instead of undoing a single resolved pair.
  function spread(row,dir) {
    for(let i=1;i<row.length;i++) {
      const m=row[i];
      for(let j=0;j<i;j++) {
        const other=row[j];
        if((m.x-other.x)*dir<24 && sameRow(m,other))
          m.x=reachable(g,m,other.x+dir*24);
      }
    }
  }
  const left=group.filter(m=>m.x<target(m).x).reverse();
  const right=group.filter(m=>m.x>=target(m).x);
  spread(left,-1);
  spread(right,1);
  spread(group,1);
  spread(group.reverse(),-1);
}
