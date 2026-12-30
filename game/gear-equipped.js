import { ancientItem, isAncient } from './ancient-items.js';
import { gearEnhancements } from './gear-limits.js';
import { savedFang } from './fang.js';

export function equippedAncient(cells, item, instanceId) {
  if (!ancientItem(item)) return;
  return cells?.find(c=>c?.item===item && isAncient(c) && (instanceId===undefined || c.instanceId===instanceId));
}

export function savedAncient(save) {
  const layout=save.inventory;
  const cells=Array.isArray(layout?.cells) ? layout.cells : layout?.materials;
  return equippedAncient(Array.isArray(cells)?cells:null,save.gear?.mainHand,save.equippedAncientId);
}

export function syncAncientEquipment(g) {
  const item=g.gear.mainHand;
  const ancient=equippedAncient(g.pack.cells,item,g.equippedAncientId);
  if (ancient) g.equippedAncientId=ancient.instanceId;
  else {
    if (ancientItem(item)) delete g.gear.mainHand;
    delete g.equippedAncientId;
  }
  return ancient;
}

export function equipmentEnhancements(fang,ancient) {
  const a=gearEnhancements(fang), b=gearEnhancements(ancient);
  return {hp:a.upgrade+b.upgrade,stamina:a.sockets+b.sockets,mana:a.enchantments+b.enchantments};
}

export const savedEnhancements = save => equipmentEnhancements(savedFang(save),savedAncient(save));
