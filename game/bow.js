export const bowTool=6;
export const durability=bow=>(bow.durability??100)-(bow.wearQuarter??0)/4;
export function wearBow(g,bow){
  const remaining=Math.max(0,durability(bow)-(g.rules?.wear??100)/100);
  bow.durability=Math.ceil(remaining);
  const quarter=4*(bow.durability-remaining);
  if(quarter)bow.wearQuarter=quarter;
  else delete bow.wearQuarter;
}
export function identifyBow(g,bow){
  if(!bow.bowId){
    const used=new Set([...g.pack.cells,...g.chests.flatMap(c=>c.slots)].map(c=>c?.bowId));
    let id=1;
    while(used.has(id))id++;
    bow.bowId=id;
  }
  return bow.bowId;
}
export function equippedBow(g){
  if(!g.equippedBowId)return;
  return g.pack.cells.find(c=>c?.item==='bow' && c.bowId===g.equippedBowId);
}
export function selectedBow(g){
  const link=g.pack.quick[g.quickSlot];
  const stack=link && g.pack.cells[link.slot];
  if(stack?.item==='bow')return stack;
  return equippedBow(g) ?? g.pack.cells.find(c=>c?.item==='bow');
}
export function syncBow(g){
  const hand=['mainHand','offHand'].find(k=>g.gear?.[k]==='bow');
  if(!hand){delete g.equippedBowId;return;}
  if(equippedBow(g))return;
  delete g.gear[hand];
  delete g.equippedBowId;
}
