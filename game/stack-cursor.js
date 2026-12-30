import { MAX_STACK, remainderStack, woodSpecies } from './backpack.js';
import { canReceiveStack, canStore, syncInventory } from './inventory.js';

// Only the UI reserves units. A save always contains exactly one copy in storage.
function transfer(g, source, from, target, to, count) {
  const stack = source[from], other = target[to];
  if (!stack || (target !== g.pack.cells && !canStore(stack.item))) return 0;
  if (other && (stack.item==='bow' || other.item !== stack.item || woodSpecies(other) !== woodSpecies(stack) || other.instanceId || stack.instanceId ||
      !!other.favorite !== !!stack.favorite)) return 0;
  const amount = Math.min(count, stack.count, MAX_STACK - (other?.count ?? 0));
  if (!amount) return 0;
  target[to] = {...stack, count: (other?.count ?? 0) + amount};
  source[from] = amount === stack.count ? null : remainderStack(stack, stack.count - amount);
  if (!source[from] && source === g.pack.cells) {
    g.pack.quick = g.pack.quick.map(ref => ref?.slot !== from ? ref : target === source ? {slot:to} : null);
  }
  syncInventory(g);
  return amount;
}

function quickTransfer(g, source, slot, target) {
  let moved = 0;
  for (const empty of [false,true]) {
    for (let i=0; i<target.length && source[slot]; i++) {
      if ((target[i] === null) === empty) moved += transfer(g,source,slot,target,i,source[slot].count);
    }
  }
  return moved;
}

export function cursorClick(g, app, chest, inChest, slot, secondary, modifiers) {
  const cells = inChest ? chest.slots : g.pack.cells;
  if (!Number.isInteger(slot) || slot < 0 || slot >= cells.length) return false;
  const stack = cells[slot], held = app.packSelection;
  app.packHint = '';
  if (!secondary && modifiers.altKey) {
    if (!stack) return false;
    if (stack.favorite) delete stack.favorite;
    else stack.favorite = true;
    return true;
  }
  if (!secondary && modifiers.shiftKey) {
    if (!chest || !stack || held) return false;
    if (inChest && !canReceiveStack(g,stack)) return false;
    const moved = quickTransfer(g,cells,slot,inChest ? g.pack.cells : chest.slots);
    app.packHint = moved ? 'Перенесено · ' + moved : 'Нет места или подходящих вещей';
    return moved > 0;
  }
  if (!held) {
    if (stack && !modifiers.repeat) app.packSelection = {
      slot, ...(inChest ? {chestId:chest.id} : {}), item:stack.item, count:secondary ? 1 : stack.count,
    };
    return false;
  }
  const source = held.chestId === undefined ? g.pack.cells : chest?.id === held.chestId ? chest.slots : null;
  const original = source?.[held.slot];
  if (!original || original.item !== held.item || original.count < held.count) {
    app.packSelection = null;
    return false;
  }
  if (source === cells && held.slot === slot) {
    if (!secondary) app.packSelection = null;
    else if (held.count < original.count) held.count++;
    return false;
  }
  if (source !== cells) {
    const incoming = inChest ? stack : original;
    if (incoming && !canReceiveStack(g,incoming)) return false;
  }
  if (!secondary && stack && (stack.item !== original.item || original.item === 'bow' || stack.instanceId || original.instanceId)) {
    if (held.count !== original.count ||
        (inChest && !canStore(original.item)) ||
        (held.chestId !== undefined && !canStore(stack.item))) return false;
    source[held.slot] = stack;
    cells[slot] = original;
    g.pack.quick = g.pack.quick.map(ref => {
      if (source === g.pack.cells && ref?.slot === held.slot) return inChest ? null : {slot};
      if (!inChest && ref?.slot === slot) return source === cells ? {slot:held.slot} : null;
      return ref;
    });
    syncInventory(g);
    app.packSelection = null;
    return true;
  }
  const amount = transfer(g,source,held.slot,cells,slot,secondary ? 1 : held.count);
  held.count -= amount;
  if (!held.count) app.packSelection = null;
  return amount > 0;
}
