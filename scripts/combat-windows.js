import { inSun } from '../game/desert-weather.js';
import { mobStats } from '../game/mob-ai.js';

// Read the move selected by the species AI. In particular mimicMove distinguishes
// the tongue animation from the generic "grab" used for collision handling.
function selectedMove(m) {
  if(m.id==='slime')return 'jump';
  const a=m.ai;
  return a?.mimicMove??a?.airMove??a?.jungleMove??a?.canopyMove??a?.mantisMove??
    a?.moleMove??a?.venomMove??a?.ruinsMove??a?.houndMove??a?.heavyMove??
    a?.frostAirMove??a?.hunterMove??a?.move??null;
}

const seconds=t=>Math.round(t*1000)/1000;
const measured=['warning','attack','recover','opening','grab'];

function result({phase,move,from},next,nextMove) {
  if(next==='stun' || next==='freeze' || next==='return')return 'interrupted';
  if(phase==='warning') {
    if((next==='attack' || next==='grab') && move===nextMove)return 'complete';
    if(next==='parry' || next==='shell' || (move==='feint' && next==='warning') ||
      (move==='wake' && next==='recover'))return 'unpaired';
    return 'interrupted';
  }
  if(phase==='recover' || phase==='opening') {
    if(from!=='attack' && from!=='grab')return 'unpaired';
    if(!['idle','warning','shell'].includes(next))return 'interrupted';
  }
  return 'complete';
}

// Sample after each simulation step. A grab suspends the AI while its stored
// state already says recover. Slimes have no recover state in the simulation.
export function combatWindows() {
  const windows=[];
  let phase='idle',move=null,start=0,from=null,venomHeavy=false;
  let context=[];
  function close(time,to,status) {
    if(!measured.includes(phase))return;
    const window={move,phase,start:seconds(start),seconds:seconds(time-start),status,from,to};
    if(venomHeavy)window.venomHeavy=true;
    if(context.length)window.context=context;
    windows.push(window);
    return window;
  }
  function sample(g,m) {
    const next=g.h.grab?.mob===m?'grab':m.stun>0?'stun':m.freeze>0?'freeze':
      m.id==='slime'?(m.attacking?'attack':m.warning?'warning':'idle'):m.ai?.state??'idle';
    // A missed leech lunge changes its internal move to hide during recovery.
    const nextMove=(next==='recover' || next==='opening')?move:selectedMove(m);
    if(next===phase && move===nextMove){
      // A bat can still be returning to the ceiling after its normal cooldown.
      if(phase==='recover' && m.id==='bat' && m.ai.time>mobStats.bat.cooldown &&
          !context.includes('ceilingReturn'))context.push('ceilingReturn');
      return;
    }
    // These two delays use the conditions on the final recovery step.
    if(phase==='recover' && next==='shell' && m.id==='snail' && m.plantLit===true)context.push('light');
    if(phase==='recover' && next==='idle' && m.id==='cobra' && !context.includes('comboPending') &&
        g.map?.ground && inSun(g,m))context.push('sun');
    const previous=close(g.t,next,result({phase,move,from},next,nextMove));
    from=phase;phase=next;move=nextMove;start=g.t;
    context=[];
    if(phase==='warning'){
      if(from==='attack')context.push('chain');
      if(m.id==='jelly' && move==='pulse' && m.plantLit===false)context.push('shadow');
    }
    if(phase==='recover' && from==='attack'){
      if(m.id==='mantis' && m.ai.mantisOffBalance)context.push('offBalance');
      if(m.id==='mimic' && move==='tongue' && m.ai.rest===1.2)context.push('tongueMiss');
      if((m.id==='cobra' || m.id==='scorpion') && m.ai.comboPending)context.push('comboPending');
    }
    venomHeavy=move==='sting' && m.ai?.venomHeavy;
    return previous;
  }
  function finish(time,outcome) {
    close(time,outcome,'incomplete');
    return windows;
  }
  return {sample,finish};
}
