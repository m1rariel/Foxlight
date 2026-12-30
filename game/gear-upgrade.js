import { gearEnhancements, gearLimits, isGearInstance } from './gear-limits.js';
import { ancientItem } from './ancient-items.js';
import { nearbyChests } from './chests.js';
import { workbenchInRange } from './craft.js';
import { itemName, syncInventory } from './inventory.js';
import { withdraw } from './stock.js';
import { copyStack } from './backpack.js';
import { stationNames } from './workshop.js';

export const gearOperations = {
  upgrade:{label:'Улучшить',station:'anvil',costs:{iron:1,stone:1},effect:'К максимуму здоровья'},
  sockets:{label:'Вставить камень',station:'jeweler',costs:{crystal:1},effect:'К максимуму выносливости'},
  enchantments:{label:'Зачаровать',station:'enchanting',costs:{crystal:2},effect:'К максимуму маны'},
};

const fingerprint = stack => JSON.stringify(copyStack(stack));

export function beginGearUpgrade(g,selection,key) {
  if (selection?.chestId!==undefined || !Object.hasOwn(gearOperations,key) || !Number.isInteger(selection?.slot)) return;
  const stack=g.pack.cells[selection.slot];
  if (!isGearInstance(stack) || stack.item!==selection.item) return;
  return {mode:'gearUpgrade',slot:selection.slot,key,instanceId:stack.instanceId,before:fingerprint(stack)};
}

function draftCosts(g,costs) {
  const pack={...g.pack,cells:g.pack.cells.slice()};
  const sources=new Set(nearbyChests(g).map(c=>c.slots));
  sources.delete(g.pack.cells);
  const chests=[...sources].map(cells=>({cells,draft:{cells:cells.slice(),quick:[]}}));
  for (const [item,count] of Object.entries(costs)) {
    let remaining=count-withdraw(pack,item,count);
    for (const {draft} of chests) {
      if (remaining===0) break;
      remaining-=withdraw(draft,item,remaining);
    }
    if (remaining) return {error:'Не хватает · '+itemName(item)+' ×'+remaining};
  }
  return {pack,chests};
}

export function gearUpgradePlan(g,p) {
  const stack=g.pack.cells[p.slot];
  const operation=Object.hasOwn(gearOperations,p.key) && gearOperations[p.key];
  if (!operation || !isGearInstance(stack) || stack.instanceId!==p.instanceId || fingerprint(stack)!==p.before)
    return {error:'Экземпляр изменился. Выбери его снова'};
  const counts=gearEnhancements(stack);
  const next=counts[p.key]+1;
  if (next>gearLimits(stack.rarity)[p.key] || !Number.isSafeInteger(next)) {
    return {error:p.key==='upgrade'?'Достигнут предел улучшения'
      :p.key==='sockets'?'Нет свободного гнезда':'Нет свободного места для чар'};
  }
  const preview={...stack,enhancements:{...counts,[p.key]:next}};
  if (g.expedition || g.h.hp<=0 || g.fallen || g.respawn || g.noclip)
    return {preview,error:'Станция сейчас недоступна'};
  if ((stack.item==='fangBlade' && g.equippedFangId===stack.instanceId) ||
      (ancientItem(stack.item) && g.gear.mainHand===stack.item &&
        (g.equippedAncientId===undefined || g.equippedAncientId===stack.instanceId)))
    return {preview,error:'Сначала сними предмет с руки'};
  if (!g.stations.some(s=>s.item===operation.station && workbenchInRange(g,s)))
    return {preview,error:'Нужна станция · '+stationNames[operation.station]};
  const plan=draftCosts(g,operation.costs);
  if (plan.error) return {preview,error:plan.error};
  plan.pack.cells[p.slot]=preview;
  return {...plan,preview};
}

export function confirmGearUpgrade(g,p) {
  const plan=gearUpgradePlan(g,p);
  if (!plan.pack) return false;
  g.pack=plan.pack;
  for (const {cells,draft} of plan.chests) {
    for (const [slot,stack] of draft.cells.entries()) cells[slot]=stack;
  }
  syncInventory(g);
  return true;
}
