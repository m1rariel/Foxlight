import { activeAncient, yesterdayLight } from './ancient-items.js';

export const ancientStrokeGap=.28;
export const ancientAnimationTime=.4;
const point=p=>({x:p.x,y:p.y});

export function releaseAncientCharge(g,hit,scene=g) {
  const state=scene.ancient;
  if(!state)return;
  if(hit.ancient===yesterdayLight && state.echo) {
    state.replay={...state.echo,at:g.t,next:0};
    delete state.echo;
  }
}

export function recordAncientStrike(g,hit,scene=g) {
  if(!hit.ancient || hit.ancient!==activeAncient(g.h) || hit.fangMove)return;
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
}

export function tickAncientCombat(g,repeat,scene=g) {
  const state=scene.ancient;
  if(!state)return;
  const replay=state.replay;
  if(replay && replay.next<3 && g.t+1e-8>=replay.at+replay.next*ancientStrokeGap+.12) {
    const stroke=replay.strokes[replay.next++];
    repeat(g,replay,stroke);
  }
  if(replay?.next===3 && g.t-replay.at>=2*ancientStrokeGap+ancientAnimationTime)delete state.replay;
}
