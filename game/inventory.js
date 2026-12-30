import { hybrids } from './seeds.js';
import { placementTool, isPlacementMaterial } from './placement.js';
import { seriesOrRegalia } from './series.js';
import { ancientItem, isAncient } from './ancient-items.js';
import { isRelic, relicNames } from './relics.js';
import { isFang } from './fang.js';
import { syncBow, bowTool, selectedBow, durability, wearBow } from './bow.js';
import { spend, syncRingBonuses } from './vitals.js';
import { gearItems } from './gear.js';
import { workshopNames } from './workshop.js';
import { discoverMaterial } from './recipe-discovery.js';
import { ITEMS } from './catalog.js';
import { fishingItems, fishingRod, fishingTool } from './fishing-items.js';
import { unifyLayout, createBackpack, expand, move, assignQuick, copyStack, validBowData, validWoodData, QUICK_SLOTS, BASE_SLOTS, MAX_SLOTS, MAX_STACK } from './backpack.js';
import { materials, canStore, stockCount, insert, withdraw } from './stock.js';
export { materials, canStore, stockCount, stockRoom, canAddStock } from './stock.js';

const equipment = ['sword','pickaxe','axe','seeds'];
const defaults = [...equipment,'apple'];
const sections = ['materials','equipment'];
const pendingApple = new WeakSet();
const names = { ...fishingItems, ...relicNames, ...workshopNames, sword:'Меч', pickaxe:'Кирка', axe:'Топор', seeds:'Семена',
  plank:'Доска', furnace:'Печь', anvil:'Наковальня', ironOre:'Железная руда', iron:'Железо', nail:'Гвозди',
  fence:'Забор', paving:'Мощение', campfire:'Костёр', apple:'Яблоко', dirt:'Земля', ore:'Руда', rareOre:'Редкая руда', chest:'Сундук', workbench:'Верстак' };
const tools = { [fishingRod]:fishingTool, bow:bowTool, fangBlade:0, sword:0, pickaxe:1, axe:2, seeds:3, mintSeeds:3, hoe:3, apple:4 };
for (const {seed} of hybrids) tools[seed]=3;
export const itemSection = id => equipment.includes(id) ? 'equipment' : canStore(id) ? 'materials' : null;
export const packSection = id => Object.hasOwn(gearItems,id)?'equipment':itemSection(id);
const fields = {dirt:'dirt',ore:'ore',rareOre:'rareOre',apple:'fruit',chest:'chestKits',workbench:'workbenchKits'};
// The old format can only contain counters from these two tables. Preserve
// catalog order when reconstructing cells and checking compact snapshots.
const legacyMaterials = materials.filter(item => Object.hasOwn(ITEMS,item) || Object.hasOwn(fields,item));
const starter = item => ({item,count:1,instanceId:'starter:'+item});

function validRef(pack, ref) {
  return ref && typeof ref==='object' && !('section' in ref) && Number.isInteger(ref.slot) && ref.slot >= 0 && ref.slot < pack.cells.length;
}
function refFor(pack, id) {
  const slot = pack.cells.findIndex(cell => cell?.item === id);
  return slot < 0 ? null : {slot};
}

// Keep the original API for world saves, scripts and UI. These properties never
// store quantities themselves, including when a pack is replaced after sorting.
function bindCounters(g) {
  const descriptor = item => ({
    enumerable:true, configurable:true,
    get:()=>stockCount(g,item),
    set:value=>{
      if (!Number.isSafeInteger(value) || value<0) return;
      const diff=value-stockCount(g,item);
      if (diff>0) addStock(g,item,diff);
      if (diff<0) removeStock(g,item,-diff);
    },
  });
  const bag=g.bag?.slice() ?? [];
  for (const [item,{slot}] of Object.entries(ITEMS)) Object.defineProperty(bag,slot,descriptor(item));
  Object.defineProperty(g,'bag',{
    enumerable:true, configurable:true, get:()=>bag,
    set:values=>{
      if (!Array.isArray(values)) return;
      const next=values.slice();
      for (const {slot} of Object.values(ITEMS)) bag[slot]=Number.isSafeInteger(next[slot]) ? next[slot] : 0;
      bag.splice(4,bag.length,...next.slice(4));
    },
  });
  for (const [item,key] of Object.entries(fields)) Object.defineProperty(g,key,descriptor(item));
}

function legacyCount(g,item) {
  return Object.hasOwn(ITEMS,item) ? g.bag?.[ITEMS[item].slot] : g[fields[item]];
}

