import { gearEnhancements, isGearInstance } from './gear-limits.js';

// Pure backpack model. Quick slots reference storage cells and add no capacity.
export const BASE_SLOTS = 30;
export const MAX_SLOTS = 60;
export const QUICK_SLOTS = 10;
export const MAX_STACK = 999;

// Legacy stacks can omit durability and identity. Fractional wear belongs
// to the first bow and is measured from the rounded-up durability.
export function validBowData({durability, bowId, wearQuarter}) {
  return (durability === undefined || Number.isInteger(durability) && durability >= 0 && durability <= 100) &&
    (bowId === undefined || Number.isSafeInteger(bowId) && bowId > 0) &&
    (wearQuarter === undefined || wearQuarter === 0 ||
      durability > 0 && Number.isInteger(wearQuarter) && wearQuarter >= 1 && wearQuarter <= 3);
}

const validStack = (stack) => stack && typeof stack.item === 'string' && stack.item.length > 0 &&
  (stack.instanceId === undefined || (typeof stack.instanceId === 'string' && stack.instanceId.length > 0 && stack.instanceId.length <= 96 && stack.count === 1)) &&
  (stack.item !== 'bow' || validBowData(stack)) &&
  Number.isInteger(stack.count) && stack.count > 0 && stack.count <= MAX_STACK;
const validIndex = (index, length) => Number.isInteger(index) && index >= 0 && index < length;
const validCell = (pack, slot) => Array.isArray(pack?.cells) && validIndex(slot, pack.cells.length);
const validRef = (pack, ref) => ref && typeof ref === 'object' && !('section' in ref) &&
  validCell(pack, ref.slot);
const quickIndex = index => validIndex(index, QUICK_SLOTS);
const woods = new Set(['valley','woodland','shade','green','maple','jungle','mushroom']);
const wooden = item => item==='wood' || item==='plank';
// Older stacks omit the species. Only a known species can survive copyStack.
export function validWoodData(stack) {
  return !wooden(stack.item) || stack.species===undefined || woods.has(stack.species);
}
export function woodSpecies(stack) {
  if (wooden(stack?.item) && woods.has(stack.species)) return stack.species;
}
export function copyStack(stack) {
  const cell = {item:stack.item, count:stack.count};
  if (woodSpecies(stack)) cell.species=stack.species;
  if (stack.item === 'bow') {
    if (Number.isInteger(stack.durability) && stack.durability >= 0 && stack.durability <= 100) cell.durability = stack.durability;
    if(cell.durability>0 && Number.isInteger(stack.wearQuarter) && stack.wearQuarter>=1 && stack.wearQuarter<=3)
      cell.wearQuarter=stack.wearQuarter;
    if (Number.isSafeInteger(stack.bowId) && stack.bowId > 0) cell.bowId = stack.bowId;
  }
  if (stack.favorite === true) cell.favorite = true;
  if (stack.instanceId) {
    cell.instanceId = stack.instanceId;
    if (Number.isInteger(stack.rarity)) cell.rarity = stack.rarity;
    if (Array.isArray(stack.properties)) cell.properties = stack.properties
      .filter(p=>typeof p?.id === 'string' && Number.isFinite(p.value)).map(({id,value})=>({id,value}));
    if (stack.flags && typeof stack.flags === 'object') cell.flags = {...stack.flags};
    if (isGearInstance(stack) && stack.enhancements) {
      const stats=gearEnhancements(stack);
      if (stats.upgrade || stats.sockets || stats.enchantments) cell.enhancements=stats;
    }
  }
  return cell;
}
// A legacy bow stack represents one worn bow followed by untouched bows.
export function remainderStack(stack, count) {
  const cell = {...copyStack(stack), count};
  if (stack.item === 'bow' && count < stack.count) {
    delete cell.durability;
    delete cell.wearQuarter;
    delete cell.bowId;
  }
  return cell;
}
const compatible = (a, b) => woodSpecies(a) === woodSpecies(b) && a.item !== 'bow' && b.item !== 'bow' && !a.instanceId && !b.instanceId && (a.favorite === true) === (b.favorite === true);

export function createBackpack() {
  return {
    cells: new Array(BASE_SLOTS).fill(null),
    quick: new Array(QUICK_SLOTS).fill(null),
  };
}

export function expand(pack) {
  if (pack.cells.length >= MAX_SLOTS) return pack;
  return {
    ...pack,
    cells: [...pack.cells, ...new Array(MAX_SLOTS - pack.cells.length).fill(null)],
  };
}

// Refuse overflow atomically: callers retain the entire incoming stack.
export function put(pack, slot, stack) {
  if (!validCell(pack, slot)) return pack;
  if (stack === null) {
    const cells = [...pack.cells];
    cells[slot] = null;
    return { ...pack, cells, quick: pack.quick.map(ref => ref?.slot === slot ? null : ref) };
  }
  if (!validStack(stack)) return pack;
  if (stack.instanceId && pack.cells.some(cell => cell?.instanceId === stack.instanceId)) return pack;
  const target = pack.cells[slot];
  if (target !== null && (!validStack(target) || target.item !== stack.item || !compatible(target, stack) || target.count + stack.count > MAX_STACK)) return pack;
  const cells = [...pack.cells];
  cells[slot] = { ...copyStack(stack), count: (target?.count ?? 0) + stack.count };
  return { ...pack, cells };
}

export function stackAt(pack, slot) {
  return validCell(pack, slot) ? pack.cells[slot] ?? null : null;
}

