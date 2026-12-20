// Rarity system for found items (Q16, Q18)
// Frozen rarity table with 7 levels, colors, bonus counts and flags.

export const RARITIES = Object.freeze([
  {
    id: 0,
    name: 'Обычная',
    color: 'white',
    bonusCount: 0,
    flags: Object.freeze({})
  },
  {
    id: 1,
    name: 'Необычная',
    color: 'green',
    bonusCount: 1,
    flags: Object.freeze({})
  },
  {
    id: 2,
    name: 'Редкая',
    color: 'blue',
    bonusCount: 2,
    flags: Object.freeze({})
  },
  {
    id: 3,
    name: 'Эпическая',
    color: 'purple',
    bonusCount: 3,
    flags: Object.freeze({})
  },
  {
    id: 4,
    name: 'Легендарная',
    color: 'orange',
    bonusCount: 3,
    flags: Object.freeze({ uniqueProperty: true })
  },
  {
    id: 5,
    name: 'Мифическая',
    color: 'red',
    bonusCount: 3,
    flags: Object.freeze({ specialAbility: true })
  },
  {
    id: 6,
    name: 'Древняя',
    color: 'rainbow',
    bonusCount: 3,
    flags: Object.freeze({ uniqueMechanic: true, noCraft: true })
  }
]);

// Named constant table of possible bonus types with value ranges.
// Configuration data, not new mechanics.
export const BONUS_POOL = Object.freeze([
  { id: 'strength', min: 1, max: 10 },
  { id: 'defense', min: 1, max: 10 },
  { id: 'speed', min: 1, max: 10 },
  { id: 'luck', min: 1, max: 10 }
]);

/**
 * Returns the bonus count for a given rarity identifier (string or number).
 */
export function bonusCount(rarity) {
  if (typeof rarity === 'string' || typeof rarity === 'number') {
    const r = rarityFor(rarity);
    return r ? r.bonusCount : 0;
  }
  return (rarity && typeof rarity.bonusCount === 'number')
    ? rarity.bonusCount
    : 0;
}

/**
 * Looks up a rarity by its numeric id or Russian name.
 */
export function rarityFor(id) {
  if (typeof id === 'number') return RARITIES[id];
  return RARITIES.find(r => r.name === id);
}

/**
 * Creates a found item instance with deterministic properties from an RNG.
 * - bonus count is set by rarity (0-3)
 * - each bonus is selected deterministically from the provided rng
 * - legendary gets uniqueProperty flag, mythic gets specialAbility flag
 * - ancient gets uniqueMechanic and noCraft flags
 *
 * Interface: rng is a function good like random(seed) from art.js —
 * calling rng() returns a number in [0, 1), rng(lo, hi) returns [lo, hi).
 */
export function rollInstance(item, rarity, rng) {
  const r = typeof rarity === 'string' ? rarityFor(rarity) : RARITIES[rarity];
  if (!r) throw new Error(`Unknown rarity: ${String(rarity)}`);

  const count = r.bonusCount;
  const properties = [];

  for (let i = 0; i < count; i++) {
    // Select bonus type from the pool deterministically
    const typeIdx = Math.floor(rng() * BONUS_POOL.length);
    const type = BONUS_POOL[typeIdx];
    // Generate integer value in [type.min, type.max] inclusive
    const value = type.min + Math.floor(rng() * (type.max - type.min + 1));
    properties.push({ id: type.id, value });
  }

  // Build flags object based on rarity id
  const flags = {};
  if (r.id === 4) flags.uniqueProperty = true; // Legendary
  if (r.id === 5) flags.specialAbility = true; // Mythic
  if (r.id === 6) {
    flags.uniqueMechanic = true;
    flags.noCraft = true;
  }

  return { item, rarity: r.id, properties, flags };
}

/**
 * Serialize an instance to a plain object suitable for JSON storage.
 * Pattern follows game/professions.js serialize style.
 */
export function serialize(instance) {
  if (!instance) return { version: 1, item: null, rarity: 0, properties: [], flags: {} };
  return {
    version: 1,
    item: instance.item,
    rarity: instance.rarity,
    properties: instance.properties.map(p => ({ id: p.id, value: p.value })),
    flags: instance.flags || {}
  };
}

/**
 * Restore an instance from serialized data.
 * Broken / missing data returns safe default values — never throws.
 */
export function restoreInstance(data) {
  if (!data || typeof data !== 'object') {
    return { item: null, rarity: 0, properties: [], flags: {} };
  }

  try {
    const rarityId = Number.isInteger(data.rarity) && data.rarity >= 0 && data.rarity <= 6
      ? data.rarity : 0;
    const rarity = RARITIES[rarityId] || RARITIES[0];

    const props = [];
    if (Array.isArray(data.properties)) {
      for (const p of data.properties) {
        if (p && typeof p === 'object' && typeof p.id === 'string' && typeof p.value === 'number') {
          props.push({ id: p.id, value: p.value });
        }
      }
    }

    return {
      item: data.item ?? null,
      rarity: rarity.id,
      properties: props,
      flags: { ...rarity.flags }
    };
  } catch (e) {
    // Never throw — return safe default
    return { item: null, rarity: 0, properties: [], flags: {} };
  }
}
