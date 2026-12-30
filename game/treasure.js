import { landscapeAt } from './biomes.js';
import { hash } from './strata.js';
import { siteReused, treasureSites } from './treasure-sites.js';
import { besideChest } from './treasure-halls.js';
import { treasureRows, treasureById } from './treasure-table.js';
import { addStock, syncInventory } from './inventory.js';
import { insert } from './stock.js';

// No combat or terrain RNG. Optional lines also have their own quantity roll.
export function treasureRoll(seed,row) {
  const key=Number(row.recipe.slice(1));
  const unit=i=>hash(seed^0x573,key,i)/2**32;
  const stack=(item,count)=>({item,count,left:count});
  const items=[stack(unit(0)<row.percent/100 ? row.item : row.part,1)];
  for(const [i,s] of row.supplies.entries()){
    if(unit(1+2*i)<s.percent/100)
      items.push(stack(s.item,s.min+Math.floor(unit(2+2*i)*(s.max-s.min+1))));
  }
  return items;
}

function validStack(c,min,max){
  return Number.isInteger(c?.count) && c.count>=min && c.count<=max &&
    Number.isInteger(c.left) && c.left>=0 && c.left<=c.count;
}
function validContents(row,items){
  if(!Array.isArray(items) || !validStack(items[0],1,1) ||
     ![row.item,row.part].includes(items[0].item))return false;
  let i=1;
  for(const s of row.supplies){
    if(items[i]?.item===s.item){
      if(!validStack(items[i++],s.min,s.max))return false;
    }else if(s.percent===100)return false;
  }
  return i===items.length;
}
export function readableTreasures(map,save){
  const {treasureSites:sites,treasureLoot:loot,mapSpec}=save;
  if(sites===undefined && loot===undefined)return true;
  if(save.version!==2 || !(mapSpec?.generatorVersion>=8) || !Array.isArray(sites) || sites.length>8 || !map.biomeAt)return false;
  const ids=new Set();
  for(const p of sites){
    if(typeof p?.id!=='string' || !treasureById[p.id]?.field || ids.has(p.id) ||
       !Number.isSafeInteger(p.x) || !Number.isSafeInteger(p.y) ||
       p.x<map.west || p.x>=map.east || p.y<=map.top || p.y>=map.bottom ||
       landscapeAt({map,mapSpec},p.x,p.y-1)!==p.id)return false;
    ids.add(p.id);
  }
  if(loot===undefined)return true;
  if(!loot || typeof loot!=='object' || Array.isArray(loot))return false;
  for(const [id,items] of Object.entries(loot)){
    if(!Object.hasOwn(treasureById,id))return false;
    const row=treasureById[id];
    if(row.field?!ids.has(id):id==='green'?!save.greenPortal?.claimed:
      !save.gates?.some(p=>String(p.room??p.color)===id))return false;
    if(!validContents(row,items))return false;
  }
  return true;
}

const copySites=sites=>sites.map(({id,x,y})=>({id,x,y}));
const copyLoot=loot=>Object.fromEntries(Object.entries(loot).map(([id,items])=>
  [id,items.map(({item,count,left})=>({item,count,left}))]));

export function restoreTreasures(g,save){
  g.treasureSites=save?.treasureSites ? copySites(save.treasureSites) : treasureSites(g);
  g.treasureLoot=copyLoot(save?.treasureLoot??{});
  g.treasureRevision=0;
  // Only legacy saves predate site records. The old cave already paid
  // its key and coins. A missing row in a newer save must not reissue it.
  if(g.greenPortal?.claimed && !g.treasureLoot.green){
    const items=treasureRoll(g.mapSpec.seed,treasureById.green);
    if(save?.treasureSites!==undefined)for(const c of items)c.left=0;
    g.treasureLoot.green=items;
  }
}
export function treasureDelta(g){
  if(!(g.mapSpec?.generatorVersion>=8))return {};
  return {treasureSites:copySites(g.treasureSites),
    ...(Object.keys(g.treasureLoot).length && {treasureLoot:copyLoot(g.treasureLoot)})};
}

export const treasureLeft=items=>items?.some(c=>c.left>0)??false;
export const waitingTreasures=g=>treasureRows.filter(r=>treasureLeft(g.treasureLoot?.[r.id]));
const available=g=>g.h.hp>0 && !(g.respawn>0) && !g.fallen && !g.noclip;

// Leftovers belong to this world, not to the storage/crafting chest network.
// In particular they are never consumed automatically by a nearby workbench.
export function takeTreasure(g,id,index,slot,one=false){
  const items=g.treasureLoot[id];
  if(!Object.hasOwn(treasureById,id) || !items || !available(g))return 0;
  let total=0;
  for(const [i,c] of items.entries())if(c.left && (index===undefined || index===i)){
    const count=one?1:c.left;
    let n;
    if(slot===undefined)n=addStock(g,c.item,count);
    else {
      if(!Number.isInteger(slot) || slot<0 || slot>=g.pack.cells.length || index===undefined)return 0;
      // Use the ordinary stacking rules, restricted to the chosen destination.
      const cells=[g.pack.cells[slot]];
      n=insert({cells},c.item,count);
      if(n){
        g.pack.cells[slot]=cells[0];
        syncInventory(g);
      }
    }
    c.left-=n;
    total+=n;
  }
  if(total){
    g.treasureRevision++;
    g.sounds.push('loot');
  }
  return total;
}

export function treasurePrompt(g,id){
  const items=g.treasureLoot[id];
  return !items || treasureLeft(items)?'Открыть сундук':'Сундук пуст';
}

export function nearbyTreasure(g){
  if(!available(g) || g.expedition || g.h.grab || !g.h.grounded)return;
  return g.treasureSites.find(p=>Math.abs(p.x-g.h.x)<=20 && Math.abs(p.y-g.h.y)<=16 &&
    (!g.treasureLoot[p.id] || treasureLeft(g.treasureLoot[p.id]) && !siteReused(g,p)));
}

// Only the two physical interaction handlers call this. The field guide
// may take existing leftovers, never generate contents or pay out coins.
export function openTreasure(g,id){
  if(!available(g) || !Object.hasOwn(treasureById,id))return;
  const site=g.expedition?besideChest(g.expedition):nearbyTreasure(g);
  if(site?.id!==id || site.ready===false)return;
  const row=treasureById[id],first=!g.treasureLoot[id];
  let coins=0;
  if(first){
    if(id==='green')g.greenPortal.claimed=true;
    coins=Math.min(row.coins,Number.MAX_SAFE_INTEGER-g.coins);
    g.coins+=coins;
    g.treasureLoot[id]=treasureRoll(g.mapSpec.seed,row);
    g.treasureRevision++;
    g.used=true;
  }
  const items=g.treasureLoot[id];
  if(!treasureLeft(items))return;
  g.openLoot={id,coins,key:first && id==='green'};
  if(first)g.sounds.push('loot');
}
