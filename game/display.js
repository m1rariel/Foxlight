import { copyStack, put, stackAt } from './backpack.js';
import { ancientItem } from './ancient-items.js';
import { supportsDisplay } from './display-type.js';
import { canReceiveStack, syncInventory, resetSelection, toolFor, onDisplay } from './inventory.js';

export function compatibleDisplay(item, stack) {
  if (!stack || Array.isArray(stack) || stack.count !== 1 ||
      typeof stack.instanceId !== 'string' || !stack.instanceId || stack.instanceId.length > 96) return false;
  return supportsDisplay(item, stack.item);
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

// Without a known instance, keep the old protection for the whole item type.
export function isDisplayItemWorn(g, stack) {
  if (!Object.values(g.gear ?? {}).includes(stack.item)) return false;
  if (stack.item==='fangBlade') return !g.equippedFangId || g.equippedFangId===stack.instanceId;
  if (ancientItem(stack.item)) return !g.equippedAncientId || g.equippedAncientId===stack.instanceId;
  if (stack.item==='bow') return !g.equippedBowId || g.equippedBowId===stack.bowId;
  return true;
}

export function putDisplay(g, decor, slot) {
  if (!installed(g, decor) || decor.display) return false;
  const stack = stackAt(g.pack, slot);
  if (!compatibleDisplay(decor.item, stack) || isDisplayItemWorn(g, stack) ||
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
  if (!installed(g, decor) || !compatibleDisplay(decor.item, decor.display)) return false;
  const slot = g.pack?.cells?.indexOf(null) ?? -1;
  if (slot < 0 || !canReceiveStack(g, decor.display, decor)) return false;
  const pack = put(g.pack, slot, decor.display);
  if (pack === g.pack) return false;
  g.pack = pack;
  delete decor.display;
  syncInventory(g);
  return true;
}
