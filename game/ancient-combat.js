import { activeAncient, dawnThread, yesterdayLight } from './ancient-items.js';
import { CELL } from './grid.js';
import { combatTargets } from './mini-sites.js';
import { mobLineOfSight, mobProtected } from './mob-perception.js';
import { hop } from './slime-motion.js';

export const ancientStrokeGap=.28;
export const ancientAnimationTime=.4;
const pulseInterval=.65;
const maxBridgeLength=8*CELL;
const bridgeTolerance=1e-7;
const point=p=>({x:p.x,y:p.y});
const living=m=>m.hp>0 && !(m.respawn>0 || m.ai?.buried);

export function releaseAncientCharge(g,hit,scene=g) {
  const state=scene.ancient;
  if(!state)return;
  if(hit.ancient===yesterdayLight && state.echo) {
    state.replay={...state.echo,at:g.t,next:0};
    delete state.echo;
  }
  if(hit.ancient===dawnThread && state.thread) {
    state.burst={...state.thread,at:g.t};
    delete state.thread;
    hit.detonatedThread=true;
  }
}

export function recordAncientStrike(g,hit,target,scene=g) {
  if(!hit.ancient || hit.ancient!==activeAncient(g.h) || hit.fangMove) {
    if(scene.ancient)delete scene.ancient.mark;
    return;
  }
  const state=scene.ancient??={};
  if(hit.ancient===yesterdayLight && !hit.heavy && !hit.counter && !hit.finish) {
    const {index,face,power,reach,strong,damageType,down}=hit;
    const stroke={index,face,power,reach,strong,damageType,down};
    if(index===1)state.strokes=[stroke];
    else if(state.strokes?.length===index-1)state.strokes.push(stroke);
    if(index===3 && state.strokes?.length===3) {
      state.echo={...point(scene===g?g.h:scene),species:g.h.species,face,at:g.t,strokes:state.strokes};
      delete state.strokes;
    }
  }
  if(hit.ancient===dawnThread) {
    if(!target || hit.detonatedThread) delete state.mark;
    else if(!state.mark) state.mark=target;
    else {
      state.thread={a:state.mark,b:target,pulseAt:g.t+pulseInterval};
      delete state.mark;
    }
  }
}

const worldThreadPath=(g,x,y,toX,toY)=>!mobProtected(g,toX) && mobLineOfSight(g,x,y,toX,toY);

function threadContact(g,line,m,clear) {
  const {a,b}=line;
  const dx=b.x-a.x,dy=b.y-a.y;
  const y=m.y-hop(m)-10;
  const length2=dx*dx+dy*dy;
  const t=length2 ? Math.max(0,Math.min(1,((m.x-a.x)*dx+(y-a.y)*dy)/length2)) : 0;
  const x=a.x+dx*t, nearY=a.y+dy*t;
  return Math.hypot(m.x-x,y-nearY)<=14 && clear(g,x,nearY,m.x,y);
}

export function threadSlows(g,m,scene=g,clear=worldThreadPath) {
  return !!scene.ancient?.thread && living(m) && threadContact(g,scene.ancient.thread,m,clear);
}

export function tickAncientCombat(g,damage,repeat,scene=g,targets,clear=worldThreadPath) {
  const state=scene.ancient;
  if(!state)return;
  const replay=state.replay;
  if(replay && replay.next<3 && g.t+1e-8>=replay.at+replay.next*ancientStrokeGap+.12) {
    const stroke=replay.strokes[replay.next++];
    repeat(g,replay,stroke);
  }
  if(replay?.next===3 && g.t-replay.at>=2*ancientStrokeGap+ancientAnimationTime)delete state.replay;
  const blast=state.burst;
  const pulse=state.thread;
  const explode=blast && !blast.fired;
  const periodic=pulse && g.t+1e-8>=pulse.pulseAt;
  if(explode || periodic) {
    if(explode)blast.fired=true;
    if(periodic)pulse.pulseAt=g.t+pulseInterval;
    for(const m of targets??combatTargets(g)) {
      if(!living(m))continue;
      if(explode && threadContact(g,blast,m,clear))
        damage(g,m,m.y-hop(m),Math.sign(m.x-blast.a.x)||1,3,null,blast.a.x);
      else if(periodic && threadContact(g,pulse,m,clear))
        damage(g,m,m.y-hop(m),Math.sign(m.x-pulse.a.x)||1,1,null,pulse.a.x);
    }
  }
  for(const key of ['burst','swap'])
    if(state[key] && g.t-state[key].at>=ancientAnimationTime)delete state[key];
}

export function formDawnBridge(g,scene=g) {
  const state=scene.ancient;
  if(!state?.thread)return 'Нить рассвета · нужны два попадания';
  const {a,b}=state.thread;
  if(Math.hypot(b.x-a.x,b.y-a.y)>maxBridgeLength)return 'Нить рассвета · метки слишком далеко';
  const [left,right]=a.x<=b.x?[a,b]:[b,a];
  const extra=Math.max(0,(12-(right.x-left.x))/2);
  state.bridge={a:{x:left.x-extra,y:left.y+10},b:{x:right.x+extra,y:right.y+10},at:g.t};
  delete state.thread;
  delete state.mark;
  return 'Нить рассвета · дорожка';
}

export function bridgeFloor(scene,x) {
  const bridge=scene.ancient?.bridge;
  if(!bridge || x<bridge.a.x || x>bridge.b.x)return Infinity;
  const {a,b}=bridge;
  return a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);
}

export function followBridge(g,prevX,blocked) {
  const h=g.h;
  if(g.drop>0 || !h.grounded || h.vy<0 || prevX===h.x)return;
  const from=bridgeFloor(g,prevX), to=bridgeFloor(g,h.x);
  if(Math.abs(from-h.y)<=bridgeTolerance && Number.isFinite(to) && !blocked(g,h.x,to))h.y=to;
}

export function landOnBridge(g,nextY) {
  const {h}=g;
  const y=bridgeFloor(g,h.x);
  return g.drop<=0 && h.vy>=0 && y+bridgeTolerance>=h.y && y<=nextY ? y : Infinity;
}