function legacyStock(g,item) {
  const n=legacyCount(g,item);
  return Number.isSafeInteger(n) && n>0 ? n : 0;
}

function requiredCells(g) {
  let total=0;
  for (const item of legacyMaterials) {
    const n=legacyCount(g,item);
    // Missing counters predate some items. An invalid counter cannot be
    // represented by any pack and must not be silently imported as zero.
    if (n===undefined) continue;
    if (!Number.isSafeInteger(n) || n<0) return Infinity;
    total+=Math.ceil(n/MAX_STACK);
  }
  return total;
}

function validCell(cell,section,ids) {
  if (cell===null) return true;
  const type=itemSection(cell?.item);
  if (!type || (section && type!==section) || !Number.isInteger(cell.count) || cell.count<1 || cell.count>MAX_STACK) return false;
  if (type==='materials') {
    if (!validWoodData(cell) || (cell.item==='bow' && !validBowData(cell))) return false;
    if (ancientItem(cell.item) && !isAncient(cell)) return false;
    if (Object.hasOwn(relicNames,cell.item) && !isRelic(cell)) return false;
    if (cell.instanceId===undefined) return true;
    if (cell.item==='fangBlade' ? !isFang(cell) :
        !Number.isInteger(cell.rarity) || cell.rarity<0 || cell.rarity>6) return false;
  }
  if (cell.count!==1 || typeof cell.instanceId!=='string' || !cell.instanceId || cell.instanceId.length>96 ||
      ids?.has(cell.instanceId)) return false;
  ids?.add(cell.instanceId);
  return true;
}

// A chest can outlive a damaged counter. Never admit an instance that would
// invalidate the next save or displace a displayed item on reload.
export function canReceiveStack(g,cell,sourceDisplay) {
  const id=cell.instanceId;
  return id===undefined || (validCell(cell) &&
    !g.pack.cells.some(c=>c?.instanceId===id) &&
    !g.decor?.some(d=>d!==sourceDisplay && d.display?.instanceId===id));
}

// A damaged or newer layout must not be overwritten with a partial inventory.
export function readableInventory(save, ids) {
  const layout=save.inventory;
  if (layout===undefined || layout?.version===1) {
    if(ids) for(const item of equipment)ids.add(starter(item).instanceId);
    return requiredCells(save)+equipment.length<=MAX_SLOTS;
  }
  if (![BASE_SLOTS,MAX_SLOTS].includes(layout?.capacity)) return false;
  ids??=new Set();
  if (layout.version===3) return Array.isArray(layout.cells) && layout.cells.length===layout.capacity &&
    layout.cells.every(cell=>validCell(cell,undefined,ids));
  return layout.version===2 && sections.every(section=>Array.isArray(layout[section]) &&
    layout[section].length===layout.capacity/2 && layout[section].every(cell=>validCell(cell,section,ids)));
}

export function restoreInventory(g, saved) {
  const split=[1,2].includes(saved?.version) && sections.every(k=>Array.isArray(saved[k]));
  const unified=saved?.version===3 && Array.isArray(saved.cells);
  const expanded=saved?.capacity===MAX_SLOTS && (unified ? saved.cells.length===MAX_SLOTS :
    split && sections.every(k=>saved[k].length===MAX_SLOTS/2));
  const capacity=expanded ? MAX_SLOTS : BASE_SLOTS;
  const source=unified ? saved : split ? unifyLayout(saved,capacity) : null;
  const markers=!source || saved.version===1;
  let pack=createBackpack();
  if (expanded || (markers && requiredCells(g)+equipment.length>BASE_SLOTS)) pack=expand(pack);
  const seen=new Set();
  for (let i=0;i<capacity;i++) {
    const cell=source?.cells[i];
    const item=typeof cell==='string' ? cell : cell?.item;
    const type=itemSection(item);
    if (!type || (split && type!==(i<capacity/2 ? 'materials' : 'equipment'))) continue;
    if (!markers) {
      if(!ancientItem(item) || isAncient(cell))pack.cells[i]=copyStack(cell);
      continue;
    }
    if (seen.has(item)) continue;
    const count=Math.min(MAX_STACK,legacyStock(g,item));
    if (type==='materials' && !count) continue;
    pack.cells[i]=type==='equipment' ? starter(item) : {item,count};
    if (cell.favorite===true) pack.cells[i].favorite=true;
    seen.add(item);
  }
  // Old links are resolved before filling gaps, so a deleted item cannot
  // accidentally point to the unrelated stack that takes its place.
  pack.quick=Array.from({length:QUICK_SLOTS},(_,i)=>{
    const ref=source?.quick?.[i];
    const stack=validRef(pack,ref) && pack.cells[ref.slot];
    return stack && toolFor(stack.item)!==null ? {slot:ref.slot} : null;
  });
  if (markers) {
    for (const item of legacyMaterials) {
      const remaining=legacyStock(g,item)-(seen.has(item) ? MAX_STACK : 0);
      if (remaining>0) insert(pack,item,remaining);
    }
    for (const item of equipment) if (!seen.has(item)) {
      const index=pack.cells.indexOf(null);
      if (index>=0) pack.cells[index]=starter(item);
    }
  }
  if (!source) defaults.forEach((item,i)=>{pack.quick[i]=refFor(pack,item);});
  if (!source || saved.appleDefault===true) pendingApple.add(g);
  else pendingApple.delete(g);
  g.pack=pack;
  bindCounters(g);
  return syncInventory(g);
}

