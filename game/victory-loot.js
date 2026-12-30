import { regaliaRows, regaliaBySource } from './regalia-table.js';
import { hash } from './strata.js';
import { addStock, itemName } from './inventory.js';

// Each sign and altar has a single first victory. A stable roll per world
// prevents a reload from changing a prize or consuming the combat stream.
export function secondPrize(seed,row) {
  const roll=hash(seed,570,Number(row.recipe.slice(1)))/2**32;
  return roll<row.percent/100 ? row.extra : row.part;
}

function won(g,row) {
  return (row.mini?g.miniWins:g.bossWins)?.has(row.zone);
}

export function readableVictoryLoot(save) {
  const data=save.victoryLoot;
  if(data===undefined)return true;
  if(!data || typeof data!=='object' || Array.isArray(data))return false;
  for(const [key,record] of Object.entries(data)) {
    if(!Object.hasOwn(regaliaBySource,key))return false;
    const r=regaliaBySource[key];
    if(!(r.mini?save.miniSites?.some(p=>p.biome===r.zone && p.hp===0):save.bossWins?.includes(r.zone)) ||
       !record || !Number.isInteger(record.taken) || record.taken<1 || record.taken>2 ||
       (record.second!==r.extra && record.second!==r.part))return false;
  }
  return true;
}

function prize(g,row) {
  return {second:secondPrize(g.mapSpec?.seed??0,row),taken:0};
}

export function restoreVictoryLoot(g,save) {
  g.victoryLoot=Object.create(null);
  // Old saves only record victories. Keep their retroactive prizes in the
  // book until the player chooses to take them, without filling a small bag.
  const owned=new Set();
  for(const c of g.pack.cells)if(c)owned.add(c.item);
  for(const chest of g.chests)for(const c of chest.slots)if(c)owned.add(c.item);
  for(const d of g.decor)if(d.display)owned.add(d.display.item);
  for(const row of regaliaRows) {
    if(!won(g,row))continue;
    let {taken,second}=save?.victoryLoot?.[row.source]??prize(g,row);
    // Never reissue a piece already held, displayed or made from its part.
    if(owned.has(row.guaranteed))taken=Math.max(taken,1);
    if(owned.has(row.part) || owned.has(row.extra))taken=2;
    g.victoryLoot[row.source]={taken,second};
  }
}

export function victoryLootDelta(g) {
  // A completely untouched reward is reproducible from seed + victory alone.
  const records=Object.entries(g.victoryLoot).filter(([id,r])=>r.taken && won(g,regaliaBySource[id]));
  return records.length?{victoryLoot:Object.fromEntries(records.map(([id,r])=>[id,{...r}]))}:{};
}

export function waitingPrizes(g) {
  return regaliaRows.filter(r=>g.victoryLoot?.[r.source]?.taken<2);
}

// Only the next undelivered item is eligible. Claim and inventory are written
// by the same world snapshot, even when just one space is available.
export function collectVictoryLoot(g,source) {
  const row=regaliaBySource[source], record=g.victoryLoot?.[source];
  if(!record || !won(g,row) || record.taken>=2 || g.h.hp<=0 || g.respawn>0)return 0;
  const before=record.taken;
  const items=[row.guaranteed,record.second];
  while(record.taken<2 && addStock(g,items[record.taken],1))record.taken++;
  if(record.taken>before)g.sounds.push('loot');
  return record.taken-before;
}

export function grantVictoryLoot(g,source) {
  const row=regaliaBySource[source];
  if(!row || !won(g,row) || g.victoryLoot[source])return;
  const record=g.victoryLoot[source]=prize(g,row);
  collectVictoryLoot(g,source);
  const items=itemName(row.guaranteed)+' + '+itemName(record.second);
  const hint=record.taken<2?'Забери остаток в меню «Добыча»':
    record.second===row.part?'Открыт рецепт · '+itemName(row.extra):'Комплект собран';
  return {items,hint};
}
