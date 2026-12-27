import { gearItems } from './gear.js';

const rackItems = new Set(['sword', 'pickaxe', 'axe']);

export function supportsDisplay(item, gear) {
  if (typeof gear !== 'string' || !Object.hasOwn(gearItems, gear)) return false;
  return item === 'rack' ? rackItems.has(gear) :
    item === 'mannequin' && gearItems[gear].slots.length > 0;
}
