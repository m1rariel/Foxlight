import { hash } from './strata.js';
import { anglerByZone, anglerRows } from './angler-table.js';
import { addStock, itemName } from './inventory.js';
import { names } from './biomes.js';
import { catchItems, catchModes } from './fishing-items.js';
import { noteCatch } from './professions.js';

const modes=catchModes.map(m=>m.id);
export const fishingZone=(g,x,y)=>g.map.biomeAt?.(x,y)??'valley';

// Number successful landings separately for each fishery and mode. A miss,
// an interrupted cast or a full pack cannot reroll the next catch.
export function anglerRoll(seed,row,kind,n){
  const key=hash(seed^0x576,Number(row.recipe.slice(1)),modes.indexOf(kind));
  const unit=i=>hash(key,n,i)/2**32;
  const {local,ready,pieces,quantity,extra}=row.odds[kind],{supply}=row;
  const tackle=unit(0)*100, items=[];
  if(tackle<ready)items.push({item:row.item,count:1});
  else if(tackle<ready+pieces)items.push({item:row.part,count:quantity});
  if(unit(1)<local/100)items.push({item:row.fish,count:1});
  if(unit(2)<extra/100)items.push({item:supply.item,count:supply.min+Math.floor(unit(3)*(supply.max-supply.min+1))});
  return items;
}

const record=o=>o && typeof o==='object' && !Array.isArray(o) && Object.getPrototypeOf(o)===Object.prototype;
export function readableFishingLog({fishingLog:log}){
  if(log===undefined)return true;
  if(!record(log))return false;
  for(const [zone,c] of Object.entries(log)){
    if(!Object.hasOwn(anglerByZone,zone) || !record(c) || !record(c.pending) ||
       Object.keys(c).length!==4 || !modes.every(k=>Number.isSafeInteger(c[k]) && c[k]>=0))return false;
    const r=anglerByZone[zone], n=c.common+c.rare+c.legendary;
    if(!n || n>0xffffffff)return false;
    const limits={[r.fish]:n,[r.item]:n,[r.part]:n+c.legendary,[r.supply.item]:n*r.supply.max};
    for(const [key,count] of Object.entries(c.pending)){
      if(!Object.hasOwn(limits,key) || !Number.isSafeInteger(count) || count<=0 || count>limits[key])return false;
    }
    const parts=c.pending[r.part]??0, gear=c.pending[r.item]??0;
    if(gear+Math.max(Math.ceil(parts/2),parts-c.legendary)>n)return false;
  }
  return true;
}
const copyLog=log=>Object.fromEntries(Object.entries(log).map(([zone,c])=>
  [zone,{...c,pending:{...c.pending}}]));
export function restoreFishingLog(g,save){
  g.fishingLog=copyLog(save?.fishingLog??{});
  g.anglerRevision=0;
}
export function fishingDelta(g){
  return Object.keys(g.fishingLog).length?{fishingLog:copyLog(g.fishingLog)}:{};
}

export const hasCatch=(g,zone)=>Object.keys(g.fishingLog?.[zone]?.pending??{}).length>0;
export const waitingCatches=g=>anglerRows.filter(r=>hasCatch(g,r.zone));

// The original catch and its experience are inseparable. Only additional
// items can be set aside, and only the untransferred units are recorded.
export function landCatch(g,{zone,kind}){
  const base=catchItems[kind];
  if(!addStock(g,base,1))return;
  const c=g.fishingLog[zone]??={common:0,rare:0,legendary:0,pending:{}};
  const items=anglerRoll(g.mapSpec?.seed??0,anglerByZone[zone],kind,c[kind]++);
  noteCatch(g.professions);
  g.anglerRevision++;
  let left=false;
  for(const {item,count} of items){
    const rest=count-addStock(g,item,count);
    if(rest){
      c.pending[item]=(c.pending[item]??0)+rest;
      left=true;
    }
  }
  const lines=['+1 '+itemName(base)+' · '+names[zone]];
  if(items.length)lines.push(items.map(c=>itemName(c.item)+' ×'+c.count).join(' · '));
  if(left)lines.push('Остаток · Добыча · Рыбалка · F');
  return lines.join('\n');
}

export function takeCatch(g,zone){
  if(!Object.hasOwn(anglerByZone,zone) || !hasCatch(g,zone) || g.h.hp<=0 || g.respawn>0 || g.fallen || g.noclip)return 0;
  const {pending}=g.fishingLog[zone];
  let total=0;
  for(const [item,count] of Object.entries(pending)){
    const n=addStock(g,item,count);
    if(n===count)delete pending[item];
    else pending[item]-=n;
    total+=n;
  }
  if(total){
    g.anglerRevision++;
    g.sounds.push('loot');
  }
  return total;
}
