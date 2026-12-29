import { ancientItem } from './ancient-items.js';
import { relicNames } from './relics.js';
import { workshopNames } from './workshop.js';
import { fishingItems } from './fishing-items.js';
// Fixed cells are authoritative. A plan uses a private draft until every cost
// and output fits, including space freed by the last unit of an ingredient.
import { MAX_STACK, remainderStack, woodSpecies } from './backpack.js';

export const materials = ['dirt','stone','wood','crop','spark','ore','rareOre','apple','workbench','chest',
  'plank','furnace','anvil','ironOre','iron','nail','fence','paving','campfire'];
for (const item of Object.keys(workshopNames)) if (!materials.includes(item)) materials.push(item);
materials.push(...Object.keys(fishingItems));
export const canStore = item => typeof item==='string' && (materials.includes(item) || Object.hasOwn(relicNames,item) || !!ancientItem(item));
const valid = (item,n) => materials.includes(item) && Number.isSafeInteger(n) && n > 0;

export function stockCount(g,item) {
  return g.pack.cells.reduce((sum,c)=>sum+(c?.item===item ? c.count : 0),0);
}

export function stockRoom(g,item,species) {
  species=woodSpecies({item,species});
  if (!materials.includes(item)) return 0;
  return g.pack.cells.reduce((sum,c)=>sum+(!c ? (item==='bow'?1:MAX_STACK) : !c.instanceId && c.item===item && woodSpecies(c)===species && item!=='bow' ? MAX_STACK-c.count : 0),0);
}

export function insert(pack,item,n,species) {
  species=woodSpecies({item,species});
  if (!valid(item,n)) return 0;
  let left=n;
  for (const empty of [false,true]) {
    for (let i=0;i<pack.cells.length && left;i++) {
      const c=pack.cells[i];
      if (empty ? c!==null : c?.item!==item || c.instanceId || woodSpecies(c)!==species || item==='bow') continue;
      const count=Math.min(left,(item==='bow'?1:MAX_STACK)-(c?.count??0));
      if (count) pack.cells[i]={...c,item,...(species && {species}),count:(c?.count??0)+count};
      left-=count;
    }
  }
  return n-left;
}

export function withdraw(pack,item,n,slot,selected) {
  if (!valid(item,n) && !(typeof item==='string' && (Object.hasOwn(relicNames,item) || ancientItem(item)) && n===1)) return 0;
  const cells=pack.cells;
  let left=n;
  function consume(i) {
    const cell=cells[i];
    if (cell?.item!==item) return;
    const count=Math.min(left,cell.count);
    left-=count;
    if (count<cell.count) cells[i]=remainderStack(cell,cell.count-count);
    else {
      cells[i]=null;
      pack.quick=pack.quick.map(r=>r?.slot===i ? null : r);
    }
  }
  if (slot!==undefined) {
    if (Number.isInteger(slot)) consume(slot);
  } else {
    const ref=pack.quick[selected];
    if (ref) consume(ref.slot);
    for (let i=0;i<cells.length && left;i++) consume(i);
  }
  return n-left;
}

export function stockPlan(g,inputs,outputs) {
  const draft={...g.pack,cells:g.pack.cells.slice()};
  for (const {item,count} of inputs)
    if (!valid(item,count) || withdraw(draft,item,count)!==count) return null;
  for (const {item,count} of outputs)
    if (!valid(item,count) || insert(draft,item,count)!==count) return null;
  return draft;
}

export function canAddStock(g,amounts) {
  const outputs=Object.entries(amounts).filter(([,n])=>n!==0).map(([item,count])=>({item,count}));
  return !!stockPlan(g,[],outputs);
}
