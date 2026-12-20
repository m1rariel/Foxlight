// These slots are part of the v1 save format.
export const ITEMS = {
  crop: { name: 'Урожай', slot: 0 },
  stone: { name: 'Камень', slot: 1 },
  wood: { name: 'Дерево', slot: 2 },
  spark: { name: 'Искра', slot: 3 },
};

export const BEACON_ITEMS = ['crop', 'stone', 'wood', 'spark'];

export const itemCount = (bag, id) => bag[ITEMS[id].slot] ?? 0;
