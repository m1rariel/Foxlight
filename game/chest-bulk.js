import { MAX_STACK, copyStack, woodSpecies } from './backpack.js';
import { CHEST_SIZE, validChestStack } from './chests.js';
import { canReceiveStack, itemName, canStore, syncInventory } from './inventory.js';

const collator = new Intl.Collator('ru', { sensitivity: 'variant', numeric: false });

function transfer(source, target, sourceProtected, targetProtected, existingOnly = false) {
  let moved = 0;
  for (let slot = 0; slot < source.length; slot++) {
    const stack = source[slot];
    if (!stack || sourceProtected(slot) || !canStore(stack.item)) continue;
    for (const empty of existingOnly ? [false] : [false, true]) {
      for (let i = 0; i < target.length && stack.count > 0; i++) {
        const cell = target[i];
        if (targetProtected(i) || (empty ? cell !== null : cell?.item !== stack.item || woodSpecies(cell) !== woodSpecies(stack))) continue;
        if (cell && (stack.instanceId || cell.instanceId || stack.item === 'bow')) continue;
        const count = Math.min(stack.count, MAX_STACK - (cell?.count ?? 0));
        if (count <= 0) continue;
        target[i] = { ...(cell ?? copyStack(stack)), item: stack.item, count: (cell?.count ?? 0) + count };
        stack.count -= count;
        if (stack.item==='bow') {
          delete stack.durability;
          delete stack.wearQuarter;
          delete stack.bowId;
        }
        moved += count;
      }
    }
    if (!stack.count) source[slot] = null;
  }
  return moved;
}

// Reachability and cursor reservations belong to the caller. Bulk actions never
// alter favorite stacks or the backpack cells referenced by quick access.
export function chestBulk(g, chest, id) {
  if (!['lootAll', 'depositAll', 'restock', 'sortChest'].includes(id) ||
      !Array.isArray(chest?.slots) || chest.slots.length !== CHEST_SIZE ||
      !chest.slots.every(cell => cell === null || validChestStack(cell))) return 0;
  const slots = chest.slots;
  const chestProtected = slot => slots[slot]?.favorite === true;
  if (id === 'sortChest') {
    const sorted = slots.filter(cell => cell?.favorite !== true).sort((a, b) => {
      if (!a || !b) return Number(!a) - Number(!b);
      return collator.compare(itemName(a.item), itemName(b.item)) || collator.compare(woodSpecies(a)??'',woodSpecies(b)??'');
    });
    let index = 0, changed = false;
    for (let slot = 0; slot < slots.length; slot++) {
      if (chestProtected(slot)) continue;
      const cell = sorted[index++];
      if (slots[slot] !== cell) changed = true;
      slots[slot] = cell;
    }
    return Number(changed);
  }
  const pack = syncInventory(g);
  const quick = new Set(pack.quick.map(ref => ref?.slot));
  const packProtected = slot => pack.cells[slot]?.favorite === true || quick.has(slot);
  const moved = id === 'depositAll'
    ? transfer(pack.cells, slots, packProtected, chestProtected)
    : transfer(slots, pack.cells, i=>chestProtected(i) || !canReceiveStack(g,slots[i]), packProtected, id === 'restock');
  if (moved) syncInventory(g);
  return moved;
}
