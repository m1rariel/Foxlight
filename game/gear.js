import { strikeHP, specialDamage } from './combat-scale.js';
import { series } from './series.js';
import { ancientItems } from './ancient-items.js';
import { huntGear } from './hunt-gear.js';
import { regalia } from './regalia.js';
import { treasureGear } from './treasure-table.js';
import { anglerGear } from './angler-table.js';
export const gearSlots = [
  { id: 'head', label: 'Голова' },
  { id: 'body', label: 'Корпус' },
  { id: 'gloves', label: 'Перчатки' },
  { id: 'legs', label: 'Поножи' },
  { id: 'feet', label: 'Обувь' },
  { id: 'cloak', label: 'Плащ' },
  { id: 'mainHand', label: 'Основная рука' },
  { id: 'offHand', label: 'Вторая рука' },
  { id: 'ring1', label: 'Кольцо 1' },
  { id: 'ring2', label: 'Кольцо 2' },
  { id: 'amulet', label: 'Амулет' },
  { id: 'accessory1', label: 'Аксессуар 1' },
  { id: 'accessory2', label: 'Аксессуар 2' },
  { id: 'accessory3', label: 'Аксессуар 3' },
  { id: 'pet', label: 'Питомец' },
  { id: 'backpack', label: 'Рюкзак' },
];

export const mimicItems = {
  greedRing: { name: 'Кольцо жадности', effect: '+20% монет с врагов', slots: ['ring1', 'ring2'] },
  springBoots: { name: 'Прыгучие сапоги', effect: '+15% к высоте прыжка', slots: ['feet'] },
  fangBlade: { name: 'Зубастый клинок', effect: 'Урон '+specialDamage.fangBlade+' · +25% по раненым', slots: ['mainHand', 'offHand'] },
  mimicNecklace: { name: 'Ожерелье мимика', effect: '10% на +10 HP за победу', slots: ['amulet'] },
  goldGlove: { name: 'Золотая перчатка', effect: '+10% к скорости атак', slots: ['gloves'] },
  mimicHeart: { name: 'Сердце мимика', effect: '+20 HP', slots: ['accessory1', 'accessory2', 'accessory3'] },
};

export const gearItems = {
  ...series,
  ...ancientItems,
  ...mimicItems,
  ...huntGear,
  ...regalia,
  ...treasureGear,
  ...anglerGear,
  bow: { name: 'Лук', effect: 'Стрельба', slots: ['mainHand', 'offHand'] },
  sword: { name: 'Меч', effect: 'Урон '+strikeHP, slots: ['mainHand', 'offHand'] },
  pickaxe: { name: 'Кирка', effect: 'Добыча камня', slots: ['mainHand', 'offHand'] },
  axe: { name: 'Топор', effect: 'Рубка деревьев', slots: ['mainHand', 'offHand'] },
  ribbon: { name: 'Лента', effect: '+5% к скорости ходьбы', slots: ['accessory1', 'accessory2', 'accessory3'] },
  beaconLens: { name: 'Линза-маяк', effect: '+5 маны', slots: ['accessory1', 'accessory2', 'accessory3'] },
  heartRing: { name: 'Кольцо сердца', effect: '+5 HP', slots: ['ring1', 'ring2'] },
  trailRing: { name: 'Кольцо тропы', effect: '+5 выносливости', slots: ['ring1', 'ring2'] },
};

const slotIds = new Set(gearSlots.map(slot => slot.id));
const compatible = (slotId, itemId) => typeof itemId === 'string'
  && Object.hasOwn(gearItems, itemId) && gearItems[itemId].slots.includes(slotId);

// Slot order resolves duplicates consistently, regardless of save key order.
export function restoreGear(raw) {
  const gear = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return gear;
  const seen = new Set();
  for (const { id } of gearSlots) {
    if (!Object.hasOwn(raw, id)) continue;
    const itemId = raw[id];
    if (!compatible(id, itemId) || seen.has(itemId)) continue;
    gear[id] = itemId;
    seen.add(itemId);
  }
  return gear;
}

// Inventory ownership is checked by the controller; this model handles slots.
export function changeGear(gear, slotId, itemId) {
  if (!slotIds.has(slotId)) return gear;
  if (itemId === null) {
    if (!Object.hasOwn(gear, slotId)) return gear;
    const next = { ...gear };
    delete next[slotId];
    return next;
  }
  if (!compatible(slotId, itemId) || gear[slotId] === itemId) return gear;
  const next = { ...gear };
  for (const id of Object.keys(next)) {
    if (next[id] === itemId) delete next[id];
  }
  next[slotId] = itemId;
  return next;
}
