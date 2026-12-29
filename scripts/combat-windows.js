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
  function close(time,to,status) {
    if(!measured.includes(phase))return;
    const window={move,phase,start:seconds(start),seconds:seconds(time-start),status,from,to};
    if(venomHeavy)window.venomHeavy=true;
    windows.push(window);
    return window;
  }
  function sample(g,m) {
    const next=g.h.grab?.mob===m?'grab':m.stun>0?'stun':m.freeze>0?'freeze':
      m.id==='slime'?(m.attacking?'attack':m.warning?'warning':'idle'):m.ai?.state??'idle';
    // A missed leech lunge changes its internal move to hide during recovery.
    const nextMove=(next==='recover' || next==='opening')?move:selectedMove(m);
    if(next===phase && move===nextMove)return;
    const previous=close(g.t,next,result({phase,move,from},next,nextMove));
    from=phase;phase=next;move=nextMove;start=g.t;
    venomHeavy=move==='sting' && m.ai?.venomHeavy;
    return previous;
  }
  function finish(time,outcome) {
    close(time,outcome,'incomplete');
    return windows;
  }
  return {sample,finish};
}
