import { ancientItem, isAncient } from './ancient-items.js';
import { isRelic, relicNames } from './relics.js';
import { isFang } from './fang.js';
import { MAX_STACK, copyStack } from './backpack.js';
import { materials } from './inventory.js';
import { CELL } from './grid.js';

export function chestName(value) {
  return typeof value === 'string' ? value.replace(/[^а-яёa-z0-9 -]/gi, '').slice(0,16) : '';
}

export const CHEST_SIZE = 40;
const distance = (g, chest) => Math.hypot(g.h.x - chest.x, g.h.y - chest.y);

export function validChestStack(stack) {
  if(typeof stack?.item!=='string')return false;
  if(Object.hasOwn(relicNames,stack.item))return isRelic(stack);
  if(ancientItem(stack?.item))return isAncient(stack);
  return (stack?.item!=='fangBlade' || stack.instanceId===undefined || isFang(stack)) && materials.includes(stack?.item) && Number.isInteger(stack.count) &&
    (stack.item !== 'bow' || ((stack.durability === undefined || Number.isInteger(stack.durability) && stack.durability >= 0 && stack.durability <= 100) &&
      (stack.bowId === undefined || Number.isSafeInteger(stack.bowId) && stack.bowId > 0))) &&
    stack.count > 0 && stack.count <= MAX_STACK;
}

export function nearbyChests(g) {
  return g.chests.filter(c => distance(g,c) <= 6 * CELL)
    .sort((a,b) => distance(g,a) - distance(g,b) || a.id - b.id);
}

export function personalChest(g) {
  const h = g.h;
  if (h.species !== 'raccoon' || g.expedition || g.noclip || g.respawn > 0 || h.hp <= 0 || h.grab) return;
  return g.chests.find(c => c.personal === true && c.id === g.personalId) ??
    g.chests.find(c => c.personal === true);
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

export function restoreChests(map, raw) {
  const chests = [];
  if (!Array.isArray(raw)) return chests;
  const seen = new Set();
  let assigned = false;
  for (const chest of raw) {
    if (!Number.isSafeInteger(chest?.id) || chest.id < 1 || seen.has(chest.id) ||
        !Number.isFinite(chest.x) || chest.x < map.west || chest.x >= map.east ||
        !Number.isFinite(chest.y) || chest.y < map.top || chest.y > map.bottom) continue;
    seen.add(chest.id);
    const name = chestName(chest.name).trim();
    const personal = !assigned && chest.personal === true;
    if (personal) assigned = true;
    chests.push({...(personal ? {personal:true} : {}),...(name ? {name} : {}),id:chest.id,x:chest.x,y:chest.y,slots:restoreSlots(chest.slots)});
  }
  return chests;
}