export function syncInventory(g,scanRecipes=true) {
  if (!g.pack) return restoreInventory(g);
  if(g.gear){
    const hadBow=g.equippedBowId;
    syncBow(g);
    if(hadBow && !g.equippedBowId && g.h?.tool===bowTool)resetSelection(g);
    syncRingBonuses(g);
  }
  if (scanRecipes && g.knownRecipes) for (const cell of g.pack.cells) if (cell) discoverMaterial(g, cell.item);
  if (pendingApple.has(g) && !g.pack.quick[4]) g.pack.quick[4]=refFor(g.pack,'apple');
  if (g.directPlacement && !heldMaterial(g)) resetSelection(g);
  if (g.h && g.quickSlot>=0 && !g.pack.quick[g.quickSlot]) resetSelection(g);
  return g.pack;
}

export function addStock(g,item,n,species) {
  const moved=insert(g.pack,item,n,species);
  if (moved) discoverMaterial(g,item);
  if (moved && item==='apple') syncInventory(g);
  return moved;
}

export function removeStock(g,item,n,slot,scanRecipes=true) {
  const moved=withdraw(g.pack,item,n,slot,g.quickSlot);
  if (moved) syncInventory(g,scanRecipes);
  return moved;
}

export function spendArrow(g,kind,charged=false){
  const bow=selectedBow(g);
  if(!bow)return 'Нужен лук';
  if(!durability(bow))return 'Лук изношен · B у верстака';
  if(charged && g.h.stamina<2)return 'Не хватает выносливости';
  if(!removeStock(g,kind,1))return kind==='arrow'?'Нет стрел':'Нет отравленных стрел';
  if(charged)spend(g.h,'stamina',2);
  wearBow(g,bow);
  // Count fired arrows only. A charged shot is a separate move.
  const h=g.h;
  const previous=h.seriesBow===bow ? h.bowSeries : 0;
  h.seriesBow=bow;
  h.bowSeries=charged || h.tool!==bowTool ? 0 :
    kind==='arrow' ? (previous===1 || previous===2 ? 2 : 1) : previous===2 ? 3 : 0;
  return null;
}

export function activateTool(g, item) {
  delete g.directPlacement;
  g.h.tool = toolFor(item);
  // Both blades share tool 0. Keep the equipped Fang separate from the selected sword.
  if(item==='sword' && g.h.fangBlade)g.h.starterSword=true;
  else delete g.h.starterSword;
  if ((seriesOrRegalia(g.gear?.mainHand) || ancientItem(g.gear?.mainHand)) && item===g.gear.offHand) g.h.offHandTool=item;
  else delete g.h.offHandTool;
  g.quickSlot = g.pack.quick.findIndex((ref,i)=>quickItem(g,i)===item &&
    (item!=='bow' || g.pack.cells[ref.slot].bowId===g.equippedBowId) &&
    (item!=='fangBlade' || g.pack.cells[ref.slot].instanceId===g.equippedFangId) &&
    (!ancientItem(item) || g.pack.cells[ref.slot].instanceId===g.equippedAncientId));
}

export function onDisplay(g,item) {
  if(item==='sword' && (g.h?.fangBlade || g.h?.seriesWeapon))return false;
  if(g.h?.seriesTool?.tool===toolFor(item) && (item==='pickaxe'||item==='axe'))return false;
  return !!g.decor?.some(d=>d.display?.item===item) && !g.pack.cells.some(c=>c?.item===item);
}

