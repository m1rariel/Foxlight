export const bowTool=6;
export const durability=bow=>(bow.durability??100)-(bow.wearQuarter??0)/4;
export function wearBow(g,bow){
  const remaining=Math.max(0,durability(bow)-(g.rules?.wear??100)/100);
  bow.durability=Math.ceil(remaining);
  const quarter=4*(bow.durability-remaining);
  if(quarter)bow.wearQuarter=quarter;
  else delete bow.wearQuarter;
}
// A damaged save can repeat a number. Keep the first backpack match (the
// equipped bow) and let later copies get a fresh number when first equipped.
export function restoreBowIds(g){
  const seen=new Set();
  function scan(cells){
    for(const cell of cells){
      if(cell?.item!=='bow' || !cell.bowId)continue;
      if(seen.has(cell.bowId))delete cell.bowId;
      else seen.add(cell.bowId);
    }
  }
  scan(g.pack.cells);
  for(const chest of g.chests)scan(chest.slots);
}
export function identifyBow(g,bow){
  if(!bow.bowId){
    const used=new Set();
    function collect(cells){
      for(const cell of cells)if(cell?.bowId)used.add(cell.bowId);
    }
    collect(g.pack.cells);
    if(g.coopHost)collect(g.coopHost.pack.cells);
    for(const guest of g.guests??[])collect(guest.pack.cells);
    for(const profile of Object.values(g.coopProfiles??{})){
      if(Array.isArray(profile?.inventory?.cells))collect(profile.inventory.cells);
    }
    for(const d of g.decor??[])if(d.display?.bowId)used.add(d.display.bowId);
    for(const chest of g.chests)collect(chest.slots);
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
