import { isFang } from './fang.js';
import { syncInventory } from './inventory.js';

const blade = cell => isFang(cell) && cell.properties.every(p => typeof p.id === 'string');

export function pawOptions(g, donorSlot, targetSlot) {
  const cells = g?.pack?.cells;
  if (g?.h?.species !== 'raccoon' || !Array.isArray(cells) ||
      !Number.isInteger(donorSlot) || !Number.isInteger(targetSlot)) return [];
  const donor = cells[donorSlot], target = cells[targetSlot];
  if (!blade(donor) || !blade(target) || donor.instanceId === target.instanceId ||
      donor.favorite || donor.instanceId === g.equippedFangId || !target.properties.length) return [];
  return donor.properties.map(p => p.id).filter(id => !target.properties.some(p => p.id === id));
}

export function transferPaw(g, donorSlot, targetSlot, sourceId, replaceId) {
  if (!pawOptions(g, donorSlot, targetSlot).includes(sourceId)) return false;
  const {cells, quick} = g.pack;
  const target = cells[targetSlot];
  const index = target.properties.findIndex(p => p.id === replaceId);
  if (index < 0) return false;

  // Replace only the rolled bonus. The recipient keeps its identity and tier powers.
  const source = cells[donorSlot].properties.find(p => p.id === sourceId);
  target.properties[index] = {id:source.id, value:source.value};
  cells[donorSlot] = null;
  for (const [i, ref] of quick.entries()) if (ref?.slot === donorSlot) quick[i] = null;
  syncInventory(g);
  return true;
}