// Merge as much as fits, keeping the remainder at the source. Quick references
// follow a fully moved stack; a partial move leaves them attached to its remainder.
export function move(pack, from, to) {
  if (!validRef(pack, from) || !validRef(pack, to) || from.slot === to.slot) return pack;
  const stack = pack.cells[from.slot];
  const target = pack.cells[to.slot];
  if (!validStack(stack) || (target !== null && (!validStack(target) || target.item !== stack.item || !compatible(target, stack)))) return pack;
  const amount = Math.min(stack.count, MAX_STACK - (target?.count ?? 0));
  if (amount === 0) return pack;
  const cells = [...pack.cells];
  cells[from.slot] = amount === stack.count ? null : remainderStack(stack, stack.count - amount);
  cells[to.slot] = { ...copyStack(stack), count: (target?.count ?? 0) + amount };
  const quick = pack.quick.map(ref => amount === stack.count && ref?.slot === from.slot ? { slot: to.slot } : ref);
  return { ...pack, cells, quick };
}

export function assignQuick(pack, index, ref) {
  if (!quickIndex(index) || !validRef(pack, ref) || !validStack(pack.cells[ref.slot])) return pack;
  const quick = [...pack.quick];
  quick[index] = { slot: ref.slot };
  return { ...pack, quick };
}

export function useQuick(pack, index) {
  if (!quickIndex(index)) return pack;
  const ref = pack.quick[index];
  if (!validRef(pack, ref)) return pack;
  const stack = pack.cells[ref.slot];
  if (!validStack(stack)) return pack;
  if (stack.count === 1) return put(pack, ref.slot, null);
  const cells = [...pack.cells];
  cells[ref.slot] = remainderStack(stack, stack.count - 1);
  return { ...pack, cells };
}

// Keep the old section positions and leave stack validation to the caller.
export function unifyLayout(source, capacity) {
  const half = capacity / 2;
  const materials = Array.isArray(source?.materials) ? source.materials : [];
  const equipment = Array.isArray(source?.equipment) ? source.equipment : [];
  const refs = Array.isArray(source?.quick) ? source.quick : [];
  const cells = Array.from({ length: capacity }, (_, slot) =>
    (slot < half ? materials[slot] : equipment[slot - half]) ?? null);
  const quick = Array.from({ length: QUICK_SLOTS }, (_, index) => {
    const ref = refs[index];
    if (!validIndex(ref?.slot, half)) return null;
    if (ref.section === 'materials' && ref.slot < materials.length) return { slot: ref.slot };
    if (ref.section === 'equipment' && ref.slot < equipment.length) return { slot: half + ref.slot };
    return null;
  });
  return { cells, quick };
}

// Keep supported capacities and validate all references before exposing saved data.
export function restore(data) {
  const saved = data?.backpack;
  if (!saved || typeof saved !== 'object' || (data.version !== undefined && data.version !== 1)) return createBackpack();
  const unified = Array.isArray(saved.cells);
  const expanded = unified ? saved.cells.length > BASE_SLOTS :
    [saved.materials, saved.equipment].some(section => Array.isArray(section) && section.length > BASE_SLOTS / 2);
  const capacity = expanded ? MAX_SLOTS : BASE_SLOTS;
  const source = unified ? saved : unifyLayout(saved, capacity);
  const instances = new Set();
  const cells = Array.from({ length: capacity }, (_, i) => {
    const cell = source.cells[i];
    if (!validStack(cell) || instances.has(cell.instanceId)) return null;
    if (cell.instanceId) instances.add(cell.instanceId);
    return copyStack(cell);
  });
  const pack = { cells };
  pack.quick = Array.from({ length: QUICK_SLOTS }, (_, i) => {
    const ref = Array.isArray(source.quick) ? source.quick[i] : null;
    return validRef(pack, ref) && cells[ref.slot] ? { slot: ref.slot } : null;
  });
  return pack;
}

export function serialize(pack) {
  return { version: 1, backpack: restore({ version: 1, backpack: pack }) };
}

// A favorite belongs to this storage stack, not to every stack with its item ID.
export function toggleFavorite(pack, ref) {
  if (!validRef(pack, ref) || !validStack(pack.cells[ref.slot])) return pack;
  const cells = [...pack.cells];
  const stack = copyStack(cells[ref.slot]);
  if (stack.favorite === true) delete stack.favorite;
  else stack.favorite = true;
  cells[ref.slot] = stack;
  return { ...pack, cells };
}

export function sortBackpack(pack, nameOf = item => item) {
  const collator = new Intl.Collator('ru', { sensitivity: 'variant', numeric: false });
  const entries = pack.cells.map((stack, slot) => ({ stack, slot }));
  entries.sort((a, b) => {
    if (!a.stack || !b.stack) return Number(!a.stack) - Number(!b.stack) || a.slot - b.slot;
    return Number(b.stack.favorite === true) - Number(a.stack.favorite === true) ||
      collator.compare(String(nameOf(a.stack.item)), String(nameOf(b.stack.item))) || a.slot - b.slot;
  });
  const indices = new Map(entries.map(({ slot }, index) => [slot, index]));
  const cells = entries.map(({ stack }) => stack);
  const quick = pack.quick.map(ref => validRef(pack, ref) && validStack(pack.cells[ref.slot])
    ? { slot: indices.get(ref.slot) } : null);
  return { ...pack, cells, quick };
}
