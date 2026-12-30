import { workshopCategories } from './workshop.js';
import { MAX_STACK, copyStack, remainderStack, woodSpecies } from './backpack.js';
import { canReceiveStack, addStock, inventoryView, canStore, removeStock, syncInventory } from './inventory.js';
import { CHEST_SIZE, nearbyChests, validChestStack } from './chests.js';

function validChest(chest) {
  return Array.isArray(chest?.slots) && chest.slots.length === CHEST_SIZE &&
    chest.slots.every(cell => cell === null || validChestStack(cell));
}

function room(chests, item, protect, source, requested) {
  let capacity = 0;
  for (const chest of chests) {
    for (const cell of chest.slots) {
      if (protect && cell?.favorite) continue;
      if (cell === null) capacity += MAX_STACK;
      else if (cell?.item === item && !cell.instanceId && !source.instanceId && item !== 'bow' && woodSpecies(cell) === woodSpecies(source)) capacity += MAX_STACK - cell.count;
      if (capacity >= requested) return requested;
    }
  }
  return capacity;
}

function fill(chests, item, amount, protect, source) {
  // Complete every existing stack before allocating any new stack.
  for (const empty of [false, true]) {
    for (const chest of chests) {
      for (let i = 0; i < chest.slots.length && amount > 0; i++) {
        const cell = chest.slots[i];
        if (protect && cell?.favorite) continue;
        if (empty ? cell !== null : cell?.item !== item || cell.instanceId || source.instanceId || item === 'bow' || woodSpecies(cell) !== woodSpecies(source)) continue;
        const n = Math.min(amount, MAX_STACK - (cell?.count ?? 0));
        if (!n) continue;
        if (cell) cell.count += n;
        else chest.slots[i] = { ...(item === 'bow' || source.instanceId ? copyStack(source) : {}), ...(woodSpecies(source) && {species:woodSpecies(source)}), item, count: n };
        amount -= n;
        if (!amount) return;
      }
    }
  }
}

function store(g, chests, item, amount, slot, protect = false, scanRecipes = true) {
  const source = g.pack.cells[slot];
  const capacity = room(chests, item, protect, source, amount);
  if (!capacity) return 0;
  const moved = removeStock(g, item, capacity, slot, scanRecipes);
  fill(chests, item, moved, protect, source);
  return moved;
}

export function deposit(g, chest, item, one = false, slot) {
  if (!canStore(item) || !validChest(chest)) return 0;
  const cells = inventoryView(g).cells;
  const source = slot === undefined ? cells.findIndex(cell => cell?.item === item) : slot;
  if (!Number.isInteger(source) || cells[source]?.item !== item) return 0;
  return store(g, [chest], item, one ? 1 : cells[source].count, source);
}

export function take(g, chest, slot, one = false) {
  if (!validChest(chest) || !Number.isInteger(slot) || slot < 0 || slot >= CHEST_SIZE) return 0;
  const cell = chest.slots[slot];
  if (!cell) return 0;
  if (!g.pack) syncInventory(g);
  if (!canReceiveStack(g,cell)) return 0;
  if (cell.instanceId) {
    const target=g.pack.cells.indexOf(null);
    if (target<0) return 0;
    g.pack.cells[target]=copyStack(cell);
    chest.slots[slot]=null;
    syncInventory(g);
    return 1;
  }
  if (cell.item === 'bow') {
    const target=g.pack.cells.indexOf(null),amount=one?1:cell.count;
    if (target<0 || !addStock(g,'bow',1)) return 0;
    g.pack.cells[target]={...copyStack(cell),count:amount};
    chest.slots[slot]=amount===cell.count?null:remainderStack(cell,cell.count-amount);
    syncInventory(g);
    return amount;
  }
  const moved = addStock(g, cell.item, one ? 1 : cell.count, woodSpecies(cell));
  cell.count -= moved;
  if (!cell.count) chest.slots[slot] = null;
  return moved;
}

const category = {
  ...workshopCategories,
  stone:'building', dirt:'building', wood:'building',
  ore:'ores', rareOre:'ores', crop:'produce', apple:'produce',
  plank:'building', paving:'building', fence:'building', nail:'building', ironOre:'ores', iron:'ores',
  furnace:'fixtures', anvil:'fixtures', campfire:'fixtures', chest:'fixtures', workbench:'fixtures', spark:'spark',
};

function destinations(available, item, mode) {
  if (mode === 'all') return available;
  const matching = [], empty = [];
  for (const chest of available) {
    if (!chest.slots.some(Boolean)) empty.push(chest);
    else if (chest.slots.some(cell => cell && (cell.item === item ||
        (mode === 'category' && category[item] && category[cell.item] === category[item])))) {
      matching.push(chest);
    }
  }
  // An empty chest acquires its first item/category during this pass.
  return matching.concat(empty);
}

export function stash(g, chests, mode = 'all') {
  if (!Array.isArray(chests) || !['all','item','category'].includes(mode)) return 0;
  const candidates = new Set(chests.filter(validChest));
  const available = g.h && g.chests
    ? nearbyChests(g).filter(c => candidates.has(c)) : [...candidates];
  if (!available.length) return 0;
  const {cells,quick} = inventoryView(g);
  const protectedSlots = new Set(quick.map(ref => ref?.slot));
  let moved = 0;
  for (const [slot, cell] of cells.entries()) {
    if (!cell || cell.favorite || protectedSlots.has(slot) || !canStore(cell.item)) continue;
    const targets = destinations(available, cell.item, mode);
    // The first successful removal scans every remaining ingredient.
    // Further removals cannot introduce materials. Still sync gear and shortcuts.
    moved += store(g, targets, cell.item, cell.count, slot, true, moved === 0);
  }
  return moved;
}
