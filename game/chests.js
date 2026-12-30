import { ancientItem, isAncient } from './ancient-items.js';
import { isRelic, relicNames } from './relics.js';
import { isFang } from './fang.js';
import { MAX_STACK, copyStack, validBowData, validWoodData } from './backpack.js';
import { materials } from './inventory.js';
import { CELL } from './grid.js';

export function chestName(value) {
  return typeof value === 'string' ? value.replace(/[^а-яёa-z0-9 -]/gi, '').slice(0,16) : '';
}

export const CHEST_SIZE = 40;
const distance = (g, chest) => Math.hypot(g.h.x - chest.x, g.h.y - chest.y);

export function validChestStack(stack) {
  if(typeof stack?.item!=='string' || !validWoodData(stack))return false;
  if(ancientItem(stack.item))return isAncient(stack);
  if(Object.hasOwn(relicNames,stack.item))return isRelic(stack);
  return (stack?.item!=='fangBlade' || stack.instanceId===undefined || isFang(stack)) && materials.includes(stack?.item) && Number.isInteger(stack.count) &&
    (stack.item !== 'bow' || validBowData(stack)) &&
    stack.count > 0 && stack.count <= MAX_STACK;
}

export function nearbyChests(g) {
  return g.chests.filter(c => distance(g,c) <= 6 * CELL)
    .sort((a,b) => distance(g,a) - distance(g,b) || a.id - b.id);
}

// The legacy flag belongs to the host. Visitors bind the same physical
// chests by ID in their own profile without copying the contents.
export function isPersonalChest(g,chest) {
  return g.guest ? !!g.personalChestIds?.includes(chest.id) : chest.personal===true;
}

export function personalChest(g) {
  const h = g.h;
  if (h.species !== 'raccoon' || g.expedition || g.noclip || g.respawn > 0 || h.hp <= 0 || h.grab) return;
  return g.chests.find(c => c.id === g.personalId && isPersonalChest(g,c)) ??
    g.chests.find(c => isPersonalChest(g,c));
}

function restoreSlots(raw) {
  return Array.from({length:CHEST_SIZE}, (_,i) => {
    const stack = Array.isArray(raw) && raw[i];
    return validChestStack(stack) ? copyStack(stack) : null;
  });
}

export function chestDelta(g) {
  if (!g.chests.length) return {};
  return {chests:g.chests.map(({id,x,y,slots,name,personal}) => ({
    id, x, y, ...(personal ? {personal:true} : {}), ...(name ? {name} : {}), slots:slots.map(s => s && copyStack(s)),
  }))};
}

function validChest(map, chest, seen) {
  if (!Number.isSafeInteger(chest?.id) || chest.id < 1 || seen.has(chest.id) ||
      !Number.isFinite(chest.x) || chest.x < map.west || chest.x >= map.east ||
      !Number.isFinite(chest.y) || chest.y < map.top || chest.y > map.bottom) return false;
  seen.add(chest.id);
  return true;
}

// A partial import is useful in isolation, but must never authorize autosave.
export function readableChests(map, raw) {
  if (raw === undefined) return true;
  if (!Array.isArray(raw)) return false;
  const seen = new Set();
  for (const chest of raw) {
    if (!validChest(map, chest, seen) || !Array.isArray(chest.slots)) return false;
    for (let i=0; i<chest.slots.length; i++) {
      const stack = chest.slots[i];
      if (stack != null && (i >= CHEST_SIZE || !validChestStack(stack))) return false;
    }
  }
  return true;
}

export function restoreChests(map, raw) {
  const chests = [];
  if (!Array.isArray(raw)) return chests;
  const seen = new Set();
  let assigned = false;
  for (const chest of raw) {
    if (!validChest(map, chest, seen)) continue;
    const name = chestName(chest.name).trim();
    const personal = !assigned && chest.personal === true;
    if (personal) assigned = true;
    chests.push({...(personal ? {personal:true} : {}),...(name ? {name} : {}),id:chest.id,x:chest.x,y:chest.y,slots:restoreSlots(chest.slots)});
  }
  return chests;
}