export function resetSelection(g) {
  const preferred=[g.gear?.mainHand,g.gear?.offHand].find(item=>toolFor(item)!==null) ?? 'sword';
  activateTool(g,onDisplay(g,preferred) ? 'seeds' : preferred);
}

export function inventoryView(g) {
  const pack=g.pack ?? restoreInventory(g);
  return {
    cells:pack.cells.map(cell=>cell && copyStack(cell)),
    quick:pack.quick.map(ref=>ref && {...ref}),
  };
}

export function saveInventory(g) {
  const view=inventoryView(g);
  return {version:3,appleDefault:pendingApple.has(g),capacity:view.cells.length,...view};
}

// Only omit a layout when the legacy fields reconstruct exactly the same cells.
export function inventoryDelta(g) {
  const layout=saveInventory(g);
  if (layout.capacity!==BASE_SLOTS || !layout.appleDefault) return layout;
  // Legacy totals cannot distinguish wood species, even in the default order.
  if (layout.cells.some(c => c && (c.species || (!c.instanceId &&
      !Object.hasOwn(ITEMS,c.item) && !Object.hasOwn(fields,c.item))))) return layout;
  const ids=[...legacyMaterials.filter(item=>stockCount(g,item)>0),...equipment];
  if (layout.cells.some((cell,i)=>cell?.item!==ids[i] || cell?.favorite || (cell?.instanceId &&
      (cell.instanceId!=='starter:'+cell.item || cell.rarity!==undefined || cell.properties || cell.flags)))) return layout;
  for (const [i,ref] of layout.quick.entries()) {
    const item=ref && layout.cells[ref.slot]?.item;
    if (item!==(defaults[i] && refFor(layout,defaults[i]) ? defaults[i] : null)) return layout;
  }
  return null;
}

const woodNames = {valley:'долина',woodland:'лес',shade:'тенистое',green:'зелёное',maple:'клён',jungle:'джунгли',mushroom:'грибное'};
export function stackName(stack) {
  const name=itemName(stack.item);
  return Object.hasOwn(woodNames,stack.species) ? name+' · '+woodNames[stack.species] : name;
}
export function itemName(id) { return Object.hasOwn(ITEMS, id) ? ITEMS[id].name : Object.hasOwn(names, id) ? names[id] : ancientItem(id)?.name ?? String(id ?? ''); }
export function toolFor(id) { return isPlacementMaterial(id) ? placementTool : Object.hasOwn(tools, id) ? tools[id] : seriesOrRegalia(id)?.tool ?? ancientItem(id)?.tool ?? null; }

// A hot-path read: do not normalize or change layout here.
export function placementSlot(g) {
  return g.directPlacement?.slot ?? g.pack.quick[g.quickSlot]?.slot;
}

export function heldMaterial(g) {
  if (g.h.tool!==placementTool) return null;
  const direct=g.directPlacement;
  const item=direct ? g.pack.cells[direct.slot]?.item : quickItem(g,g.quickSlot);
  if (direct && direct.item!==item) return null;
  return isPlacementMaterial(item) ? item : null;
}

export function quickItem(g, index) {
  if (!Number.isInteger(index) || index < 0 || index >= QUICK_SLOTS || !g.pack) return null;
  const ref = g.pack.quick?.[index];
  if (!validRef(g.pack, ref)) return null;
  const id = g.pack.cells[ref.slot]?.item;
  return toolFor(id) !== null ? id : null;
}

export function moveItem(g, from, to) {
  const pack = syncInventory(g);
  if (!from || !to) return false;
  const result = move(pack, from, to);
  if (result === pack) return false;
  g.pack = result;
  return true;
}

export function bindQuick(g, index, ref) {
  const pack = syncInventory(g);
  if (!Number.isInteger(index) || index < 0 || index >= QUICK_SLOTS) return false;
  if (ref === null) {
    pack.quick[index] = null;
    if (index === 4) pendingApple.delete(g);
    return true;
  }
  if (!validRef(pack, ref) || toolFor(pack.cells[ref.slot]?.item) === null) return false;
  const result = assignQuick(pack, index, ref);
  if (result === pack) return false;
  g.pack = result;
  if (index === 4) {
    if (pack.cells[ref.slot].item === 'apple') pendingApple.add(g);
    else pendingApple.delete(g);
  }
  return true;
}
