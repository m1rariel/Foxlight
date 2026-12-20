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

export const gearItems = {
  sword: { name: 'Меч', effect: 'Удар мечом', slots: ['mainHand', 'offHand'] },
  pickaxe: { name: 'Кирка', effect: 'Добыча камня', slots: ['mainHand', 'offHand'] },
  axe: { name: 'Топор', effect: 'Рубка деревьев', slots: ['mainHand', 'offHand'] },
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
