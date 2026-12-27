import { copyStack, put, stackAt } from './backpack.js';
import { gearItems } from './gear.js';
import { syncInventory, resetSelection, toolFor, onDisplay } from './inventory.js';

const rackItems = new Set(['sword', 'pickaxe', 'axe']);

export function compatibleDisplay(item, stack) {
  if (!stack || Array.isArray(stack) || typeof stack.item !== 'string' || stack.count !== 1 ||
      typeof stack.instanceId !== 'string' || !stack.instanceId || stack.instanceId.length > 96 ||
      !Object.hasOwn(gearItems, stack.item)) return false;
  return item === 'rack' ? rackItems.has(stack.item) :
    item === 'mannequin' && gearItems[stack.item].slots.length > 0;
}

// The caller supplies one shared set containing backpack and prior display IDs.
export function restoreDisplay(raw, item, seenIds) {
  if (!compatibleDisplay(item, raw) || !(seenIds instanceof Set) || seenIds.has(raw.instanceId)) return null;
  const stack = copyStack(raw);
  seenIds.add(stack.instanceId);
  return stack;
}

const installed = (g, decor) => Array.isArray(g?.decor) && g.decor.includes(decor);
const elsewhere = (g, decor, id) => g.decor.some(other => other !== decor && other?.display?.instanceId === id);

// Equipment stays in its backpack cell while worn, so the item ID in gear
// protects that cell from being transferred onto a display.
export function putDisplay(g, decor, slot) {
  if (!installed(g, decor) || decor.display) return false;
  const stack = stackAt(g.pack, slot);
  if (!compatibleDisplay(decor.item, stack) || Object.values(g.gear ?? {}).includes(stack.item) ||
      elsewhere(g, decor, stack.instanceId) ||
      g.pack.cells.some((cell, index) => index !== slot && cell?.instanceId === stack.instanceId)) return false;
  if (g.h?.action?.tool===toolFor(stack.item) || (stack.item==='sword' && g.h?.charge)) return false;
  const display = copyStack(stack);
  const pack = put(g.pack, slot, null);
  if (pack === g.pack) return false;
  g.pack = pack;
  decor.display = display;
  syncInventory(g);
  if (g.h?.tool===toolFor(stack.item) && onDisplay(g,stack.item)) resetSelection(g);
  return true;
}

export function takeDisplay(g, decor) {
  if (!installed(g, decor) || !compatibleDisplay(decor.item, decor.display) ||
      elsewhere(g, decor, decor.display.instanceId)) return false;
  const slot = g.pack?.cells?.indexOf(null) ?? -1;
  if (slot < 0) return false;
  const pack = put(g.pack, slot, decor.display);
  if (pack === g.pack) return false;
  g.pack = pack;
  delete decor.display;
  syncInventory(g);
  return true;
}
