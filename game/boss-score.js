// Original arena loops for the existing Foxlight synthesizer. The second
// phase introduces subdivisions while preserving the arena's pitch material.
const parts={
  valley:[43,.43,[0,7,3,10,5,3,8,7],'chip'],
  mushroom:[46,.48,[0,1,8,3,10,6,3,1],'bell'],
  desert:[41,.38,[0,8,1,4,7,10,4,1],'chip'],
  frost:[47,.44,[0,5,1,8,3,10,6,2],'bell'],
  jungle:[45,.36,[0,5,10,3,7,2,9,5],'bell'],
  depths:[38,.46,[0,6,2,1,7,8,3,6],'sine'],
  crystal:[44,.405,[0,9,4,11,4,9,0,-3],'bell'],
  sky:[49,.5,[0,11,7,14,6,9,4,2],'bell'],
};
export const arenaTracks=Object.keys(parts).flatMap(id=>[1,2].map(phase=>'boss_'+id+'_'+phase));
const hz=n=>440*2**((n-69)/12);
export function arenaScore(id,play) {
  const [,biome,phase]=id.split('_');
  const [root,period,motif,tone]=parts[biome];
  const intense=phase==='2',beat=period*(intense?.8:1);
  if(!play)return 16*beat;
  for(let i=0;i<16;i++){
    const at=i*beat,step=motif[i%8];
    const bass=hz(root+(i<8?0:motif[4]-12));
    if(i%2===0)play(at,beat*2.3,bass,bass,.095,'sine',.023);
    if(i%4===0 || intense && i%2===0)play(at,.22,134,47,.11,'sine');
    const lead=hz(root+12+step+(i>7?5:0));
    play(at,beat*1.45,lead,lead,.053,tone,.012);
    if(intense || i%3===1) {
      const answer=hz(root+19+motif[(i+3)%8]);
      play(at+beat*.5,beat*.73,answer,answer,.033,'bell');
      play(at+beat*.5,.08,820,175,.038,'noise');
    }
  }
}
