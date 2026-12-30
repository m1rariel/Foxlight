import { isAncient } from './ancient-items.js';
import { isFang } from './fang.js';

const upgrades = [3,5,7,10,15,20,Infinity];
const sockets = [0,1,2,3,4,5,6];
const enchantments = [0,1,1,2,2,3,4];

export const isGearInstance = stack => isFang(stack) || isAncient(stack);

export function gearLimits(rarity) {
  const tier=Number.isInteger(rarity) && rarity>=0 && rarity<upgrades.length ? rarity : 0;
  return { upgrade:upgrades[tier], sockets:sockets[tier], enchantments:enchantments[tier] };
}

export function gearEnhancements(stack) {
  const limits=gearLimits(stack?.rarity);
  const raw=isGearInstance(stack) ? stack.enhancements : null;
  const count=key=>{
    const value=raw?.[key];
    return Number.isSafeInteger(value) && value>0 ? Math.min(value,limits[key]) : 0;
  };
  return {upgrade:count('upgrade'),sockets:count('sockets'),enchantments:count('enchantments')};
}

export function upgradeDescription(stack) {
  const cap=gearLimits(stack.rarity).upgrade;
  const {upgrade}=gearEnhancements(stack);
  return cap===Infinity ? '+'+upgrade+' · без ограничения' : '+'+upgrade+'/'+cap;
}

export function capacityDescription(stack) {
  const limits=gearLimits(stack.rarity);
  const counts=gearEnhancements(stack);
  return 'Гнёзда '+counts.sockets+'/'+limits.sockets+' · Чары '+counts.enchantments+'/'+limits.enchantments;
}
