import { defeatPose } from './boss-exit.js';
import { period, impactLength } from './boss-fight.js';

// Cost in wall-clock time of one fixed simulation step. A camera cut never
// changes the size of a physics step, input order or the duration of a parry.
const ease=t=>t*t*(3-2*t);
function release(t,peak) {
  return t>=1?1:1+(peak-1)*(1-ease(t));
}
export function arenaTimeCost(scene,now) {
  if(!scene)return 1;
  const m=scene.boss;
  if(!m){
    const ending=defeatPose(scene,now);
    return ending?release(ending.age/.23,4):1;
  }
  if(m.intro || m.phase!==2 || m.mirror?.copy)return 1;
  // change runs at .6/s. Briefly suspend the transformation, then accelerate.
  const turn=release((m.change??1)/.15,3);
  if(m.pattern!==7)return turn;
  const contact=m.time-period(m)+impactLength;
  const cut=contact<0?release(-contact/.105,2.6):release(contact/.14,2.6);
  return Math.max(turn,cut);
}
